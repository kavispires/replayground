import { describe, expect, it } from 'vitest';
import { ARENA_BOTTOM, FIXED_DT, PLAYER_SPEED, TILE } from './constants';
import { createInitialState, drainEvents, EMPTY_INPUT, stepSimulation } from './simulation';
import { STAGES } from './stages';
import type { GameState, InputState } from './types';

const input = (overrides: Partial<InputState> = {}): InputState => ({ ...EMPTY_INPUT, ...overrides });
const run = (state: GameState, ticks: number, inp: InputState = EMPTY_INPUT) => {
  for (let i = 0; i < ticks; i++) stepSimulation(state, inp);
};

/** A Tour stage with its balloons frozen far away, already playing. */
function stage(index: number): GameState {
  const state = createInitialState({ mode: 'tour', seed: 'player', stageIndex: index });
  state.phase = 'playing';
  state.freezeTimer = 1000;
  for (const balloon of state.balloons) {
    balloon.x = 360;
    balloon.y = 30;
  }
  drainEvents(state);
  return state;
}

const LADDER_STAGE = STAGES.findIndex((s) => s.code === '04');
const ICE_STAGE = STAGES.findIndex((s) => s.iceFloor);

describe('walking', () => {
  it('moves at a constant speed and stops instantly on normal floors', () => {
    const state = stage(0);
    const x = state.player.x;
    run(state, 30, input({ right: true }));
    expect(state.player.x - x).toBeCloseTo(PLAYER_SPEED * 30 * FIXED_DT, 5);
    run(state, 1);
    const stopped = state.player.x;
    run(state, 10);
    expect(state.player.x).toBe(stopped);
  });

  it('slides on ice after letting go', () => {
    const state = stage(ICE_STAGE);
    run(state, 60, input({ right: true }));
    const x = state.player.x;
    run(state, 30);
    expect(state.player.x).toBeGreaterThan(x + 3);
    expect(state.player.vx).toBe(0);
  });

  it('is blocked by the sides of blocks', () => {
    const state = stage(0);
    state.blocks.push({
      id: 500,
      type: 'solid',
      x: 220,
      y: 150,
      w: 16,
      h: 50,
      hp: 1,
      maxHp: 1,
      revealed: true,
    });
    run(state, 120, input({ right: true }));
    expect(state.player.x).toBeLessThanOrEqual(220 - 7);
  });
});

describe('ladders', () => {
  it('climbs from the floor to the platform, then steps off onto it', () => {
    const state = stage(LADDER_STAGE);
    const ladder = state.ladders[0];
    state.player.x = ladder.x + 10;
    run(state, 1, input({ up: true }));
    expect(state.player.state).toBe('climb');
    expect(state.player.x).toBe(ladder.x + 8);
    run(state, 120, input({ up: true }));
    expect(state.player.y).toBe(ladder.top);
    expect(state.player.ladder).toBe(-1);
    run(state, 40, input({ left: true }));
    expect(state.player.y).toBe(ladder.top);
    expect(state.player.x).toBeLessThan(ladder.x);
  });

  it('can shoot while climbing, with the rope anchored at the feet', () => {
    const state = stage(LADDER_STAGE);
    const ladder = state.ladders[0];
    state.player.x = ladder.x + 8;
    run(state, 30, input({ up: true }));
    stepSimulation(state, input({ up: true, firePressed: true }));
    expect(state.player.state).toBe('climb');
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].baseY).toBe(state.player.y);
  });

  it('cannot step off mid-ladder, only where there is floor', () => {
    const state = stage(LADDER_STAGE);
    const ladder = state.ladders[0];
    state.player.x = ladder.x + 8;
    run(state, 30, input({ up: true }));
    const y = state.player.y;
    run(state, 10, input({ left: true }));
    expect(state.player.ladder).toBe(0);
    expect(state.player.y).toBe(y);
  });

  it('descends from the top with Down', () => {
    const state = stage(LADDER_STAGE);
    const ladder = state.ladders[0];
    state.player.x = ladder.x + 8;
    state.player.y = ladder.top;
    run(state, 200, input({ down: true }));
    expect(state.player.y).toBe(ladder.bottom);
    expect(state.player.ladder).toBe(-1);
  });
});

describe('falling', () => {
  it('walks off a platform edge and lands on the floor', () => {
    const state = stage(LADDER_STAGE);
    const platform = state.blocks[0];
    state.player.x = platform.x + platform.w - 10;
    state.player.y = platform.y;
    run(state, 90, input({ right: true }));
    expect(state.player.y).toBe(ARENA_BOTTOM);
  });
});

it('spawns on a surface in every stage', () => {
  for (let i = 0; i < STAGES.length; i++) {
    const state = createInitialState({ mode: 'tour', seed: 's', stageIndex: i });
    const y = state.player.y;
    state.phase = 'playing';
    state.freezeTimer = 100;
    run(state, 5);
    expect(state.player.y, `stage ${STAGES[i].code}`).toBe(y);
    expect(y % TILE).toBe(0);
  }
});
