import { describe, expect, it } from 'vitest';
import { ARENA_TOP, CLOCK_TIME, PANIC_DANGER_WEIGHT, PANIC_FILL_PER_POP } from './constants';
import { panicLevelCapacity, panicMaxWeight, rollPanicBalloon, stepPanicSpawner } from './panicSpawner';
import { balloonWeight, createBalloon } from './physics';
import { createInitialState, drainEvents, EMPTY_INPUT, isInDanger, stepSimulation } from './simulation';
import type { GameState, InputState } from './types';

const input = (overrides: Partial<InputState> = {}): InputState => ({ ...EMPTY_INPUT, ...overrides });

function panic(seed = 'panic'): GameState {
  const state = createInitialState({ mode: 'panic', seed });
  state.phase = 'playing';
  drainEvents(state);
  return state;
}

/** Fires, lets the rope rise, then drops a balloon onto the shaft so it pops on the next tick. */
function popAbovePlayer(state: GameState, overrides: Partial<Parameters<typeof createBalloon>[0]> = {}) {
  stepSimulation(state, input({ firePressed: true }));
  for (let i = 0; i < 10; i++) stepSimulation(state, EMPTY_INPUT);
  state.nextId += 1;
  state.balloons.push(
    createBalloon({
      id: state.nextId,
      kind: 'standard',
      tier: 3,
      color: 'red',
      x: state.player.x,
      y: 150,
      dirX: 1,
      ...overrides,
    }),
  );
  stepSimulation(state, EMPTY_INPUT);
}

describe('panic mode', () => {
  it('starts with an open arena and a locked double harpoon', () => {
    const state = panic();
    expect(state.blocks).toEqual([]);
    expect(state.player.weapon).toBe('double');
    expect(state.balloons).toEqual([]);
  });

  it('drops balloons in from above the ceiling', () => {
    const state = panic();
    for (let i = 0; i < 60 && state.balloons.length === 0; i++) stepSimulation(state, EMPTY_INPUT);
    const [balloon] = state.balloons;
    expect(balloon.enteringArena).toBe(true);
    expect(balloon.y + balloon.radius).toBeLessThan(ARENA_TOP);
  });

  it('is deterministic for a seed and differs between seeds', () => {
    const spawn = (seed: string) => {
      const state = panic(seed);
      state.panic.level = 20;
      return Array.from({ length: 12 }, () => {
        state.nextId += 1;
        const b = rollPanicBalloon(state, state.nextId);
        return `${b.kind}${b.tier}${b.special}${b.x.toFixed(2)}`;
      }).join('|');
    };
    expect(spawn('a')).toBe(spawn('a'));
    expect(spawn('a')).not.toBe(spawn('b'));
  });

  it('stops spawning while the screen is at its weight cap', () => {
    const state = panic();
    state.nextId += 1;
    while (balloonWeight(state.balloons) < panicMaxWeight(1)) {
      state.balloons.push(
        createBalloon({
          id: ++state.nextId,
          kind: 'standard',
          tier: 0,
          color: 'red',
          x: 100,
          y: 60,
          dirX: 1,
        }),
      );
    }
    const count = state.balloons.length;
    for (let i = 0; i < 600; i++) stepPanicSpawner(state, 1 / 60, () => ++state.nextId);
    expect(state.balloons).toHaveLength(count);
  });

  it('mixes in hexagons and specials at higher levels', () => {
    const state = panic();
    state.panic.level = 30;
    const rolled = Array.from({ length: 400 }, () => rollPanicBalloon(state, ++state.nextId));
    expect(rolled.some((b) => b.kind === 'hexagon')).toBe(true);
    expect(rolled.some((b) => b.special === 'clock')).toBe(true);
    expect(rolled.some((b) => b.special === 'star')).toBe(true);
    expect(rolled.some((b) => b.tier === 0)).toBe(true);
  });

  it('fills the rainbow gauge with pops and levels up', () => {
    const state = panic();
    const pops = Math.ceil(panicLevelCapacity(1) / PANIC_FILL_PER_POP);
    for (let i = 0; i < pops; i++) {
      popAbovePlayer(state);
      for (let t = 0; t < 10; t++) stepSimulation(state, EMPTY_INPUT);
      state.balloons = [];
    }
    expect(state.panic.level).toBe(2);
    expect(drainEvents(state)).toContainEqual({ type: 'level_up', level: 2 });
  });

  it('flags danger above the weight threshold', () => {
    const state = panic();
    state.balloons = Array.from({ length: 5 }, () =>
      createBalloon({ id: ++state.nextId, kind: 'standard', tier: 0, color: 'red', x: 100, y: 60, dirX: 1 }),
    );
    expect(balloonWeight(state.balloons)).toBeGreaterThan(PANIC_DANGER_WEIGHT);
    expect(isInDanger(state)).toBe(true);
  });

  it('a clock balloon freezes everything when popped', () => {
    const state = panic();
    popAbovePlayer(state, { special: 'clock', color: 'gold', tier: 2 });
    expect(state.freezeTimer).toBeGreaterThan(CLOCK_TIME - 0.1);
  });

  it('a star balloon pops every balloon on screen', () => {
    const state = panic();
    for (let i = 0; i < 4; i++) {
      state.balloons.push(
        createBalloon({
          id: ++state.nextId,
          kind: 'standard',
          tier: 1,
          color: 'blue',
          x: 300,
          y: 50,
          dirX: 1,
        }),
      );
    }
    popAbovePlayer(state, { special: 'star', color: 'gold', tier: 2 });
    expect(state.balloons).toEqual([]);
    expect(drainEvents(state)).toContainEqual(expect.objectContaining({ type: 'star' }));
  });

  it('respawns in place and clears nearby balloons after a hit', () => {
    const state = panic();
    state.balloons.push(
      createBalloon({
        id: ++state.nextId,
        kind: 'standard',
        tier: 2,
        color: 'red',
        x: state.player.x,
        y: 188,
        dirX: 1,
      }),
      createBalloon({ id: ++state.nextId, kind: 'standard', tier: 2, color: 'red', x: 360, y: 40, dirX: 1 }),
    );
    stepSimulation(state, EMPTY_INPUT);
    expect(state.phase).toBe('player_hit');
    for (let i = 0; i < 80; i++) stepSimulation(state, EMPTY_INPUT);
    expect(state.phase).toBe('playing');
    expect(state.lives).toBe(2);
    expect(state.player.weapon).toBe('double');
    expect(state.balloons.every((b) => Math.abs(b.x - state.player.x) > 60)).toBe(true);
  });
});
