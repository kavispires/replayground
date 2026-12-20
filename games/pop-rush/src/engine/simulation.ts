import { circleOverlapsRect, firstBlockAbove, rectsOverlap, ropeHitsBalloon } from './collision';
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BULLET_RADIUS,
  BULLET_SPEED,
  BULLET_SPREAD_VX,
  CLOCK_TIME,
  COMBO_CAP,
  DROP_CHANCE,
  DYNAMITE_WAVE_INTERVAL,
  FIRE_COOLDOWN,
  FIRST_LIFE_MILESTONE,
  FIXED_DT,
  FLOATING_TEXT_TTL,
  FRUIT_BASE_POINTS,
  FRUIT_MAX_POINTS,
  GRAPPLE_TIME,
  HARPOON_SPEED,
  HEX_TIERS,
  HIT_STOP_TIME,
  HOURGLASS_TIME,
  LIFE_MILESTONE_STEP,
  MACHINE_GUN_COOLDOWN,
  MAX_PICKUPS,
  PANIC_DANGER_WEIGHT,
  PANIC_RESPAWN_CLEAR_RADIUS,
  PICKUP_GRAVITY,
  PICKUP_SIZE,
  PICKUP_TTL,
  PLAYER_HEIGHT,
  PLAYER_HIT_TIME,
  READY_TIME,
  RESPAWN_INVULN,
  SECOND_LIFE_MILESTONE,
  SHIELD_INVULN,
  SHOOT_LOCK_TIME,
  SLOW_FACTOR,
  STAGE_CLEAR_SKIP_AFTER,
  STAGE_CLEAR_TIME,
  STARTING_LIVES,
  TIERS,
  TILE,
  TIME_BONUS_PER_SECOND,
  TIMER_EPSILON,
} from './constants';
import { addPanicProgress, panicLevelCapacity, panicTheme, stepPanicSpawner } from './panicSpawner';
import { balloonWeight, createBalloon, isSmallest, splitBalloon, stepBalloon } from './physics';
import { bodyRect, createPlayer, hurtbox, landingSurface, stepPlayer } from './player';
import { random, seedFromString, weightedPick } from './prng';
import { STAGES } from './stages';
import type {
  Balloon,
  GameEvent,
  GameMode,
  GameState,
  HudSnapshot,
  InputState,
  Pickup,
  PickupType,
  Projectile,
} from './types';

export const NO_MISS_BONUS = 5000;

const DROP_TABLE: readonly (readonly [PickupType, number])[] = [
  ['double', 14],
  ['grapple', 12],
  ['machine_gun', 12],
  ['shield', 12],
  ['hourglass', 10],
  ['clock', 10],
  ['dynamite', 8],
  ['fruit', 20],
  ['extra_life', 2],
];

export const EMPTY_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  firePressed: false,
  fireHeld: false,
  pausePressed: false,
};

export interface NewGameOptions {
  mode: GameMode;
  seed: string;
  stageIndex?: number;
}

const tileX = (col: number) => ARENA_LEFT + col * TILE;
const tileY = (row: number) => ARENA_TOP + row * TILE;

function newId(state: GameState): number {
  state.nextId += 1;
  return state.nextId;
}

export function createInitialState({ mode, seed, stageIndex = 0 }: NewGameOptions): GameState {
  const state: GameState = {
    mode,
    phase: 'ready',
    phaseTimer: READY_TIME,
    tick: 0,
    rngState: seedFromString(seed),
    stageIndex,
    theme: mode === 'panic' ? panicTheme(1) : STAGES[stageIndex].theme,
    timeRemaining: 0,
    iceFloor: false,
    score: 0,
    lives: STARTING_LIVES,
    nextLifeScore: FIRST_LIFE_MILESTONE,
    player: createPlayer(
      (ARENA_LEFT + ARENA_RIGHT) / 2,
      ARENA_BOTTOM,
      mode === 'panic' ? 'double' : 'single',
    ),
    balloons: [],
    projectiles: [],
    pickups: [],
    blocks: [],
    ladders: [],
    floatingTexts: [],
    nextId: 0,
    comboKey: '',
    comboCount: 0,
    freezeTimer: 0,
    slowTimer: 0,
    hitStopTimer: 0,
    dynamiteWaves: 0,
    dynamiteTimer: 0,
    fruitStreak: 0,
    missedThisStage: false,
    panic: { level: 1, progress: 0, spawnTimer: 0.8 },
    events: [{ type: 'ready' }],
  };
  if (mode === 'tour') loadStage(state, stageIndex);
  return state;
}

/** (Re)builds a Tour stage: geometry, balloons, player spawn and timer. Keeps score, lives and weapon. */
export function loadStage(state: GameState, index: number): void {
  const stage = STAGES[index];
  state.stageIndex = index;
  state.theme = stage.theme;
  state.iceFloor = stage.iceFloor ?? false;
  state.timeRemaining = stage.timeLimit;
  state.blocks = stage.blocks.map((block) => ({
    id: newId(state),
    type: block.type,
    x: tileX(block.col),
    y: tileY(block.row),
    w: block.w * TILE,
    h: block.h * TILE,
    hp: block.hp ?? 1,
    maxHp: block.hp ?? 1,
    revealed: block.type !== 'invisible',
    hiddenPickup: block.hiddenPickup,
  }));
  state.ladders = (stage.ladders ?? []).map((ladder) => ({
    x: tileX(ladder.col),
    top: tileY(ladder.row),
    bottom: tileY(ladder.row + ladder.h),
  }));
  state.balloons = stage.balloons.map((balloon) =>
    createBalloon({
      id: newId(state),
      kind: balloon.kind,
      tier: balloon.tier,
      color: balloon.color,
      x: tileX(balloon.col),
      y: tileY(balloon.row),
      dirX: balloon.dirX,
      dirY: balloon.dirY,
    }),
  );
  const weapon = state.player.weapon;
  const shield = state.player.hasShield;
  state.player = createPlayer(tileX(stage.playerSpawn.col), tileY(stage.playerSpawn.row), weapon);
  state.player.hasShield = shield;
  state.projectiles = [];
  state.pickups = [];
  state.floatingTexts = [];
  state.freezeTimer = 0;
  state.slowTimer = 0;
  state.dynamiteWaves = 0;
  state.fruitStreak = 0;
  state.comboKey = '';
  state.comboCount = 0;
  state.phase = 'ready';
  state.phaseTimer = READY_TIME;
  state.events.push({ type: 'ready' });
}

export function setPaused(state: GameState, paused: boolean): void {
  if (paused && state.phase === 'playing') state.phase = 'paused';
  else if (!paused && state.phase === 'paused') state.phase = 'playing';
}

/** Returns and clears the events since the last call. */
export function drainEvents(state: GameState): GameEvent[] {
  const events = state.events;
  state.events = [];
  return events;
}

const comboMultiplier = (count: number): 1 | 2 | 4 | 8 =>
  Math.min(COMBO_CAP, 2 ** Math.max(0, count - 1)) as 1 | 2 | 4 | 8;

function addScore(state: GameState, points: number): void {
  state.score += points;
  while (state.score >= state.nextLifeScore) {
    state.lives += 1;
    state.events.push({ type: 'life_up' });
    state.nextLifeScore =
      state.nextLifeScore === FIRST_LIFE_MILESTONE
        ? SECOND_LIFE_MILESTONE
        : state.nextLifeScore + LIFE_MILESTONE_STEP;
  }
}

function floatText(state: GameState, x: number, y: number, text: string, color: string): void {
  state.floatingTexts.push({ id: newId(state), x, y, text, color, ttl: FLOATING_TEXT_TTL });
}

function spawnPickup(state: GameState, type: PickupType, x: number, y: number): void {
  const clampedX = Math.min(ARENA_RIGHT - PICKUP_SIZE / 2, Math.max(ARENA_LEFT + PICKUP_SIZE / 2, x));
  state.pickups.push({
    id: newId(state),
    type,
    x: clampedX,
    y: Math.min(ARENA_BOTTOM, y),
    vy: 0,
    ttl: PICKUP_TTL,
  });
}

const basePoints = (balloon: Balloon): number =>
  balloon.kind === 'hexagon' ? HEX_TIERS[balloon.tier].points : TIERS[balloon.tier].points;

/** Scores a pop with the same-tier combo, then returns the split children. */
function popBalloon(state: GameState, balloon: Balloon): Balloon[] {
  const key = `${balloon.kind}:${balloon.tier}`;
  state.comboCount = key === state.comboKey ? Math.min(state.comboCount + 1, 4) : 1;
  state.comboKey = key;
  const multiplier = comboMultiplier(state.comboCount);
  const points = basePoints(balloon) * multiplier;
  addScore(state, points);
  floatText(state, balloon.x, balloon.y, multiplier > 1 ? `${points} ×${multiplier}` : `${points}`, '#fff');
  state.events.push({
    type: 'pop',
    x: balloon.x,
    y: balloon.y,
    tier: balloon.tier,
    kind: balloon.kind,
    color: balloon.color,
    radius: balloon.radius,
    multiplier,
  });
  if (balloon.kind === 'standard' && balloon.tier === 0) state.hitStopTimer = HIT_STOP_TIME;

  if (balloon.special === 'clock') {
    state.freezeTimer = CLOCK_TIME;
    state.events.push({ type: 'freeze' });
  }

  if (state.mode === 'tour' && state.pickups.length < MAX_PICKUPS && random(state) < DROP_CHANCE) {
    spawnPickup(state, weightedPick(state, DROP_TABLE), balloon.x, balloon.y);
  }
  if (state.mode === 'panic') {
    const level = addPanicProgress(state);
    if (level !== null) state.events.push({ type: 'level_up', level });
  }
  return splitBalloon(balloon, state.blocks, () => newId(state));
}

/** Star balloon: every balloon on screen pops cleanly for base points. */
function starClear(state: GameState): void {
  const count = state.balloons.length;
  for (const balloon of state.balloons) {
    addScore(state, basePoints(balloon));
    state.events.push({
      type: 'pop',
      x: balloon.x,
      y: balloon.y,
      tier: balloon.tier,
      kind: balloon.kind,
      color: balloon.color,
      radius: balloon.radius,
      multiplier: 1,
    });
  }
  state.balloons = [];
  state.events.push({ type: 'star', count });
}

function fire(state: GameState, input: InputState): void {
  const { player } = state;
  if (player.fireCooldown > 0) return;
  const muzzleY = player.y - PLAYER_HEIGHT * 0.8;
  if (player.weapon === 'machine_gun') {
    if (!input.fireHeld && !input.firePressed) return;
    for (const vx of [-BULLET_SPREAD_VX, 0, BULLET_SPREAD_VX]) {
      state.projectiles.push({
        id: newId(state),
        kind: 'bullet',
        x: player.x,
        baseY: muzzleY,
        tipY: muzzleY,
        vx,
        vy: -BULLET_SPEED,
        anchored: false,
        anchorTimer: 0,
      });
    }
    player.fireCooldown = MACHINE_GUN_COOLDOWN;
    state.events.push({ type: 'fire', weapon: player.weapon });
    return;
  }
  if (!input.firePressed) return;
  const maxRopes = player.weapon === 'double' ? 2 : 1;
  const ropes = state.projectiles.filter((p) => p.kind !== 'bullet').length;
  if (ropes >= maxRopes) return;
  state.projectiles.push({
    id: newId(state),
    kind: player.weapon === 'grapple' ? 'grapple' : 'harpoon',
    x: player.x,
    baseY: player.y,
    tipY: muzzleY,
    vx: 0,
    vy: -HARPOON_SPEED,
    anchored: false,
    anchorTimer: 0,
  });
  player.fireCooldown = FIRE_COOLDOWN;
  player.shootLockTimer = SHOOT_LOCK_TIME;
  state.events.push({ type: 'fire', weapon: player.weapon });
}

function stepProjectiles(state: GameState, dt: number): void {
  const kept: Projectile[] = [];
  for (const projectile of state.projectiles) {
    if (projectile.kind === 'bullet') {
      projectile.x += projectile.vx * dt;
      projectile.tipY += projectile.vy * dt;
      if (projectile.tipY < ARENA_TOP || projectile.x < ARENA_LEFT || projectile.x > ARENA_RIGHT) continue;
      const block = state.blocks.find(
        (b) =>
          projectile.x >= b.x &&
          projectile.x <= b.x + b.w &&
          projectile.tipY >= b.y &&
          projectile.tipY <= b.y + b.h,
      );
      if (block) {
        revealBlock(state, block);
        continue;
      }
      kept.push(projectile);
      continue;
    }
    if (projectile.anchored) {
      projectile.anchorTimer -= dt;
      if (projectile.anchorTimer > TIMER_EPSILON) kept.push(projectile);
      continue;
    }
    const prevTip = projectile.tipY;
    projectile.tipY -= HARPOON_SPEED * dt;
    const block = firstBlockAbove(state.blocks, projectile.x, prevTip, projectile.tipY, projectile.baseY);
    if (block) {
      projectile.tipY = block.y + block.h;
      revealBlock(state, block);
      if (block.type === 'breakable') {
        damageBlock(state, block.id);
        continue;
      }
      if (projectile.kind === 'grapple') anchor(projectile);
      if (projectile.anchored) kept.push(projectile);
      continue;
    }
    if (projectile.tipY <= ARENA_TOP) {
      projectile.tipY = ARENA_TOP;
      if (projectile.kind === 'grapple') {
        anchor(projectile);
        kept.push(projectile);
      }
      continue;
    }
    kept.push(projectile);
  }
  state.projectiles = kept;
}

function anchor(projectile: Projectile): void {
  projectile.anchored = true;
  projectile.anchorTimer = GRAPPLE_TIME;
}

function revealBlock(state: GameState, block: GameState['blocks'][number]): void {
  if (block.type !== 'invisible' || block.revealed) return;
  block.revealed = true;
  state.events.push({ type: 'reveal', x: block.x + block.w / 2, y: block.y + block.h / 2 });
}

function damageBlock(state: GameState, id: number): void {
  const block = state.blocks.find((b) => b.id === id);
  if (!block) return;
  block.hp -= 1;
  const broken = block.hp <= 0;
  state.events.push({ type: 'block_hit', x: block.x + block.w / 2, y: block.y + block.h / 2, broken });
  if (!broken) return;
  state.blocks = state.blocks.filter((b) => b.id !== id);
  if (block.hiddenPickup) spawnPickup(state, block.hiddenPickup, block.x + block.w / 2, block.y + block.h);
}

/** Each rope or bullet pops at most one balloon per tick: the lowest one it touches. */
function resolveHits(state: GameState): void {
  const popped = new Set<number>();
  const usedProjectiles = new Set<number>();
  for (const projectile of state.projectiles) {
    let target: Balloon | null = null;
    for (const balloon of state.balloons) {
      if (popped.has(balloon.id)) continue;
      const hit =
        projectile.kind === 'bullet'
          ? (balloon.x - projectile.x) ** 2 + (balloon.y - projectile.tipY) ** 2 <
            (balloon.radius + BULLET_RADIUS) ** 2
          : ropeHitsBalloon(projectile.x, projectile.tipY, projectile.baseY, balloon);
      if (hit && (!target || balloon.y > target.y)) target = balloon;
    }
    if (!target) continue;
    popped.add(target.id);
    usedProjectiles.add(projectile.id);
  }
  if (popped.size === 0) return;
  state.projectiles = state.projectiles.filter((p) => !usedProjectiles.has(p.id));
  const survivors: Balloon[] = [];
  const children: Balloon[] = [];
  let star = false;
  for (const balloon of state.balloons) {
    if (!popped.has(balloon.id)) {
      survivors.push(balloon);
      continue;
    }
    if (balloon.special === 'star') star = true;
    children.push(...popBalloon(state, balloon));
  }
  state.balloons = [...survivors, ...children];
  if (star) starClear(state);
}

function stepDynamite(state: GameState, dt: number): void {
  if (state.dynamiteWaves <= 0) return;
  state.dynamiteTimer -= dt;
  if (state.dynamiteTimer > TIMER_EPSILON) return;
  const next: Balloon[] = [];
  let split = false;
  for (const balloon of state.balloons) {
    if (isSmallest(balloon)) {
      next.push(balloon);
      continue;
    }
    split = true;
    next.push(...splitBalloon(balloon, state.blocks, () => newId(state)));
  }
  state.balloons = next;
  state.dynamiteWaves = split ? state.dynamiteWaves - 1 : 0;
  state.dynamiteTimer = DYNAMITE_WAVE_INTERVAL;
  if (split) state.events.push({ type: 'dynamite_wave' });
}

function applyPickup(state: GameState, pickup: Pickup): void {
  const { player } = state;
  switch (pickup.type) {
    case 'double':
    case 'grapple':
    case 'machine_gun':
      if (state.mode === 'tour') player.weapon = pickup.type;
      break;
    case 'shield':
      player.hasShield = true;
      break;
    case 'hourglass':
      state.slowTimer = HOURGLASS_TIME;
      break;
    case 'clock':
      state.freezeTimer = CLOCK_TIME;
      state.events.push({ type: 'freeze' });
      break;
    case 'dynamite':
      state.dynamiteWaves = 3;
      state.dynamiteTimer = 0;
      break;
    case 'fruit': {
      const points = Math.min(FRUIT_BASE_POINTS * 2 ** state.fruitStreak, FRUIT_MAX_POINTS);
      state.fruitStreak += 1;
      addScore(state, points);
      floatText(state, pickup.x, pickup.y - PICKUP_SIZE, `${points}`, '#ffd166');
      break;
    }
    case 'extra_life':
      state.lives += 1;
      state.events.push({ type: 'life_up' });
      break;
  }
  state.events.push({ type: 'pickup', pickup: pickup.type, x: pickup.x, y: pickup.y });
}

function stepPickups(state: GameState, dt: number): void {
  const body = bodyRect(state.player);
  const kept: Pickup[] = [];
  for (const pickup of state.pickups) {
    pickup.ttl -= dt;
    if (pickup.ttl <= TIMER_EPSILON) continue;
    const half = PICKUP_SIZE / 2;
    const resting = landingSurface(state, pickup.x, pickup.y, pickup.y + 0.01, half) !== null;
    if (!resting) {
      pickup.vy += PICKUP_GRAVITY * dt;
      const nextY = pickup.y + pickup.vy * dt;
      const landing = landingSurface(state, pickup.x, pickup.y, nextY, half);
      pickup.y = landing ?? nextY;
      if (landing !== null) pickup.vy = 0;
    }
    if (
      rectsOverlap(body, { x: pickup.x - half, y: pickup.y - PICKUP_SIZE, w: PICKUP_SIZE, h: PICKUP_SIZE })
    ) {
      applyPickup(state, pickup);
      continue;
    }
    kept.push(pickup);
  }
  state.pickups = kept;
}

function loseLife(state: GameState, reason: 'balloon' | 'time'): void {
  state.lives -= 1;
  state.comboKey = '';
  state.comboCount = 0;
  state.missedThisStage = true;
  state.phase = 'player_hit';
  state.phaseTimer = PLAYER_HIT_TIME;
  state.player.state = 'hit';
  state.events.push({ type: 'player_hit', x: state.player.x, y: state.player.y, reason });
}

function checkPlayerHit(state: GameState): void {
  const { player } = state;
  if (player.invulnTimer > 0) return;
  const box = hurtbox(player);
  const touching = state.balloons.some(
    (b) => !b.enteringArena && circleOverlapsRect(b.x, b.y, b.radius, box),
  );
  if (!touching) return;
  if (player.hasShield) {
    player.hasShield = false;
    player.invulnTimer = SHIELD_INVULN;
    state.events.push({ type: 'shield_break', x: player.x, y: player.y });
    return;
  }
  loseLife(state, 'balloon');
}

function afterPlayerHit(state: GameState): void {
  if (state.lives <= 0) {
    state.phase = 'game_over';
    state.events.push({ type: 'game_over' });
    return;
  }
  if (state.mode === 'tour') {
    state.player.weapon = 'single';
    state.player.hasShield = false;
    loadStage(state, state.stageIndex);
    return;
  }
  const { player } = state;
  state.balloons = state.balloons.filter(
    (b) => Math.hypot(b.x - player.x, b.y - (player.y - PLAYER_HEIGHT / 2)) > PANIC_RESPAWN_CLEAR_RADIUS,
  );
  state.projectiles = [];
  player.invulnTimer = RESPAWN_INVULN;
  player.state = 'idle';
  state.phase = 'playing';
}

function clearStage(state: GameState): void {
  const bonus =
    Math.ceil(state.timeRemaining) * TIME_BONUS_PER_SECOND + (state.missedThisStage ? 0 : NO_MISS_BONUS);
  addScore(state, bonus);
  state.projectiles = [];
  state.phase = 'stage_clear';
  state.phaseTimer = STAGE_CLEAR_TIME;
  state.events.push({ type: 'stage_clear', bonus });
}

function advanceStage(state: GameState): void {
  const next = state.stageIndex + 1;
  if (next >= STAGES.length) {
    state.phase = 'victory';
    state.events.push({ type: 'victory' });
    return;
  }
  state.missedThisStage = false;
  loadStage(state, next);
}

function stepPlaying(state: GameState, input: InputState, dt: number): void {
  if (state.hitStopTimer > 0) {
    state.hitStopTimer -= dt;
    return;
  }
  stepPlayer(state, input, dt);
  fire(state, input);
  stepProjectiles(state, dt);

  state.slowTimer = Math.max(0, state.slowTimer - dt);
  if (state.freezeTimer > 0) {
    state.freezeTimer = Math.max(0, state.freezeTimer - dt);
  } else {
    const balloonDt = state.slowTimer > 0 ? dt * SLOW_FACTOR : dt;
    for (const balloon of state.balloons) stepBalloon(balloon, state.blocks, balloonDt, state.events);
  }

  resolveHits(state);
  stepDynamite(state, dt);
  stepPickups(state, dt);
  checkPlayerHit(state);
  if (state.phase !== 'playing') return;

  if (state.mode === 'tour') {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.balloons.length === 0 && state.dynamiteWaves === 0) {
      clearStage(state);
    } else if (state.timeRemaining <= 0) {
      loseLife(state, 'time');
    }
  } else {
    stepPanicSpawner(state, dt, () => newId(state));
  }
}

function stepFloatingTexts(state: GameState, dt: number): void {
  for (const text of state.floatingTexts) {
    text.ttl -= dt;
    text.y -= 18 * dt;
  }
  state.floatingTexts = state.floatingTexts.filter((text) => text.ttl > 0);
}

/** Advances the game by one fixed tick. Mutates and returns `state`. */
export function stepSimulation(state: GameState, input: InputState, dt: number = FIXED_DT): GameState {
  state.tick += 1;
  state.player.prevX = state.player.x;
  state.player.prevY = state.player.y;
  for (const balloon of state.balloons) {
    balloon.prevX = balloon.x;
    balloon.prevY = balloon.y;
  }

  if (input.pausePressed) {
    if (state.phase === 'playing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'playing';
  }

  switch (state.phase) {
    case 'ready':
      state.phaseTimer -= dt;
      if (state.phaseTimer <= TIMER_EPSILON) state.phase = 'playing';
      break;
    case 'playing':
      stepPlaying(state, input, dt);
      break;
    case 'player_hit':
      state.phaseTimer -= dt;
      if (state.phaseTimer <= TIMER_EPSILON) afterPlayerHit(state);
      break;
    case 'stage_clear':
      state.phaseTimer -= dt;
      if (
        state.phaseTimer <= 0 ||
        (input.firePressed && state.phaseTimer < STAGE_CLEAR_TIME - STAGE_CLEAR_SKIP_AFTER)
      ) {
        advanceStage(state);
      }
      break;
    default:
      return state;
  }
  stepFloatingTexts(state, dt);
  return state;
}

export function isInDanger(state: GameState): boolean {
  return state.mode === 'panic' && balloonWeight(state.balloons) > PANIC_DANGER_WEIGHT;
}

export function toHudSnapshot(state: GameState): HudSnapshot {
  const stage = STAGES[state.stageIndex];
  return {
    mode: state.mode,
    phase: state.phase,
    score: state.score,
    lives: state.lives,
    weapon: state.player.weapon,
    hasShield: state.player.hasShield,
    stageIndex: state.stageIndex,
    stageCode: stage.code,
    stageName: stage.name,
    timeRemaining: Math.ceil(state.timeRemaining),
    comboMultiplier: comboMultiplier(state.comboCount),
    panicLevel: state.panic.level,
    panicGauge: Math.round((state.panic.progress / panicLevelCapacity(state.panic.level)) * 50) / 50,
    inDanger: isInDanger(state),
    freezeTimer: Math.ceil(state.freezeTimer),
    slowTimer: Math.ceil(state.slowTimer),
  };
}
