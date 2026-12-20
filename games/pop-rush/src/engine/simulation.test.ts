import { describe, expect, it } from 'vitest';
import {
  ARENA_BOTTOM,
  ARENA_TOP,
  CLOCK_TIME,
  DYNAMITE_WAVE_INTERVAL,
  FIXED_DT,
  GRAPPLE_TIME,
  PLAYER_HIT_TIME,
  READY_TIME,
  SMALLEST_TIER,
  STAGE_CLEAR_TIME,
  TIERS,
} from './constants';
import { createBalloon } from './physics';
import {
  createInitialState,
  drainEvents,
  EMPTY_INPUT,
  NO_MISS_BONUS,
  setPaused,
  stepSimulation,
  toHudSnapshot,
} from './simulation';
import { STAGES } from './stages';
import type { Balloon, BalloonTier, Block, GameState, InputState, PickupType } from './types';

const input = (overrides: Partial<InputState> = {}): InputState => ({ ...EMPTY_INPUT, ...overrides });

const PARKED = new Set<number>();
const live = (state: GameState) => state.balloons.filter((b) => !PARKED.has(b.id));
const playBlocks = (state: GameState) => state.blocks.filter((b) => !PARKED.has(b.id));

/**
 * An empty Tour arena that is already playing, with the player at x = 100. A small balloon is parked in a
 * sealed box in the top-right corner so the stage doesn't clear itself.
 */
function arena(): GameState {
  const state = createInitialState({ mode: 'tour', seed: 'test' });
  state.balloons = [];
  state.blocks = [];
  state.ladders = [];
  state.phase = 'playing';
  state.player.x = 100;
  state.player.y = ARENA_BOTTOM;
  state.rngState = 1;
  for (const wall of [
    { x: 336, y: 0, w: 4, h: 56 },
    { x: 336, y: 52, w: 48, h: 4 },
  ]) {
    PARKED.add(addBlock(state, wall).id);
  }
  PARKED.add(addBalloon(state, { tier: 3, x: 358, y: 30 }).id);
  drainEvents(state);
  return state;
}

function addBalloon(state: GameState, overrides: Partial<Parameters<typeof createBalloon>[0]> = {}): Balloon {
  state.nextId += 1;
  const balloon = createBalloon({
    id: state.nextId,
    kind: 'standard',
    tier: 2,
    color: 'red',
    x: 300,
    y: 60,
    dirX: 1,
    ...overrides,
  });
  state.balloons.push(balloon);
  return balloon;
}

function addBlock(state: GameState, block: Partial<Block> & Pick<Block, 'x' | 'y' | 'w' | 'h'>): Block {
  state.nextId += 1;
  const full: Block = { id: state.nextId, type: 'solid', hp: 1, maxHp: 1, revealed: true, ...block };
  state.blocks.push(full);
  return full;
}

/** Ticks needed for `seconds` to elapse, with one spare for floating-point drift. */
const ticksFor = (seconds: number) => Math.ceil(seconds / FIXED_DT) + 1;

const run = (state: GameState, ticks: number, inp: InputState = EMPTY_INPUT) => {
  for (let i = 0; i < ticks; i++) stepSimulation(state, inp);
};

/** Fires one harpoon (edge-triggered) and keeps the world otherwise still. */
function fireOnce(state: GameState) {
  stepSimulation(state, input({ firePressed: true, fireHeld: true }));
}

describe('firing', () => {
  it('only fires on the press edge, and a single harpoon allows one rope', () => {
    const state = arena();
    run(state, 10, input({ fireHeld: true }));
    expect(state.projectiles).toHaveLength(0);
    fireOnce(state);
    run(state, 10);
    fireOnce(state);
    expect(state.projectiles).toHaveLength(1);
  });

  it('allows two ropes with the double harpoon', () => {
    const state = arena();
    state.player.weapon = 'double';
    fireOnce(state);
    run(state, 10);
    fireOnce(state);
    expect(state.projectiles.filter((p) => p.kind === 'harpoon')).toHaveLength(2);
  });

  it('stops a harpoon at the underside of the first solid block', () => {
    const state = arena();
    const block = addBlock(state, { x: 90, y: 100, w: 24, h: 8 });
    fireOnce(state);
    run(state, 30);
    expect(state.projectiles).toHaveLength(0);
    expect(state.blocks).toContain(block);
  });

  it('breaks glass and drops its hidden prize', () => {
    const state = arena();
    addBlock(state, { x: 90, y: 100, w: 24, h: 8, type: 'breakable', hiddenPickup: 'shield' });
    fireOnce(state);
    run(state, 30);
    expect(playBlocks(state)).toHaveLength(0);
    expect(state.pickups.map((p) => p.type)).toEqual(['shield']);
  });

  it('machine gun bullets cannot break glass', () => {
    const state = arena();
    state.player.weapon = 'machine_gun';
    addBlock(state, { x: 80, y: 100, w: 40, h: 8, type: 'breakable' });
    run(state, 60, input({ fireHeld: true }));
    expect(playBlocks(state)).toHaveLength(1);
  });

  it('anchors a grapple to the ceiling until it expires', () => {
    const state = arena();
    state.player.weapon = 'grapple';
    fireOnce(state);
    run(state, 60);
    expect(state.projectiles[0]).toMatchObject({ kind: 'grapple', anchored: true, tipY: ARENA_TOP });
    run(state, ticksFor(GRAPPLE_TIME));
    expect(state.projectiles).toHaveLength(0);
  });
});

describe('rope hits', () => {
  it('the whole shaft pops a balloon, not just the tip', () => {
    const state = arena();
    state.freezeTimer = 100;
    fireOnce(state);
    run(state, 20);
    const tip = state.projectiles[0].tipY;
    addBalloon(state, { tier: 3, x: 100, y: tip + 60 });
    run(state, 1);
    expect(live(state)).toHaveLength(0);
    expect(state.projectiles).toHaveLength(0);
  });

  it('one rope pops only the lowest of two balloons touching it on the same tick', () => {
    const state = arena();
    state.freezeTimer = 100;
    fireOnce(state);
    run(state, 20);
    const high = addBalloon(state, { tier: 3, x: 100, y: 80 });
    const low = addBalloon(state, { tier: 3, x: 100, y: 150 });
    run(state, 1);
    expect(live(state).map((b) => b.id)).toEqual([high.id]);
    expect(state.balloons).not.toContain(low);
    expect(state.projectiles).toHaveLength(0);
  });

  it('popping splits into two children that are not popped on the same tick', () => {
    const state = arena();
    state.freezeTimer = 100;
    fireOnce(state);
    run(state, 20);
    addBalloon(state, { tier: 1, x: 100, y: 120 });
    run(state, 1);
    expect(live(state).map((b) => b.tier)).toEqual([2, 2]);
  });
});

describe('scoring', () => {
  it('doubles consecutive same-tier pops up to 8×', () => {
    const state = arena();
    state.freezeTimer = 100;
    const gained: number[] = [];
    for (let i = 0; i < 5; i++) {
      const before = state.score;
      fireOnce(state);
      run(state, 5);
      addBalloon(state, { tier: 3, x: 100, y: 150 });
      run(state, 1);
      gained.push(state.score - before);
      run(state, 10);
    }
    const base = TIERS[3].points;
    expect(gained).toEqual([base, base * 2, base * 4, base * 8, base * 8]);
  });

  it('resets the combo when a different tier pops', () => {
    const state = arena();
    state.freezeTimer = 100;
    for (const tier of [3, 3, 2] as BalloonTier[]) {
      fireOnce(state);
      run(state, 5);
      addBalloon(state, { tier, x: 100, y: 150 });
      run(state, 1);
      run(state, 10);
      state.balloons = state.balloons.filter((b) => PARKED.has(b.id));
    }
    expect(toHudSnapshot(state).comboMultiplier).toBe(1);
  });

  it('awards extra lives at 50k, 150k and then every 200k', () => {
    const state = arena();
    state.freezeTimer = 100;
    state.score = 49_950;
    fireOnce(state);
    run(state, 5);
    addBalloon(state, { tier: 3, x: 100, y: 150 });
    run(state, 1);
    expect(state.lives).toBe(4);
    expect(state.nextLifeScore).toBe(150_000);
  });
});

describe('pickups', () => {
  function collect(type: PickupType): GameState {
    const state = arena();
    state.pickups.push({ id: 999, type, x: 100, y: ARENA_BOTTOM, vy: 0, ttl: 6 });
    run(state, 1);
    return state;
  }

  it('fall onto the floor and despawn after their lifetime', () => {
    const state = arena();
    state.pickups.push({ id: 1, type: 'fruit', x: 300, y: 50, vy: 0, ttl: 6 });
    run(state, 120);
    expect(state.pickups[0].y).toBe(ARENA_BOTTOM);
    run(state, 6 * 60);
    expect(state.pickups).toHaveLength(0);
  });

  it('weapons replace the current weapon', () => {
    expect(collect('machine_gun').player.weapon).toBe('machine_gun');
  });

  it('the clock freezes balloons in place', () => {
    const state = collect('clock');
    const balloon = addBalloon(state, { tier: 1, x: 300, y: 60 });
    run(state, 60);
    expect([balloon.x, balloon.y]).toEqual([300, 60]);
    run(state, ticksFor(CLOCK_TIME));
    expect(balloon.y).not.toBe(60);
  });

  it('the hourglass halves balloon speed', () => {
    const slow = collect('hourglass');
    const normal = arena();
    const a = addBalloon(slow, { x: 200, dirX: 1 });
    const b = addBalloon(normal, { x: 200, dirX: 1 });
    run(slow, 30);
    run(normal, 30);
    expect(a.x - 200).toBeCloseTo((b.x - 200) / 2, 5);
  });

  it('dynamite splits everything down to the smallest tier in staggered waves', () => {
    const state = collect('dynamite');
    addBalloon(state, { tier: 0, x: 300, y: 60 });
    state.freezeTimer = 100;
    run(state, 1);
    expect(live(state).every((b) => b.tier === 1)).toBe(true);
    run(state, Math.round(DYNAMITE_WAVE_INTERVAL / FIXED_DT));
    expect(live(state).every((b) => b.tier === 2)).toBe(true);
    run(state, Math.round(DYNAMITE_WAVE_INTERVAL / FIXED_DT));
    expect(live(state)).toHaveLength(8);
    expect(live(state).every((b) => b.tier === SMALLEST_TIER)).toBe(true);
  });

  it('fruit escalates within a stage', () => {
    const state = arena();
    for (let i = 0; i < 2; i++)
      state.pickups.push({ id: 900 + i, type: 'fruit', x: 100, y: ARENA_BOTTOM, vy: 0, ttl: 6 });
    run(state, 1);
    expect(state.score).toBe(500 + 1000);
  });
});

describe('getting hit', () => {
  it('a shield absorbs one hit and grants brief invulnerability', () => {
    const state = arena();
    state.player.hasShield = true;
    addBalloon(state, { tier: 2, x: 100, y: ARENA_BOTTOM - 12 });
    run(state, 1);
    expect(state.player.hasShield).toBe(false);
    expect(state.phase).toBe('playing');
    expect(state.player.invulnTimer).toBeGreaterThan(1);
  });

  it('losing a life in Tour restarts the stage with a single harpoon', () => {
    const state = createInitialState({ mode: 'tour', seed: 'x', stageIndex: 1 });
    state.phase = 'playing';
    state.player.weapon = 'double';
    state.balloons = [];
    addBalloon(state, { tier: 2, x: state.player.x, y: ARENA_BOTTOM - 12 });
    run(state, 1);
    expect(state.phase).toBe('player_hit');
    run(state, ticksFor(PLAYER_HIT_TIME));
    expect(state.phase).toBe('ready');
    expect(state.lives).toBe(2);
    expect(state.player.weapon).toBe('single');
    expect(state.balloons).toHaveLength(STAGES[1].balloons.length);
  });

  it('runs out of lives into game over', () => {
    const state = arena();
    state.lives = 1;
    addBalloon(state, { tier: 2, x: 100, y: ARENA_BOTTOM - 12 });
    run(state, 1 + ticksFor(PLAYER_HIT_TIME));
    expect(state.phase).toBe('game_over');
    expect(drainEvents(state)).toContainEqual({ type: 'game_over' });
  });

  it('running out of time costs a life', () => {
    const state = arena();
    addBalloon(state);
    state.timeRemaining = 0.01;
    run(state, 1);
    expect(state.phase).toBe('player_hit');
    expect(state.lives).toBe(2);
  });
});

describe('stage flow', () => {
  it('starts with a READY pause before balloons move', () => {
    const state = createInitialState({ mode: 'tour', seed: 'x' });
    const [balloon] = state.balloons;
    const start = { x: balloon.x, y: balloon.y };
    run(state, Math.floor(READY_TIME / FIXED_DT) - 1);
    expect({ x: balloon.x, y: balloon.y }).toEqual(start);
    run(state, 2);
    expect(state.phase).toBe('playing');
  });

  it('clearing a stage awards the time bonus plus no-miss bonus, then loads the next stage', () => {
    const state = arena();
    state.balloons = [];
    state.timeRemaining = 42.3;
    run(state, 1);
    expect(state.phase).toBe('stage_clear');
    expect(state.score).toBe(43 * 100 + NO_MISS_BONUS);
    run(state, ticksFor(STAGE_CLEAR_TIME));
    expect(state.stageIndex).toBe(1);
    expect(state.phase).toBe('ready');
  });

  it('clearing the last stage is a victory', () => {
    const state = createInitialState({ mode: 'tour', seed: 'x', stageIndex: STAGES.length - 1 });
    state.balloons = [];
    state.phase = 'playing';
    run(state, 1 + ticksFor(STAGE_CLEAR_TIME));
    expect(state.phase).toBe('victory');
  });

  it('pauses and resumes', () => {
    const state = arena();
    const balloon = addBalloon(state);
    run(state, 1, input({ pausePressed: true }));
    expect(state.phase).toBe('paused');
    const x = balloon.x;
    run(state, 30);
    expect(balloon.x).toBe(x);
    setPaused(state, false);
    run(state, 1);
    expect(balloon.x).not.toBe(x);
  });
});

describe('determinism', () => {
  it('replays identically from the same seed and inputs', () => {
    const play = () => {
      const state = createInitialState({ mode: 'panic', seed: 'same' });
      for (let i = 0; i < 1200; i++) {
        stepSimulation(
          state,
          input({ left: i % 200 < 100, right: i % 200 >= 100, firePressed: i % 20 === 0 }),
        );
      }
      return JSON.stringify({ ...state, events: [] });
    };
    expect(play()).toBe(play());
  });
});
