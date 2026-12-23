import { describe, expect, it } from 'vitest';
import {
  BLIMP_BAG_VALUE,
  CRIMINAL_REWARD,
  FRENZY_DURATION,
  MAX_POLICE_RUN,
  MEMORIZE_BASE,
  MEMORIZE_PER_CUSTOMER,
  THIEF_STEAL,
  TIP_TTL,
} from './constants';
import { ARCHETYPES } from './customers';
import {
  computeDayResult,
  createInitialState,
  type DaySetup,
  dispatchAction,
  drainEvents,
  stepSimulation,
  toHudSnapshot,
} from './simulation';
import type { ActiveOrder, CustomerArchetype, GameState } from './types';

const DT = 1 / 60;

function setup(overrides: Partial<DaySetup> = {}): GameState {
  const state = createInitialState({
    mode: 'speed',
    cityIndex: 2,
    dayNumber: 2,
    kitchenToppings: ['cheese', 'pepperoni', 'mushroom'],
    toppingLevels: { cheese: 1, pepperoni: 1, mushroom: 1 },
    seed: 42,
    ...overrides,
  });
  state.phase = 'playing';
  state.spawnTimer = 9999;
  return state;
}

function addOrder(
  state: GameState,
  archetype: CustomerArchetype,
  toppingId: string,
  extra: Partial<ActiveOrder> = {},
): ActiveOrder {
  const taken = new Set(state.orders.map((o) => o.slotId));
  const slot = state.city.customerSlots.find((s) => !taken.has(s.id));
  if (!slot) throw new Error('No free slot');
  const def = ARCHETYPES[archetype];
  const order: ActiveOrder = {
    id: state.nextId++,
    slotId: slot.id,
    archetype,
    isCriminal: def.isCriminal,
    toppingId,
    isHidden: false,
    sequenceIndex: null,
    isHighlighted: false,
    patience: 10,
    maxPatience: 10,
    isHeld: false,
    orderMultiplier: Math.max(1, def.orderMultiplier),
    countsTowardQuota: !def.isCriminal && archetype !== 'policeman',
    age: 0,
    shakeTimer: 0,
    wave: 0,
    ...extra,
  };
  state.orders.push(order);
  if (order.countsTowardQuota) state.stats.spawned++;
  return order;
}

function step(state: GameState, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += DT) stepSimulation(state, DT);
}

function finishDeliveries(state: GameState) {
  step(state, Math.max(...state.couriers.map((courier) => courier.duration)) + DT);
}

const kitchenOf = (state: GameState, toppingId: string) =>
  state.kitchens.findIndex((k) => k.toppingId === toppingId);

function deliverOne(state: GameState, archetype: CustomerArchetype, toppingId: string) {
  const order = addOrder(state, archetype, toppingId);
  dispatchAction(state, { type: 'pickup', orderId: order.id });
  dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, toppingId) });
  return order;
}

describe('picking up orders', () => {
  it('holds an order and returns it on cancel without penalty', () => {
    const state = setup();
    const order = addOrder(state, 'regular_a', 'cheese');
    expect(dispatchAction(state, { type: 'pickup', orderId: order.id })).toBe(true);
    expect(state.held?.orderIds).toEqual([order.id]);
    expect(order.isHeld).toBe(true);
    dispatchAction(state, { type: 'cancel' });
    expect(state.held).toBeNull();
    expect(order.isHeld).toBe(false);
    expect(state.stars).toBe(5);
  });

  it('stacks matching orders up to the topping level capacity', () => {
    const state = setup({ toppingLevels: { cheese: 2, pepperoni: 1, mushroom: 1 } });
    const [a, b, c] = [0, 1, 2].map(() => addOrder(state, 'regular_a', 'cheese'));
    dispatchAction(state, { type: 'pickup', orderId: a.id });
    dispatchAction(state, { type: 'pickup', orderId: b.id });
    expect(dispatchAction(state, { type: 'pickup', orderId: c.id })).toBe(false);
    expect(state.held?.orderIds).toEqual([a.id, b.id]);
    expect(drainEvents(state).some((e) => e.type === 'reject' && e.reason === 'stack_full')).toBe(true);
  });

  it('swaps the held stack when picking up a different topping', () => {
    const state = setup();
    const cheese = addOrder(state, 'regular_a', 'cheese');
    const pepperoni = addOrder(state, 'regular_a', 'pepperoni');
    dispatchAction(state, { type: 'pickup', orderId: cheese.id });
    dispatchAction(state, { type: 'pickup', orderId: pepperoni.id });
    expect(state.held).toMatchObject({ toppingId: 'pepperoni', orderIds: [pepperoni.id] });
    expect(cheese.isHeld).toBe(false);
  });

  it('never stacks criminals with regular orders', () => {
    const state = setup({ toppingLevels: { cheese: 4, pepperoni: 1, mushroom: 1 } });
    const cheese = addOrder(state, 'regular_a', 'cheese');
    const crank = addOrder(state, 'crank_caller', 'cheese');
    dispatchAction(state, { type: 'pickup', orderId: cheese.id });
    dispatchAction(state, { type: 'pickup', orderId: crank.id });
    expect(state.held).toMatchObject({ isCriminal: true, orderIds: [crank.id] });
  });

  it('freezes patience while an order is held', () => {
    const state = setup();
    const held = addOrder(state, 'regular_a', 'cheese');
    const waiting = addOrder(state, 'regular_a', 'pepperoni');
    dispatchAction(state, { type: 'pickup', orderId: held.id });
    step(state, 1);
    expect(held.patience).toBe(10);
    expect(waiting.patience).toBeCloseTo(9, 1);
  });
});

describe('dispatching', () => {
  it('pays value × multiplier for a correct match and drops a collectible tip', () => {
    const state = setup();
    deliverOne(state, 'regular_b', 'pepperoni');
    expect(state.cash).toBe(20);
    expect(state.stats).toMatchObject({ delivered: 1, resolved: 1 });
    expect(state.couriers).toHaveLength(1);
    step(state, state.couriers[0].duration / 2);
    expect(state.tips).toHaveLength(0);
    finishDeliveries(state);
    expect(state.couriers).toHaveLength(0);
    expect(state.tips).toHaveLength(1);
    const tip = state.tips[0];
    expect(tip.amount).toBeGreaterThan(0);
    dispatchAction(state, { type: 'collectTip', tipId: tip.id });
    expect(state.cash).toBe(20 + tip.amount);
  });

  it('lets uncollected tips expire', () => {
    const state = setup();
    deliverOne(state, 'regular_a', 'cheese');
    finishDeliveries(state);
    expect(state.tips).toHaveLength(1);
    step(state, TIP_TTL);
    expect(state.tips).toHaveLength(0);
    expect(state.cash).toBe(10);
  });

  it('penalizes a wrong kitchen and consumes the order', () => {
    const state = setup();
    const order = addOrder(state, 'regular_a', 'cheese');
    dispatchAction(state, { type: 'pickup', orderId: order.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, 'mushroom') });
    expect(state.stars).toBe(4);
    expect(state.orders).toHaveLength(0);
    expect(state.stats).toMatchObject({ wrong: 1, resolved: 1, delivered: 0 });
  });

  it('ends the day in failure when the stars run out from hang-ups', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) addOrder(state, 'regular_a', 'cheese', { patience: 0.1 });
    step(state, 0.2);
    expect(state.phase).toBe('failed');
    expect(state.stats.hangups).toBe(5);
  });

  it('completes the day once every order is resolved and tips are gone', () => {
    const state = setup();
    state.day.totalOrders = 1;
    deliverOne(state, 'regular_a', 'cheese');
    finishDeliveries(state);
    expect(state.phase).toBe('playing');
    dispatchAction(state, { type: 'collectTip', tipId: state.tips[0].id });
    step(state, DT);
    // A perfect Speed day launches the blimp before completing.
    expect(state.phase).toBe('blimp');
  });
});

describe('combos and Pizza Frenzy', () => {
  it('levels up the topping after five same-topping deliveries and doubles cash', () => {
    const state = setup();
    for (let i = 0; i < 5; i++) deliverOne(state, 'regular_a', 'cheese');
    expect(state.frenzyTimer).toBe(FRENZY_DURATION);
    expect(state.toppingLevels.cheese).toBe(2);
    expect(state.stats.levelUps).toEqual(['cheese']);
    const before = state.cash;
    deliverOne(state, 'regular_a', 'cheese');
    expect(state.cash - before).toBe(20 * 2);
  });

  it('restarts the combo on a different topping and resets it on a mistake', () => {
    const state = setup();
    deliverOne(state, 'regular_a', 'cheese');
    deliverOne(state, 'regular_a', 'cheese');
    deliverOne(state, 'regular_a', 'pepperoni');
    expect(state).toMatchObject({ comboCount: 1, comboToppingId: 'pepperoni' });
    const order = addOrder(state, 'regular_a', 'pepperoni');
    dispatchAction(state, { type: 'pickup', orderId: order.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, 'cheese') });
    expect(state.comboCount).toBe(0);
  });

  it('counts every order in a dispatched stack toward the combo', () => {
    const state = setup({ toppingLevels: { cheese: 3, pepperoni: 1, mushroom: 1 } });
    deliverOne(state, 'regular_a', 'cheese');
    const stack = [0, 1, 2].map(() => addOrder(state, 'regular_a', 'cheese'));
    for (const order of stack) dispatchAction(state, { type: 'pickup', orderId: order.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, 'cheese') });
    expect(state.comboCount).toBe(4);
    deliverOne(state, 'regular_a', 'cheese');
    expect(state.stats.frenzies).toBe(1);
  });

  it('levels up custom pizzas and lets coupons target them', () => {
    const custom = 'custom:house';
    const state = setup({
      kitchenToppings: ['cheese', custom, 'mushroom'],
      toppingLevels: { cheese: 1, [custom]: 1, mushroom: 1 },
      toppingColors: { [custom]: '#E8553D' },
    });
    for (let i = 0; i < 5; i++) deliverOne(state, 'regular_a', custom);
    expect(state.toppingLevels[custom]).toBe(2);
    addOrder(state, 'regular_a', 'cheese');
    state.cash = 1000;
    expect(dispatchAction(state, { type: 'coupon', index: kitchenOf(state, custom) })).toBe(true);
    expect(state.orders.every((o) => o.toppingId === custom)).toBe(true);
  });
});

describe('special callers', () => {
  it('sends a police car to arrest a reported criminal, then a Policeman orders from the station', () => {
    const state = setup();
    const thief = addOrder(state, 'thief', 'mushroom');
    dispatchAction(state, { type: 'pickup', orderId: thief.id });
    dispatchAction(state, { type: 'police' });
    expect(state.cash).toBe(CRIMINAL_REWARD);
    expect(state.orders).toHaveLength(0);
    const [run] = state.policeRuns;
    expect(run).toMatchObject({ slotId: thief.slotId, arrested: false });
    expect(run.route.points[0]).toEqual(run.route.points.at(-1));

    // The bandit's house stays taken until the car arrives.
    const others = state.city.customerSlots.filter((s) => s.id !== thief.slotId);
    for (const slot of others) addOrder(state, 'regular_a', 'cheese', { slotId: slot.id, patience: 99 });
    state.day.maxConcurrentOrders = 99;
    state.day.totalOrders = 99;
    state.spawnTimer = 0;
    step(state, DT);
    expect(state.orders.some((o) => o.slotId === thief.slotId)).toBe(false);
    state.orders = [];
    state.spawnTimer = 9999;

    step(state, run.duration / 2 + DT);
    expect(run.arrested).toBe(true);
    expect(drainEvents(state).some((e) => e.type === 'arrested')).toBe(true);
    expect(state.orders.some((o) => o.archetype === 'policeman')).toBe(false);

    step(state, run.duration / 2);
    expect(state.policeRuns).toHaveLength(0);
    const cop = state.orders.find((o) => o.archetype === 'policeman');
    expect(cop).toMatchObject({
      slotId: 'police',
      toppingId: 'mushroom',
      orderMultiplier: 4,
      countsTowardQuota: false,
    });
  });

  it('lets one Policeman order from the station at a time and drops his tip beside it', () => {
    const state = setup();
    state.policemanQueue.push('cheese', 'mushroom');
    step(state, DT);
    const cops = () => state.orders.filter((o) => o.archetype === 'policeman');
    expect(cops()).toHaveLength(1);
    const [cop] = cops();
    dispatchAction(state, { type: 'pickup', orderId: cop.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, 'cheese') });
    finishDeliveries(state);
    expect(state.tips[0]).toMatchObject({ slotId: 'police', x: (state.police?.x ?? 0) + 62 });
    expect(cops()).toMatchObject([{ toppingId: 'mushroom', slotId: 'police' }]);
  });

  it('applies criminal penalties when sent to a kitchen', () => {
    const state = setup();
    state.cash = 400;
    const thief = addOrder(state, 'thief', 'cheese');
    dispatchAction(state, { type: 'pickup', orderId: thief.id });
    dispatchAction(state, { type: 'kitchen', index: 0 });
    expect(state.cash).toBe(400 - THIEF_STEAL);
    expect(state.stars).toBe(4.5);

    const artist = addOrder(state, 'graffiti_artist', 'cheese');
    dispatchAction(state, { type: 'pickup', orderId: artist.id });
    dispatchAction(state, { type: 'kitchen', index: 1 });
    expect(state.kitchens[1].obscuredTimer).toBeGreaterThan(0);

    deliverOne(state, 'regular_a', 'cheese');
    const crank = addOrder(state, 'crank_caller', 'cheese');
    dispatchAction(state, { type: 'pickup', orderId: crank.id });
    dispatchAction(state, { type: 'kitchen', index: 0 });
    expect(state.comboCount).toBe(0);
    expect(state.stats.resolved).toBe(1);
  });

  it('Gossip converts every other waiting order to her topping', () => {
    const state = setup();
    const others = [addOrder(state, 'regular_a', 'cheese'), addOrder(state, 'regular_b', 'mushroom')];
    const crank = addOrder(state, 'crank_caller', 'cheese');
    deliverOne(state, 'gossip', 'pepperoni');
    expect(others.map((o) => o.toppingId)).toEqual(['pepperoni', 'pepperoni']);
    expect(crank.toppingId).toBe('cheese');
  });

  it('Clown shifts groups sharing a topping together to a different kitchen topping', () => {
    const state = setup();
    const cheeses = [addOrder(state, 'regular_a', 'cheese'), addOrder(state, 'regular_a', 'cheese')];
    const mushroom = addOrder(state, 'regular_a', 'mushroom');
    deliverOne(state, 'clown', 'pepperoni');
    expect(cheeses[0].toppingId).not.toBe('cheese');
    expect(cheeses[1].toppingId).toBe(cheeses[0].toppingId);
    expect(mushroom.toppingId).not.toBe('mushroom');
  });

  it('resolves Gossip and Clown in pickup order within one stack', () => {
    const state = setup({ toppingLevels: { cheese: 2, pepperoni: 1, mushroom: 1 } });
    const waiting = addOrder(state, 'regular_a', 'mushroom');
    const clown = addOrder(state, 'clown', 'cheese');
    const gossip = addOrder(state, 'gossip', 'cheese');
    dispatchAction(state, { type: 'pickup', orderId: clown.id });
    dispatchAction(state, { type: 'pickup', orderId: gossip.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, 'cheese') });
    // Clown scrambles first, then Gossip converts everyone to cheese.
    expect(waiting.toppingId).toBe('cheese');
  });

  it('Banker vacuums existing and future tips', () => {
    const state = setup();
    deliverOne(state, 'regular_a', 'cheese');
    finishDeliveries(state);
    expect(state.tips).toHaveLength(1);
    deliverOne(state, 'banker', 'pepperoni');
    finishDeliveries(state);
    expect(state.tips).toHaveLength(0);
    expect(state.stats.tipsCollected).toBeGreaterThan(0);
  });

  it('Monk halves patience drain', () => {
    const state = setup();
    deliverOne(state, 'monk', 'cheese');
    const waiting = addOrder(state, 'regular_a', 'pepperoni');
    step(state, 1);
    expect(waiting.patience).toBeCloseTo(9.5, 1);
  });

  it('Movie Star tips $500', () => {
    const state = setup();
    deliverOne(state, 'movie_star', 'cheese');
    finishDeliveries(state);
    expect(state.tips[0].amount).toBe(500);
  });

  it('coupons convert waiting orders and get pricier', () => {
    const state = setup();
    state.cash = 1000;
    const orders = [addOrder(state, 'regular_a', 'cheese'), addOrder(state, 'regular_a', 'mushroom')];
    expect(dispatchAction(state, { type: 'coupon', index: kitchenOf(state, 'pepperoni') })).toBe(true);
    expect(orders.every((o) => o.toppingId === 'pepperoni')).toBe(true);
    expect(state.cash).toBe(800);
    expect(state.kitchens[kitchenOf(state, 'pepperoni')].couponCost).toBe(300);
  });
});

describe('blimp and day results', () => {
  it('drops collectible money bags after a perfect Speed day, then completes', () => {
    const state = setup();
    state.day.totalOrders = 1;
    deliverOne(state, 'regular_a', 'cheese');
    finishDeliveries(state);
    dispatchAction(state, { type: 'collectTip', tipId: state.tips[0].id });
    step(state, DT);
    expect(state.phase).toBe('blimp');
    step(state, 4);
    const bag = state.blimp?.drops.find((d) => d.landed);
    expect(bag).toBeDefined();
    dispatchAction(state, { type: 'collectBag', bagId: bag?.id ?? -1 });
    expect(state.stats.blimpCash).toBe(BLIMP_BAG_VALUE);
    step(state, 10);
    expect(state.phase).toBe('complete');
  });

  it('computes sales and satisfaction bonuses', () => {
    const state = setup();
    state.cash = state.day.cashGoal;
    state.stars = 3.5;
    const result = computeDayResult(state);
    expect(result.salesBonus).toBeGreaterThan(0);
    expect(result.satisfactionBonus).toBe(7 * 250);
    expect(result.total).toBe(state.cash + result.salesBonus + result.satisfactionBonus);
  });
});

describe('Memory mode', () => {
  it('shows a wave, then hides it for recall without patience drain', () => {
    const state = setup({ mode: 'memory' });
    state.phase = 'ready';
    state.phaseTimer = 0;
    step(state, DT);
    const size = state.day.waveSizes[0];
    expect(state.wave?.subPhase).toBe('memorize');
    expect(state.orders.filter((o) => o.countsTowardQuota)).toHaveLength(size);
    expect(dispatchAction(state, { type: 'pickup', orderId: state.orders[0].id })).toBe(false);
    step(state, MEMORIZE_BASE + state.orders.length * MEMORIZE_PER_CUSTOMER + 0.05);
    expect(state.wave?.subPhase).toBe('recall');
    expect(state.orders.every((o) => o.isHidden)).toBe(true);
    const patience = state.orders.map((o) => o.patience);
    step(state, 2);
    expect(state.orders.map((o) => o.patience)).toEqual(patience);
    expect(toHudSnapshot(state).waveSubPhase).toBe('recall');
  });

  it('keeps the Policeman visible and starts the next wave once one is cleared', () => {
    const state = setup({ mode: 'memory' });
    state.phase = 'ready';
    state.phaseTimer = 0;
    step(state, DT);
    step(state, 20);
    for (const order of [...state.orders]) {
      dispatchAction(state, { type: 'pickup', orderId: order.id });
      if (order.isCriminal) dispatchAction(state, { type: 'police' });
      else dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, order.toppingId) });
    }
    step(state, MAX_POLICE_RUN + DT);
    const cop = state.orders.find((o) => o.archetype === 'policeman');
    if (cop) {
      expect(cop.isHidden).toBe(false);
      dispatchAction(state, { type: 'pickup', orderId: cop.id });
      dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, cop.toppingId) });
    }
    step(state, 1.2);
    expect(state.wave?.index).toBe(1);
  });

  it('a delivered Monk makes the next memorize phase longer', () => {
    const state = setup({ mode: 'memory' });
    state.phase = 'ready';
    state.phaseTimer = 0;
    step(state, DT);
    step(state, 20);
    const monk = state.orders.find((o) => !o.isCriminal) as ActiveOrder;
    monk.archetype = 'monk';
    for (const order of [...state.orders]) {
      if (order.isCriminal) continue;
      dispatchAction(state, { type: 'pickup', orderId: order.id });
      dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, order.toppingId) });
    }
    expect(toHudSnapshot(state).calmNextWave).toBe(true);
    for (const cop of state.orders.filter((o) => o.archetype === 'policeman')) {
      dispatchAction(state, { type: 'pickup', orderId: cop.id });
      dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, cop.toppingId) });
    }
    step(state, 1.2);
    const size = state.wave?.size ?? 0;
    expect(state.wave).toMatchObject({ index: 1, subPhase: 'memorize' });
    expect(state.wave?.timer).toBeGreaterThan((MEMORIZE_BASE + size * MEMORIZE_PER_CUSTOMER) * 1.4);
    expect(state.calmNextWave).toBe(false);
    expect(state.monkTimer).toBe(0);
  });
});

describe('Simon Says mode', () => {
  function simonWave() {
    const state = setup({ mode: 'simon_says', toppingLevels: { cheese: 4, pepperoni: 4, mushroom: 4 } });
    state.day.criminalChance = 0;
    state.phase = 'ready';
    state.phaseTimer = 0;
    step(state, DT);
    return state;
  }

  it('reveals customers one at a time, then hides them', () => {
    const state = simonWave();
    const size = state.day.waveSizes[0];
    step(state, 0.4);
    expect(state.orders).toHaveLength(1);
    expect(state.orders[0]).toMatchObject({ sequenceIndex: 0, isHighlighted: true });
    step(state, size * 0.85 + 0.2);
    expect(state.wave?.subPhase).toBe('recall');
    expect(state.orders).toHaveLength(size);
    expect(state.orders.every((o) => o.isHidden && !o.isHighlighted)).toBe(true);
  });

  it('rejects out-of-order dispatches and returns the orders', () => {
    const state = simonWave();
    step(state, 10);
    const second = state.orders.find((o) => o.sequenceIndex === 1) as ActiveOrder;
    dispatchAction(state, { type: 'pickup', orderId: second.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, second.toppingId) });
    expect(state.stats.outOfOrder).toBe(1);
    expect(state.stars).toBe(4);
    expect(state.orders).toContain(second);
    expect(second.isHeld).toBe(false);

    const first = state.orders.find((o) => o.sequenceIndex === 0) as ActiveOrder;
    dispatchAction(state, { type: 'pickup', orderId: first.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, first.toppingId) });
    expect(state.stats.delivered).toBe(1);
    expect(state.wave?.nextExpectedSequence).toBe(1);
  });

  it('accepts a contiguous same-topping stack and lets the Policeman skip the line', () => {
    const state = simonWave();
    step(state, 10);
    for (const order of state.orders) order.toppingId = 'cheese';
    const [a, b] = [0, 1].map((i) => state.orders.find((o) => o.sequenceIndex === i) as ActiveOrder);
    dispatchAction(state, { type: 'pickup', orderId: b.id });
    dispatchAction(state, { type: 'pickup', orderId: a.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, 'cheese') });
    expect(state.stats.delivered).toBe(2);
    expect(state.wave?.nextExpectedSequence).toBe(2);

    const cop = addOrder(state, 'policeman', 'mushroom');
    dispatchAction(state, { type: 'pickup', orderId: cop.id });
    dispatchAction(state, { type: 'kitchen', index: kitchenOf(state, 'mushroom') });
    expect(state.stats.outOfOrder).toBe(0);
    expect(state.wave?.nextExpectedSequence).toBe(2);
  });

  it('disables coupons', () => {
    const state = simonWave();
    state.cash = 5000;
    step(state, 10);
    expect(dispatchAction(state, { type: 'coupon', index: 0 })).toBe(false);
  });
});
