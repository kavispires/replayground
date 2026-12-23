import { CITIES } from './cities';
import {
  BANKER_DURATION,
  BLIMP_BAG_FALL_SPEED,
  BLIMP_BAG_TTL,
  BLIMP_BAG_VALUE,
  BLIMP_BAGS,
  BLIMP_DURATION,
  COUPON_BASE_COST,
  COUPON_STEP_COST,
  COURIER_SPEED,
  CRIMINAL_REWARD,
  FAST_DELIVERY_PATIENCE_FRACTION,
  FRENZY_DURATION,
  FRENZY_MULTIPLIER,
  FRENZY_THRESHOLD,
  GRAFFITI_DURATION,
  KITCHEN_FLASH,
  MAP_WIDTH,
  MAX_COURIER_DURATION,
  MAX_FRAME_DT,
  MAX_LEVEL,
  MAX_POLICE_RUN,
  MAX_STARS,
  MEMORIZE_BASE,
  MEMORIZE_PER_CUSTOMER,
  MIN_COURIER_DURATION,
  MIN_POLICE_RUN,
  MONK_DURATION,
  MONK_SLOWDOWN,
  MONK_WAVE_PREVIEW_SCALE,
  MOVIE_STAR_TIP,
  POLICE_SLOT_ID,
  READY_DURATION,
  SALES_BONUS_RATE,
  SATISFACTION_BONUS_PER_HALF_STAR,
  SIMON_BEAT,
  SPAWN_RETRY_DELAY,
  STAR_GAIN_FAST_DELIVERY,
  STAR_GAIN_FRENZY,
  STAR_LOSS_GRAFFITI,
  STAR_LOSS_HANGUP,
  STAR_LOSS_OUT_OF_ORDER,
  STAR_LOSS_POLICEMAN_HANGUP,
  STAR_LOSS_THIEF,
  STAR_LOSS_WRONG,
  STARTING_STARS,
  SWAP_ON_MISMATCH,
  THIEF_STEAL,
  TIP_TTL,
  WAVE_CRIMINAL_CHANCE_SCALE,
  WAVE_GAP,
} from './constants';
import { ARCHETYPES, CRIMINALS } from './customers';
import { generateDayDefinition } from './days';
import { pick, random, randomRange, seedFromString, shuffle, weightedPick } from './prng';
import { cityStreets, deliveryRoute } from './streets';
import { clampLevel, levelStats, TOPPINGS_BY_ID } from './toppings';
import type {
  ActiveOrder,
  CustomerArchetype,
  DayResult,
  GameAction,
  GameEvent,
  GameMode,
  GameState,
  HudSnapshot,
  Kitchen,
  ToppingLevel,
} from './types';

export interface DaySetup {
  mode: GameMode;
  cityIndex: number;
  dayNumber: 1 | 2 | 3;
  /** Topping (or `custom:` pizza) id for each kitchen, in kitchen order. */
  kitchenToppings: string[];
  toppingLevels: Record<string, ToppingLevel>;
  /** Colors for custom pizzas; regular toppings use the catalog color. */
  toppingColors?: Record<string, string>;
  seed?: number;
}

export function createInitialState(setup: DaySetup): GameState {
  const city = CITIES[setup.cityIndex];
  const day = generateDayDefinition(city, setup.dayNumber, setup.mode);
  if (setup.kitchenToppings.length !== city.kitchenSlots.length) {
    throw new Error(`${city.name} needs ${city.kitchenSlots.length} kitchen toppings.`);
  }
  const kitchens: Kitchen[] = city.kitchenSlots.map((slot, i) => ({
    id: `k${i}`,
    slotIndex: i,
    x: slot.x,
    y: slot.y,
    toppingId: setup.kitchenToppings[i],
    obscuredTimer: 0,
    couponCost: COUPON_BASE_COST,
    flashTimer: 0,
  }));
  const toppingColors: Record<string, string> = { ...setup.toppingColors };
  for (const id of setup.kitchenToppings) {
    toppingColors[id] ??= TOPPINGS_BY_ID[id]?.color ?? '#f59e0b';
  }
  return {
    mode: setup.mode,
    phase: 'ready',
    pausedFrom: null,
    city,
    day,
    rngState: setup.seed ?? seedFromString(`${setup.mode}:${day.id}:${Date.now()}`),
    time: 0,
    phaseTimer: READY_DURATION,
    kitchens,
    police: city.policeSlot,
    orders: [],
    held: null,
    couriers: [],
    policeRuns: [],
    tips: [],
    blimp: null,
    cash: 0,
    stars: STARTING_STARS,
    comboCount: 0,
    comboToppingId: null,
    frenzyTimer: 0,
    bankerTimer: 0,
    monkTimer: 0,
    calmNextWave: false,
    spawnTimer: 0.6,
    nextId: 1,
    policemanQueue: [],
    toppingLevels: { ...setup.toppingLevels },
    toppingColors,
    wave: null,
    stats: {
      delivered: 0,
      wrong: 0,
      hangups: 0,
      outOfOrder: 0,
      criminalsReported: 0,
      frenzies: 0,
      tipsCollected: 0,
      blimpCash: 0,
      resolved: 0,
      spawned: 0,
      levelUps: [],
    },
    events: [],
  };
}

export function drainEvents(state: GameState): GameEvent[] {
  const events = state.events;
  state.events = [];
  return events;
}

const emit = (state: GameState, event: GameEvent) => state.events.push(event);

export function kitchenToppingIds(state: GameState): string[] {
  return [...new Set(state.kitchens.map((k) => k.toppingId))];
}

function slotOf(state: GameState, slotId: string) {
  if (slotId === POLICE_SLOT_ID && state.police) return { id: POLICE_SLOT_ID, ...state.police };
  const slot = state.city.customerSlots.find((s) => s.id === slotId);
  if (!slot) throw new Error(`Unknown slot ${slotId}`);
  return slot;
}

function freeSlots(state: GameState) {
  const taken = new Set(state.orders.map((o) => o.slotId));
  for (const pending of state.wave?.pending ?? []) taken.add(pending.slotId);
  for (const run of state.policeRuns) if (!run.arrested) taken.add(run.slotId);
  return state.city.customerSlots.filter((s) => !taken.has(s.id));
}

function isWaveMode(state: GameState): boolean {
  return state.mode !== 'speed';
}

function maxStackFor(state: GameState, toppingId: string): number {
  return levelStats(state.toppingLevels[toppingId]).maxStack;
}

function changeStars(state: GameState, delta: number) {
  state.stars = Math.max(0, Math.min(MAX_STARS, state.stars + delta));
}

function breakCombo(state: GameState) {
  if (state.comboCount > 0) emit(state, { type: 'combo_break' });
  state.comboCount = 0;
  state.comboToppingId = null;
}

function makeOrder(
  state: GameState,
  slotId: string,
  archetype: CustomerArchetype,
  toppingId: string,
  waveIndex: number,
): ActiveOrder {
  const def = ARCHETYPES[archetype];
  const maxPatience = state.city.basePatienceSec * def.patienceFactor;
  return {
    id: state.nextId++,
    slotId,
    archetype,
    isCriminal: def.isCriminal,
    toppingId,
    isHidden: false,
    sequenceIndex: null,
    isHighlighted: false,
    patience: maxPatience,
    maxPatience,
    isHeld: false,
    orderMultiplier: Math.max(1, def.orderMultiplier),
    countsTowardQuota: !def.isCriminal && archetype !== 'policeman',
    age: 0,
    shakeTimer: 0,
    wave: waveIndex,
  };
}

function rollArchetype(state: GameState, allowCriminal: boolean, chanceScale = 1): CustomerArchetype {
  const allowed = state.day.allowedArchetypes;
  const criminals = CRIMINALS.filter((c) => allowed.includes(c));
  if (allowCriminal && criminals.length > 0 && random(state) < state.day.criminalChance * chanceScale) {
    return pick(state, criminals);
  }
  return rollLegitArchetype(state);
}

function rollLegitArchetype(state: GameState): CustomerArchetype {
  const entries = state.day.allowedArchetypes
    .filter((a) => ARCHETYPES[a].weight > 0)
    .map((a) => [a, ARCHETYPES[a].weight] as const);
  return weightedPick(state, entries);
}

// ---------------------------------------------------------------------------------------------
// Simulation step

export function stepSimulation(state: GameState, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
  if (state.phase === 'paused' || state.phase === 'complete' || state.phase === 'failed') return;
  state.time += dt;
  for (const kitchen of state.kitchens) {
    kitchen.flashTimer = Math.max(0, kitchen.flashTimer - dt);
    kitchen.obscuredTimer = Math.max(0, kitchen.obscuredTimer - dt);
  }

  if (state.phase === 'ready') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = 'playing';
      emit(state, { type: 'go' });
      if (isWaveMode(state)) startWave(state, 0);
    }
    return;
  }

  if (state.phase === 'blimp') {
    stepBlimp(state, dt);
    return;
  }

  state.frenzyTimer = Math.max(0, state.frenzyTimer - dt);
  state.bankerTimer = Math.max(0, state.bankerTimer - dt);
  state.monkTimer = Math.max(0, state.monkTimer - dt);
  const slow = state.mode === 'speed' && state.monkTimer > 0 ? MONK_SLOWDOWN : 1;

  for (const order of [...state.orders]) {
    order.age += dt;
    order.shakeTimer = Math.max(0, order.shakeTimer - dt);
    if (state.mode !== 'speed' || order.isHeld) continue;
    order.patience -= dt * slow;
    if (order.patience <= 0) hangUp(state, order);
  }

  if (state.mode === 'speed') {
    spawnPolicemen(state);
    state.spawnTimer -= dt * slow;
    if (state.spawnTimer <= 0) trySpawn(state);
  } else {
    stepWave(state, dt);
  }

  stepCouriers(state, dt);
  stepPoliceRuns(state, dt);
  stepTips(state, dt);

  if (state.stars <= 0) {
    failDay(state);
    return;
  }
  const quotaDone = isWaveMode(state)
    ? state.wave !== null && state.wave.subPhase === 'none'
    : state.stats.resolved >= state.day.totalOrders;
  if (quotaDone && state.couriers.length === 0 && state.policeRuns.length === 0 && state.tips.length === 0)
    finishDay(state);
}

function trySpawn(state: GameState) {
  if (state.stats.spawned >= state.day.totalOrders) {
    state.spawnTimer = SPAWN_RETRY_DELAY;
    return;
  }
  const open = freeSlots(state);
  if (open.length === 0 || state.orders.length >= state.day.maxConcurrentOrders) {
    state.spawnTimer = SPAWN_RETRY_DELAY;
    return;
  }
  const archetype = rollArchetype(state, true);
  const order = makeOrder(state, pick(state, open).id, archetype, pick(state, kitchenToppingIds(state)), 0);
  state.orders.push(order);
  if (order.countsTowardQuota) state.stats.spawned++;
  emit(state, { type: 'ring', orderId: order.id, criminal: order.isCriminal });
  const { min, max } = state.day.spawnIntervalSec;
  state.spawnTimer = randomRange(state, min, max);
}

/** One officer at a time orders from the station; the rest wait their turn. */
function spawnPolicemen(state: GameState) {
  if (state.policemanQueue.length === 0 || state.orders.some((o) => o.slotId === POLICE_SLOT_ID)) return;
  const toppingId = state.policemanQueue.shift() as string;
  const order = makeOrder(state, POLICE_SLOT_ID, 'policeman', toppingId, state.wave?.index ?? 0);
  state.orders.push(order);
  emit(state, { type: 'policeman', orderId: order.id });
}

function stepPoliceRuns(state: GameState, dt: number) {
  for (const run of [...state.policeRuns]) {
    run.progress += dt / run.duration;
    if (!run.arrested && run.progress >= 0.5) {
      run.arrested = true;
      const slot = slotOf(state, run.slotId);
      emit(state, { type: 'arrested', x: slot.x, y: slot.y });
    }
    if (run.progress < 1) continue;
    state.policeRuns = state.policeRuns.filter((r) => r !== run);
    state.policemanQueue.push(run.toppingId);
  }
}

function hangUp(state: GameState, order: ActiveOrder) {
  removeOrders(state, [order.id]);
  if (order.isCriminal) return;
  const slot = slotOf(state, order.slotId);
  emit(state, { type: 'hangup', orderId: order.id, x: slot.x, y: slot.y });
  breakCombo(state);
  if (order.countsTowardQuota) {
    changeStars(state, -STAR_LOSS_HANGUP);
    state.stats.hangups++;
    state.stats.resolved++;
  } else {
    changeStars(state, -STAR_LOSS_POLICEMAN_HANGUP);
  }
}

function removeOrders(state: GameState, ids: number[]) {
  const set = new Set(ids);
  state.orders = state.orders.filter((o) => !set.has(o.id));
  if (state.held) {
    state.held.orderIds = state.held.orderIds.filter((id) => !set.has(id));
    if (state.held.orderIds.length === 0) state.held = null;
  }
}

function stepCouriers(state: GameState, dt: number) {
  for (const courier of [...state.couriers]) {
    courier.progress += dt / courier.duration;
    if (courier.progress < 1) continue;
    state.couriers = state.couriers.filter((c) => c !== courier);
    const slot = slotOf(state, courier.slotId);
    const atStation = courier.slotId === POLICE_SLOT_ID;
    const tip = {
      id: state.nextId++,
      slotId: courier.slotId,
      x: Math.min(MAP_WIDTH - 30, slot.x + (atStation ? 62 : 34)),
      y: slot.y + (atStation ? 6 : 22),
      amount: courier.tipAmount,
      ttl: TIP_TTL,
      maxTtl: TIP_TTL,
    };
    if (state.bankerTimer > 0) {
      collect(state, tip.amount, tip.x, tip.y, true);
    } else {
      state.tips.push(tip);
      emit(state, { type: 'tip_spawn', tipId: tip.id });
    }
  }
}

function stepTips(state: GameState, dt: number) {
  for (const tip of [...state.tips]) {
    if (state.bankerTimer > 0) {
      state.tips = state.tips.filter((t) => t !== tip);
      collect(state, tip.amount, tip.x, tip.y, true);
      continue;
    }
    tip.ttl -= dt;
    if (tip.ttl <= 0) {
      state.tips = state.tips.filter((t) => t !== tip);
      emit(state, { type: 'tip_expire', tipId: tip.id });
    }
  }
}

function collect(state: GameState, amount: number, x: number, y: number, auto: boolean) {
  state.cash += amount;
  state.stats.tipsCollected += amount;
  emit(state, { type: 'tip_collect', amount, x, y, auto });
}

// ---------------------------------------------------------------------------------------------
// Waves (Memory & Simon Says)

function startWave(state: GameState, index: number) {
  const size = state.day.waveSizes[index];
  const slots = shuffle(state, freeSlots(state));
  const legit = Array.from({ length: size }, () => rollLegitArchetype(state));
  const archetypes: CustomerArchetype[] = [...legit];
  if (slots.length > size) {
    const roll = rollArchetype(state, true, WAVE_CRIMINAL_CHANCE_SCALE);
    if (ARCHETYPES[roll].isCriminal) archetypes.splice(Math.floor(random(state) * (size + 1)), 0, roll);
  }
  const toppings = kitchenToppingIds(state);
  const orders = archetypes.map((archetype, i) =>
    makeOrder(state, slots[i].id, archetype, pick(state, toppings), index),
  );
  state.stats.spawned += size;
  const previewScale = state.calmNextWave ? MONK_WAVE_PREVIEW_SCALE : 1;
  state.calmNextWave = false;
  emit(state, { type: 'wave_start', index, size });

  if (state.mode === 'memory') {
    state.orders.push(...orders);
    for (const order of orders) emit(state, { type: 'ring', orderId: order.id, criminal: order.isCriminal });
    state.wave = {
      index,
      size,
      subPhase: 'memorize',
      timer: (MEMORIZE_BASE + orders.length * MEMORIZE_PER_CUSTOMER) * previewScale,
      revealed: orders.length,
      nextExpectedSequence: 0,
      beat: SIMON_BEAT,
      pending: [],
    };
    return;
  }

  let sequence = 0;
  for (const order of orders) {
    order.sequenceIndex = order.isCriminal ? null : sequence++;
  }
  state.wave = {
    index,
    size,
    subPhase: 'reveal',
    timer: 0.35,
    revealed: 0,
    nextExpectedSequence: 0,
    beat: SIMON_BEAT * previewScale,
    pending: orders,
  };
}

function enterRecall(state: GameState) {
  if (!state.wave) return;
  state.wave.subPhase = 'recall';
  state.wave.timer = 0;
  for (const order of state.orders) {
    order.isHighlighted = false;
    if (order.archetype !== 'policeman') order.isHidden = true;
  }
  emit(state, { type: 'recall' });
}

function stepWave(state: GameState, dt: number) {
  const wave = state.wave;
  if (!wave) return;
  switch (wave.subPhase) {
    case 'memorize':
      wave.timer -= dt;
      if (wave.timer <= 0) enterRecall(state);
      return;
    case 'reveal':
      wave.timer -= dt;
      if (wave.timer > 0) return;
      if (wave.pending.length > 0) {
        const next = wave.pending.shift() as ActiveOrder;
        for (const order of state.orders) order.isHighlighted = false;
        next.isHighlighted = true;
        state.orders.push(next);
        wave.revealed++;
        emit(state, { type: 'beat', index: next.sequenceIndex ?? -1 });
        wave.timer = wave.beat;
      } else {
        enterRecall(state);
      }
      return;
    case 'recall': {
      spawnPolicemen(state);
      const outstanding = state.orders.some((o) => !o.isCriminal);
      if (outstanding || state.policemanQueue.length > 0 || state.policeRuns.length > 0) return;
      // Criminals left on the board simply walk away when the wave ends.
      state.orders = [];
      state.held = null;
      if (wave.index + 1 < state.day.waveSizes.length) {
        wave.subPhase = 'between';
        wave.timer = WAVE_GAP;
      } else {
        wave.subPhase = 'none';
      }
      return;
    }
    case 'between':
      wave.timer -= dt;
      if (wave.timer <= 0) startWave(state, wave.index + 1);
      return;
    case 'none':
      return;
  }
}

// ---------------------------------------------------------------------------------------------
// Actions

export function dispatchAction(state: GameState, action: GameAction): boolean {
  if (action.type === 'togglePause') return togglePause(state);
  if (action.type === 'collectBag') return collectBag(state, action.bagId);
  if (state.phase !== 'playing') return false;
  switch (action.type) {
    case 'pickup':
      return pickUp(state, action.orderId);
    case 'cancel':
      return cancelHeld(state);
    case 'kitchen':
      return sendToKitchen(state, action.index);
    case 'police':
      return sendToPolice(state);
    case 'collectTip': {
      const tip = state.tips.find((t) => t.id === action.tipId);
      if (!tip) return false;
      state.tips = state.tips.filter((t) => t !== tip);
      collect(state, tip.amount, tip.x, tip.y, false);
      return true;
    }
    case 'coupon':
      return redeemCoupon(state, action.index);
  }
}

function togglePause(state: GameState): boolean {
  if (state.phase === 'paused') {
    state.phase = state.pausedFrom ?? 'playing';
    state.pausedFrom = null;
    return true;
  }
  if (state.phase === 'playing' || state.phase === 'ready' || state.phase === 'blimp') {
    state.pausedFrom = state.phase;
    state.phase = 'paused';
    return true;
  }
  return false;
}

function canPickUp(state: GameState): boolean {
  if (!isWaveMode(state)) return true;
  return state.wave?.subPhase === 'recall';
}

function pickUp(state: GameState, orderId: number): boolean {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return false;
  if (!canPickUp(state)) {
    order.shakeTimer = 0.3;
    emit(state, { type: 'reject', orderId, reason: 'locked' });
    return false;
  }
  const held = state.held;

  if (order.isHeld) {
    order.isHeld = false;
    if (held) {
      held.orderIds = held.orderIds.filter((id) => id !== orderId);
      if (held.orderIds.length === 0) state.held = null;
    }
    emit(state, { type: 'cancel' });
    return true;
  }

  if (!held) {
    hold(state, order);
    return true;
  }

  const matches = !order.isCriminal && !held.isCriminal && order.toppingId === held.toppingId;
  if (!matches) {
    if (!SWAP_ON_MISMATCH) {
      order.shakeTimer = 0.3;
      emit(state, { type: 'reject', orderId, reason: 'mismatch' });
      return false;
    }
    releaseHeld(state);
    hold(state, order);
    emit(state, { type: 'swap', orderId });
    return true;
  }

  if (held.orderIds.length >= maxStackFor(state, held.toppingId)) {
    order.shakeTimer = 0.3;
    emit(state, { type: 'reject', orderId, reason: 'stack_full' });
    return false;
  }
  held.orderIds.push(order.id);
  order.isHeld = true;
  emit(state, { type: 'pickup', orderId, count: held.orderIds.length });
  return true;
}

function hold(state: GameState, order: ActiveOrder) {
  order.isHeld = true;
  state.held = { toppingId: order.toppingId, isCriminal: order.isCriminal, orderIds: [order.id] };
  emit(state, { type: 'pickup', orderId: order.id, count: 1 });
}

function releaseHeld(state: GameState) {
  if (!state.held) return;
  for (const id of state.held.orderIds) {
    const order = state.orders.find((o) => o.id === id);
    if (order) order.isHeld = false;
  }
  state.held = null;
}

function cancelHeld(state: GameState): boolean {
  if (!state.held) return false;
  releaseHeld(state);
  emit(state, { type: 'cancel' });
  return true;
}

function heldOrders(state: GameState): ActiveOrder[] {
  if (!state.held) return [];
  return state.held.orderIds
    .map((id) => state.orders.find((o) => o.id === id))
    .filter((o): o is ActiveOrder => o !== undefined);
}

/** Simon Says: the sequenced orders in a stack must be exactly the next ones expected. */
function isInSequence(state: GameState, orders: ActiveOrder[]): boolean {
  if (state.mode !== 'simon_says' || !state.wave) return true;
  const indices = orders
    .map((o) => o.sequenceIndex)
    .filter((i): i is number => i !== null)
    .sort((a, b) => a - b);
  return indices.every(
    (value, i) => value === (state.wave as { nextExpectedSequence: number }).nextExpectedSequence + i,
  );
}

function advanceSequence(state: GameState, orders: ActiveOrder[]) {
  if (state.mode !== 'simon_says' || !state.wave) return;
  state.wave.nextExpectedSequence += orders.filter((o) => o.sequenceIndex !== null).length;
}

function sendToKitchen(state: GameState, index: number): boolean {
  const kitchen = state.kitchens[index];
  if (!kitchen || !state.held) return false;
  const orders = heldOrders(state);
  const first = orders[0];
  if (!first) return false;

  if (state.held.isCriminal) {
    removeOrders(state, [first.id]);
    criminalAtKitchen(state, first, kitchen, index);
    return true;
  }

  if (!isInSequence(state, orders)) {
    releaseHeld(state);
    for (const order of orders) order.shakeTimer = 0.4;
    changeStars(state, -STAR_LOSS_OUT_OF_ORDER);
    breakCombo(state);
    state.stats.outOfOrder++;
    emit(state, { type: 'out_of_order', x: kitchen.x, y: kitchen.y });
    return true;
  }
  advanceSequence(state, orders);

  if (kitchen.toppingId === state.held.toppingId) {
    deliver(state, orders, kitchen, index);
  } else {
    wrongDispatch(state, orders, index, kitchen.x, kitchen.y);
  }
  return true;
}

function criminalAtKitchen(state: GameState, order: ActiveOrder, kitchen: Kitchen, index: number) {
  breakCombo(state);
  kitchen.flashTimer = KITCHEN_FLASH;
  switch (order.archetype) {
    case 'thief': {
      const amount = Math.min(state.cash, THIEF_STEAL);
      state.cash -= amount;
      changeStars(state, -STAR_LOSS_THIEF);
      emit(state, { type: 'thief', kitchenIndex: index, amount, x: kitchen.x, y: kitchen.y });
      return;
    }
    case 'graffiti_artist':
      kitchen.obscuredTimer = GRAFFITI_DURATION;
      changeStars(state, -STAR_LOSS_GRAFFITI);
      emit(state, { type: 'graffiti', kitchenIndex: index, x: kitchen.x, y: kitchen.y });
      return;
    default:
      emit(state, { type: 'crank', kitchenIndex: index, x: kitchen.x, y: kitchen.y });
  }
}

function sendToPolice(state: GameState): boolean {
  if (!state.police || !state.held) return false;
  const orders = heldOrders(state);
  if (orders.length === 0) return false;
  if (state.held.isCriminal) {
    const criminal = orders[0];
    removeOrders(state, [criminal.id]);
    state.cash += CRIMINAL_REWARD;
    state.stats.criminalsReported++;
    dispatchPoliceCar(state, criminal);
    emit(state, { type: 'reported', amount: CRIMINAL_REWARD, x: state.police.x, y: state.police.y });
    return true;
  }
  if (!isInSequence(state, orders)) {
    releaseHeld(state);
    changeStars(state, -STAR_LOSS_OUT_OF_ORDER);
    breakCombo(state);
    state.stats.outOfOrder++;
    emit(state, { type: 'out_of_order', x: state.police.x, y: state.police.y });
    return true;
  }
  advanceSequence(state, orders);
  wrongDispatch(state, orders, null, state.police.x, state.police.y);
  return true;
}

function destination(state: GameState, streets: ReturnType<typeof cityStreets>, slotId: string) {
  if (slotId === POLICE_SLOT_ID && streets.police) return streets.police;
  return streets.houses[state.city.customerSlots.findIndex((slot) => slot.id === slotId)];
}

function dispatchPoliceCar(state: GameState, criminal: ActiveOrder) {
  const streets = cityStreets(state.city);
  if (!streets.police) return;
  const there = deliveryRoute(streets.roads, streets.police, destination(state, streets, criminal.slotId));
  const route = { points: [...there.points, ...[...there.points].reverse()], length: there.length * 2 };
  state.policeRuns.push({
    id: state.nextId++,
    slotId: criminal.slotId,
    archetype: criminal.archetype,
    toppingId: criminal.toppingId,
    route,
    progress: 0,
    duration: Math.min(MAX_POLICE_RUN, Math.max(MIN_POLICE_RUN, route.length / COURIER_SPEED)),
    arrested: false,
  });
}

function wrongDispatch(
  state: GameState,
  orders: ActiveOrder[],
  kitchenIndex: number | null,
  x: number,
  y: number,
) {
  removeOrders(
    state,
    orders.map((o) => o.id),
  );
  if (kitchenIndex !== null) state.kitchens[kitchenIndex].flashTimer = KITCHEN_FLASH;
  changeStars(state, -STAR_LOSS_WRONG);
  breakCombo(state);
  for (const order of orders) {
    if (!order.countsTowardQuota) continue;
    state.stats.wrong++;
    state.stats.resolved++;
  }
  emit(state, { type: 'wrong', kitchenIndex, count: orders.length, x, y });
}

function tipFor(state: GameState, order: ActiveOrder): number {
  if (order.archetype === 'movie_star') return MOVIE_STAR_TIP;
  const speed = state.mode === 'speed' ? Math.max(0, order.patience / order.maxPatience) : 1;
  return Math.max(5, Math.round((5 + 10 * speed) * order.orderMultiplier));
}

function deliver(state: GameState, orders: ActiveOrder[], kitchen: Kitchen, index: number) {
  const toppingId = kitchen.toppingId;
  const { baseValue } = levelStats(state.toppingLevels[toppingId]);
  const multiplier = state.frenzyTimer > 0 ? FRENZY_MULTIPLIER : 1;
  let amount = 0;
  let fast = false;
  const streets = cityStreets(state.city);
  for (const order of orders) {
    amount += baseValue * order.orderMultiplier * multiplier;
    if (state.mode !== 'speed' || order.patience / order.maxPatience >= FAST_DELIVERY_PATIENCE_FRACTION)
      fast = true;
    const route = deliveryRoute(
      streets.roads,
      streets.kitchens[index],
      destination(state, streets, order.slotId),
    );
    state.couriers.push({
      id: state.nextId++,
      slotId: order.slotId,
      route,
      progress: 0,
      duration: Math.min(MAX_COURIER_DURATION, Math.max(MIN_COURIER_DURATION, route.length / COURIER_SPEED)),
      tipAmount: tipFor(state, order),
      color: state.toppingColors[toppingId] ?? '#f59e0b',
    });
    if (order.countsTowardQuota) {
      state.stats.delivered++;
      state.stats.resolved++;
    }
  }
  removeOrders(
    state,
    orders.map((o) => o.id),
  );
  state.cash += amount;
  kitchen.flashTimer = KITCHEN_FLASH;
  if (fast) changeStars(state, STAR_GAIN_FAST_DELIVERY);
  emit(state, {
    type: 'delivered',
    kitchenIndex: index,
    count: orders.length,
    amount,
    x: kitchen.x,
    y: kitchen.y,
  });

  if (state.comboToppingId === toppingId) state.comboCount += orders.length;
  else {
    state.comboToppingId = toppingId;
    state.comboCount = orders.length;
  }
  emit(state, { type: 'combo', count: state.comboCount, toppingId });
  if (state.comboCount >= FRENZY_THRESHOLD) triggerFrenzy(state, toppingId);

  for (const order of orders) applySpecial(state, order, orders);
}

function triggerFrenzy(state: GameState, toppingId: string) {
  state.frenzyTimer = FRENZY_DURATION;
  state.comboCount = 0;
  state.stats.frenzies++;
  changeStars(state, STAR_GAIN_FRENZY);
  const current = clampLevel(state.toppingLevels[toppingId]);
  if (current < MAX_LEVEL) {
    state.toppingLevels[toppingId] = (current + 1) as ToppingLevel;
    state.stats.levelUps.push(toppingId);
  }
  emit(state, { type: 'frenzy', toppingId, level: clampLevel(state.toppingLevels[toppingId]) });
}

function waitingForEffects(state: GameState, dispatched: ActiveOrder[]): ActiveOrder[] {
  const skip = new Set(dispatched.map((o) => o.id));
  return state.orders.filter((o) => !o.isHeld && !o.isCriminal && !skip.has(o.id));
}

function applySpecial(state: GameState, order: ActiveOrder, dispatched: ActiveOrder[]) {
  const slot = slotOf(state, order.slotId);
  switch (order.archetype) {
    case 'banker':
      state.bankerTimer = BANKER_DURATION;
      break;
    case 'monk':
      if (isWaveMode(state)) state.calmNextWave = true;
      else state.monkTimer = MONK_DURATION;
      break;
    case 'gossip':
      for (const other of waitingForEffects(state, dispatched)) {
        other.toppingId = order.toppingId;
        other.isHidden = false;
      }
      break;
    case 'clown': {
      const kitchenToppings = kitchenToppingIds(state);
      const mapping = new Map<string, string>();
      for (const other of waitingForEffects(state, dispatched)) {
        if (!mapping.has(other.toppingId)) {
          const choices = kitchenToppings.filter((t) => t !== other.toppingId);
          mapping.set(other.toppingId, choices.length > 0 ? pick(state, choices) : other.toppingId);
        }
        other.toppingId = mapping.get(other.toppingId) as string;
        other.isHidden = false;
      }
      break;
    }
    default:
      return;
  }
  emit(state, { type: 'special', archetype: order.archetype, x: slot.x, y: slot.y });
}

function redeemCoupon(state: GameState, index: number): boolean {
  const kitchen = state.kitchens[index];
  if (!kitchen || state.mode === 'simon_says') return false;
  if (state.cash < kitchen.couponCost) return false;
  const targets = state.orders.filter((o) => !o.isHeld && !o.isCriminal && o.toppingId !== kitchen.toppingId);
  if (targets.length === 0) return false;
  for (const order of targets) {
    order.toppingId = kitchen.toppingId;
    order.isHidden = false;
  }
  const cost = kitchen.couponCost;
  state.cash -= cost;
  kitchen.couponCost += COUPON_STEP_COST;
  emit(state, { type: 'coupon', kitchenIndex: index, cost, converted: targets.length });
  return true;
}

// ---------------------------------------------------------------------------------------------
// End of day

export function isPerfectDay(state: GameState): boolean {
  const { stats, day } = state;
  return (
    stats.delivered === day.totalOrders && stats.wrong === 0 && stats.hangups === 0 && stats.outOfOrder === 0
  );
}

function finishDay(state: GameState) {
  state.orders = [];
  state.held = null;
  state.policemanQueue = [];
  if (state.mode === 'speed' && isPerfectDay(state)) {
    state.phase = 'blimp';
    state.blimp = { x: -80, timer: BLIMP_DURATION, dropsLeft: BLIMP_BAGS, dropTimer: 0.6, drops: [] };
    emit(state, { type: 'blimp_start' });
    return;
  }
  state.phase = 'complete';
  emit(state, { type: 'day_complete' });
}

function failDay(state: GameState) {
  state.phase = 'failed';
  state.held = null;
  emit(state, { type: 'day_failed' });
}

function stepBlimp(state: GameState, dt: number) {
  const blimp = state.blimp;
  if (!blimp) return;
  blimp.timer -= dt;
  blimp.x += ((MAP_WIDTH + 160) / BLIMP_DURATION) * dt;
  blimp.dropTimer -= dt;
  if (blimp.dropsLeft > 0 && blimp.dropTimer <= 0 && blimp.x > 60 && blimp.x < MAP_WIDTH - 60) {
    blimp.drops.push({
      id: state.nextId++,
      x: blimp.x,
      y: 70,
      targetY: randomRange(state, 160, 440),
      amount: BLIMP_BAG_VALUE,
      ttl: BLIMP_BAG_TTL,
      landed: false,
    });
    blimp.dropsLeft--;
    blimp.dropTimer = (BLIMP_DURATION * 0.8) / BLIMP_BAGS;
  }
  for (const drop of [...blimp.drops]) {
    if (!drop.landed) {
      drop.y = Math.min(drop.targetY, drop.y + BLIMP_BAG_FALL_SPEED * dt);
      if (drop.y >= drop.targetY) drop.landed = true;
      continue;
    }
    drop.ttl -= dt;
    if (drop.ttl <= 0) blimp.drops = blimp.drops.filter((d) => d !== drop);
  }
  if (blimp.timer <= 0 && blimp.drops.length === 0) {
    state.blimp = null;
    state.phase = 'complete';
    emit(state, { type: 'day_complete' });
  }
}

function collectBag(state: GameState, bagId: number): boolean {
  if (state.phase !== 'blimp' || !state.blimp) return false;
  const bag = state.blimp.drops.find((d) => d.id === bagId);
  if (!bag) return false;
  state.blimp.drops = state.blimp.drops.filter((d) => d !== bag);
  state.cash += bag.amount;
  state.stats.blimpCash += bag.amount;
  emit(state, { type: 'bag_collect', amount: bag.amount, x: bag.x, y: bag.y });
  return true;
}

export function computeDayResult(state: GameState): DayResult {
  const { stats, day } = state;
  const salesBonus = state.cash >= day.cashGoal ? Math.round((day.cashGoal * SALES_BONUS_RATE) / 10) * 10 : 0;
  const satisfactionBonus = Math.floor(state.stars * 2) * SATISFACTION_BONUS_PER_HALF_STAR;
  return {
    mode: state.mode,
    cityIndex: state.city.index,
    dayNumber: day.dayNumber,
    totalOrders: day.totalOrders,
    delivered: stats.delivered,
    wrong: stats.wrong,
    hangups: stats.hangups,
    outOfOrder: stats.outOfOrder,
    accuracy: day.totalOrders === 0 ? 1 : stats.delivered / day.totalOrders,
    cash: state.cash,
    cashGoal: day.cashGoal,
    salesBonus,
    satisfactionBonus,
    stars: state.stars,
    perfect: isPerfectDay(state),
    blimpCash: stats.blimpCash,
    criminalsReported: stats.criminalsReported,
    frenzies: stats.frenzies,
    total: state.cash + salesBonus + satisfactionBonus,
    toppingLevels: { ...state.toppingLevels },
    levelUps: [...stats.levelUps],
  };
}

export function toHudSnapshot(state: GameState): HudSnapshot {
  const held = state.held;
  const heldFirst = held ? state.orders.find((o) => o.id === held.orderIds[0]) : undefined;
  return {
    mode: state.mode,
    phase: state.phase,
    cityName: state.city.name,
    dayNumber: state.day.dayNumber,
    cash: state.cash,
    cashGoal: state.day.cashGoal,
    ordersRemaining: Math.max(0, state.day.totalOrders - state.stats.resolved),
    totalOrders: state.day.totalOrders,
    stars: state.stars,
    comboCount: state.comboCount,
    comboToppingId: state.comboToppingId,
    frenzyTimer: state.frenzyTimer,
    bankerTimer: state.bankerTimer,
    monkTimer: state.monkTimer,
    calmNextWave: state.calmNextWave,
    heldCount: held?.orderIds.length ?? 0,
    heldMaxStack: held ? (held.isCriminal ? 1 : maxStackFor(state, held.toppingId)) : 0,
    heldToppingId: held?.toppingId ?? null,
    heldIsCriminal: held?.isCriminal ?? false,
    heldIsHidden: heldFirst?.isHidden ?? false,
    waveSubPhase: state.wave?.subPhase ?? 'none',
    waveTimer: state.wave?.timer ?? 0,
    waveIndex: state.wave?.index ?? 0,
    waveCount: state.day.waveSizes.length,
    nextExpectedSequence: state.wave?.nextExpectedSequence ?? 0,
    coupons: state.kitchens.map((k) => ({
      toppingId: k.toppingId,
      cost: k.couponCost,
      affordable: state.mode !== 'simon_says' && state.cash >= k.couponCost,
    })),
  };
}
