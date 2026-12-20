import { describe, expect, it } from 'vitest';
import { resolveEvent, resolvePlacement } from './abilityRegistry';
import { DEFAULT_CONFIG, emptyState, startGame } from './deckBuilder';
import { calculateFame } from './fameCalculator';
import { gameReducer } from './gameReducer';
import { cellAt, collectGrid, flipCard, gridCards, locate } from './helpers';
import { dismissCost } from './marketManager';
import { availableMoney, hibernate, lowFameStep, pay, postGridStep } from './roundMechanics';
import type { CardInstance, GameState } from './types';

function card(cardId: string, instanceId = cardId): CardInstance {
  return { cardId, instanceId, faceUp: true, placedOrder: 1 };
}
function stage(state: GameState, row: number, col: number, ...cards: CardInstance[]) {
  cellAt(state, row, col).stack.push(...cards);
  return cards[0];
}

describe('new starting packs', () => {
  it('Ant grants immediately spendable fame without changing scored fame', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    resolveEvent(state, card('p3_ant'), 'ON_DISMISS');
    expect(state.spendingFame).toBe(1);
    expect(state.currentFame).toBe(0);
    state.phase = 'FLIP';
    resolveEvent(state, card('p3_ant'), 'ON_DISMISS');
    expect(state.marketBonusFame).toBe(1);
  });
  it('Wasp rewards once, only below four, and consumes its discount on paid dismissal', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    stage(state, 0, 0, card('p3_wasp'));
    const target = stage(state, 0, 1, card('p3_ant'));
    stage(state, 0, 2, card('p3_ant', 'other'), card('p3_earthworm'));
    state.currentFame = 3;
    expect(lowFameStep(state)).toBe(true);
    expect(lowFameStep(state)).toBe(false);
    expect(state.marketBonusFame).toBe(1);
    expect(dismissCost(state, target)).toBe(3);
    state.spendingFame = 3;
    state.actionsRemaining = 1;
    const next = gameReducer(state, { type: 'DISMISS', id: target.instanceId });
    expect(next.error).toBeNull();
    expect(next.dismissDiscount).toBe(0);
    expect(next.spendingFame).toBe(0);
    const boundary = emptyState();
    stage(boundary, 0, 0, card('p3_wasp'));
    boundary.currentFame = 4;
    expect(lowFameStep(boundary)).toBe(false);
  });
  it('Beetle is immune while Moth, Centipede and Scorpion use only their specified positions', () => {
    const state = emptyState();
    const beetle = stage(state, 0, 0, card('p3_beetle'));
    expect(flipCard(state, beetle)).toBe(false);
    const moth = stage(state, 0, 1, card('p3_moth'));
    const centipede = stage(state, 1, 2, card('p4_centipede'));
    const scorpion = stage(state, -1, 0, card('p5_scorpion'));
    const scores = calculateFame(state);
    expect(scores[moth.instanceId]).toBe(2);
    expect(scores[centipede.instanceId]).toBe(2);
    expect(scores[scorpion.instanceId]).toBe(1);
  });
  it('Mantis offers an optional adjacent full-stack swap before scoring', () => {
    const state = emptyState();
    state.phase = 'POST_FLIP_TRIGGERS';
    const mantis = stage(state, 0, 0, card('p4_mantis'), card('p4_flea'));
    const neighbor = stage(state, 0, 1, card('p4_centipede'));
    stage(state, 1, 2, card('p4_cicada'));
    expect(postGridStep(state)).toBe(true);
    expect(state.choice?.candidates).toEqual([neighbor.instanceId]);
    let next = gameReducer(state, { type: 'CHOOSE', ids: [neighbor.instanceId] });
    next = gameReducer(next, { type: 'STEP' });
    expect(locate(next, mantis.instanceId)?.col).toBe(1);
    expect(locate(next, neighbor.instanceId)?.col).toBe(0);
    const skip = gameReducer(state, { type: 'CHOOSE', ids: [] });
    expect(skip.error).toBeNull();
    expect(skip.automatic).toHaveLength(0);
  });
  it('Cockroach grants exactly one fame and holds an entire chosen stack for one round', () => {
    const state = emptyState();
    stage(state, 0, 0, card('p4_cockroach'));
    const target = stage(state, 1, 0, card('p4_flea'), card('p4_centipede'));
    expect(lowFameStep(state)).toBe(true);
    const chosen = gameReducer(state, { type: 'CHOOSE', ids: [target.instanceId] });
    expect(chosen.marketBonusFame).toBe(1);
    const held = structuredClone(chosen);
    collectGrid(held, true);
    expect(gridCards(held)).toHaveLength(2);
    held.round++;
    collectGrid(held, true);
    expect(gridCards(held)).toHaveLength(0);
  });
  it('Cicada persists only while face up; a granted retention survives facing and Button collection ignores both', () => {
    const state = emptyState();
    const cicada = stage(state, 0, 0, card('p4_cicada'), card('p4_flea'));
    collectGrid(state, true);
    expect(gridCards(state)).toHaveLength(2);
    cicada.faceUp = false;
    hibernate(state, cicada);
    collectGrid(state, true);
    expect(gridCards(state)).toHaveLength(2);
    collectGrid(state);
    expect(gridCards(state)).toHaveLength(0);
    expect(state.playerDeck).toHaveLength(2);
  });
  it('Scarab and Cricket reward once per round and never make newly earned coins spendable', () => {
    const state = emptyState();
    const scarab = stage(state, 0, 0, card('p5_scarab'));
    stage(state, 0, 1, card('p5_cricket'));
    resolvePlacement(state, scarab);
    resolvePlacement(state, scarab);
    lowFameStep(state);
    lowFameStep(state);
    expect(state.earnedRoyalties).toBe(3);
    expect(availableMoney(state)).toBe(0);
    expect(() => pay(state, 1)).toThrow('Not enough');
    state.royalties = 4;
    state.spendingFame = 2;
    pay(state, 5);
    expect(state.spendingFame).toBe(0);
    expect(state.royalties).toBe(1);
    expect(state.earnedRoyalties).toBe(3);
  });
  it('matures royalties only at a real round boundary and deals around retained cards', () => {
    const state = startGame({ ...DEFAULT_CONFIG, starterPack: 4 });
    state.phase = 'CLEANUP';
    state.cleanupStage = 'collect';
    state.earnedRoyalties = 2;
    const cicada = state.playerDeck.find((card) => card.cardId === 'p4_cicada');
    expect(cicada).toBeDefined();
    if (!cicada) throw new Error('Missing Cicada');
    state.playerDeck = state.playerDeck.filter((card) => card !== cicada);
    cicada.faceUp = true;
    stage(state, 0, 0, cicada);
    let next = gameReducer(state, { type: 'STEP' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.round).toBe(2);
    expect(next.royalties).toBe(2);
    expect(next.earnedRoyalties).toBe(0);
    expect(next.roundStartIds).toEqual([cicada.instanceId]);
    next = gameReducer(next, { type: 'STEP' });
    expect(cellAt(next, 0, 0).stack).toHaveLength(1);
    expect(cellAt(next, 0, 1).stack).toHaveLength(1);
  });
});
