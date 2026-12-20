import { describe, expect, it, vi } from 'vitest';
import type { Player, Space, SpaceEffect, Track } from '../types';
import { buildContext, createInitialRacers, type RaceRuntime } from './raceEngine';
import { applyDiceReroll, isRaceOver, playTurn } from './turnResolver';

// Racers whose abilities stay dormant in these scenarios: Raptor only reacts to exact moves
// of 4, Squire only to rolls of 6, and Dice only when someone uses its reroll.
const RAPTOR = 'raptor';
const SQUIRE = 'squire';
const DICE = 'dice';

/** Makes `Math.random()`-based die rolls (1 + floor(r * 6)) come up as `value`. */
function mockRoll(value: number) {
  vi.spyOn(Math, 'random').mockReturnValue((value - 1) / 6 + 0.01);
}

function makeTrack(length: number, effects: Record<number, SpaceEffect> = {}): Track {
  const spaces: Space[] = Array.from({ length: length + 1 }, (_, index) => ({
    index,
    effect: effects[index],
  }));
  return { id: 't', name: 'Test Track', length, hazardous: Object.keys(effects).length > 0, spaces };
}

function makeRuntime(owners: Record<string, string>, track = makeTrack(10)) {
  const players: Record<string, Player> = {};
  for (const ownerId of new Set(Object.values(owners))) {
    players[ownerId] = {
      id: ownerId,
      name: ownerId,
      isHuman: false,
      characterIds: [],
      usedCharacterIds: [],
      score: 0,
      chips: [],
    };
  }
  const callbacks = {
    onLog: vi.fn(),
    onRacersChange: vi.fn(),
    onStarCollected: vi.fn(),
    onStarRemoved: vi.fn(),
    requestHumanDecision: vi.fn(async () => ''),
    delay: vi.fn(async () => {}),
    requestPriorityTurn: vi.fn(),
  };
  const runtime: RaceRuntime = {
    track,
    racers: createInitialRacers(owners),
    players,
    callbacks,
    finishOrderCounter: 0,
    finishedCharacterIds: [],
    eliminatedCharacterIds: [],
    rerollUsedThisTurn: false,
    pendingRerollValue: null,
    custom: {},
    previousWinnerBaseIds: [],
    pendingMoveCancelled: false,
  };
  return { runtime, ctx: buildContext(runtime), callbacks };
}

describe('raceEngine move', () => {
  it('clamps backward moves at the start line', async () => {
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1' });
    runtime.racers[RAPTOR].position = 2;
    await ctx.move(RAPTOR, -5);
    expect(runtime.racers[RAPTOR].position).toBe(0);
  });

  it('records finish order as racers cross the line and ends the race on the second finisher', async () => {
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1', [SQUIRE]: 'p2' });
    await ctx.move(RAPTOR, 15);
    expect(runtime.racers[RAPTOR]).toMatchObject({ position: 10, finished: true, finishOrder: 0 });
    expect(isRaceOver(runtime)).toBe(false);

    await ctx.move(SQUIRE, 10);
    expect(runtime.racers[SQUIRE]).toMatchObject({ finished: true, finishOrder: 1 });
    expect(runtime.finishedCharacterIds).toEqual([RAPTOR, SQUIRE]);
    expect(isRaceOver(runtime)).toBe(true);
  });

  it('resolves rock, star and arrow hazards on landing', async () => {
    const track = makeTrack(20, { 2: { type: 'rock' }, 4: { type: 'star' }, 6: { type: 'arrow', delta: 3 } });
    const { runtime, ctx, callbacks } = makeRuntime({ [RAPTOR]: 'p1' }, track);

    await ctx.move(RAPTOR, 2);
    expect(runtime.racers[RAPTOR].tripped).toBe(true);

    await ctx.move(RAPTOR, 2);
    expect(callbacks.onStarCollected).toHaveBeenCalledWith(RAPTOR);

    await ctx.move(RAPTOR, 2);
    expect(runtime.racers[RAPTOR].position).toBe(9);
  });

  it('only triggers hazards where the racer lands, not on spaces it passes through', async () => {
    const track = makeTrack(20, { 2: { type: 'rock' } });
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1' }, track);
    await ctx.move(RAPTOR, 3);
    expect(runtime.racers[RAPTOR]).toMatchObject({ position: 3, tripped: false });
  });
});

describe('turnResolver playTurn', () => {
  it('moves the active racer by its die roll', async () => {
    mockRoll(3);
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1', [SQUIRE]: 'p2' });
    const result = await playTurn(runtime, ctx, RAPTOR);
    expect(result).toEqual({ characterId: RAPTOR, roll: 3, spacesMoved: 3, tripped: false });
    expect(runtime.racers[RAPTOR].position).toBe(3);
  });

  it('makes a tripped racer skip its move and stand back up', async () => {
    mockRoll(5);
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1' });
    runtime.racers[RAPTOR].tripped = true;

    const result = await playTurn(runtime, ctx, RAPTOR);
    expect(result).toMatchObject({ roll: null, spacesMoved: 0, tripped: true });
    expect(runtime.racers[RAPTOR]).toMatchObject({ position: 0, tripped: false });
  });

  it('uses and consumes a pre-committed reroll instead of rolling fresh', async () => {
    mockRoll(5);
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1' });
    runtime.pendingRerollValue = 2;

    const result = await playTurn(runtime, ctx, RAPTOR);
    expect(result.roll).toBe(2);
    expect(runtime.racers[RAPTOR].position).toBe(2);
    expect(runtime.pendingRerollValue).toBeNull();
  });

  it('applies and clears accumulated roll modifiers', async () => {
    mockRoll(3);
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1' });
    ctx.addRollModifier(RAPTOR, -5, SQUIRE);

    const result = await playTurn(runtime, ctx, RAPTOR);
    expect(result).toMatchObject({ roll: 3, spacesMoved: 0 });
    expect(runtime.racers[RAPTOR]).toMatchObject({ position: 0, rollModifier: 0, rollModifierSources: [] });
  });
});

describe('turnResolver applyDiceReroll', () => {
  it('stashes the new roll, marks the reroll used and moves Dice forward 1', async () => {
    mockRoll(5);
    const { runtime, ctx } = makeRuntime({ [RAPTOR]: 'p1', [DICE]: 'p2' });

    const roll = await applyDiceReroll(runtime, ctx, RAPTOR);
    expect(roll).toBe(5);
    expect(runtime.pendingRerollValue).toBe(5);
    expect(runtime.rerollUsedThisTurn).toBe(true);
    expect(runtime.racers[DICE].position).toBe(1);
  });
});
