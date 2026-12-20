import { describe, expect, it } from 'vitest';
import { resolveEvent, resolvePlacement, resolvePostMarket } from './abilityRegistry';
import { DEFAULT_CONFIG, emptyState, startGame } from './deckBuilder';
import { calculateFame } from './fameCalculator';
import { flipStep } from './flipResolver';
import { gameReducer } from './gameReducer';
import { cellAt, collectGrid, flipCard, gridCards, locate, recordPlacement, swapSlots } from './helpers';
import { dismissCost } from './marketManager';
import { postGridStep } from './roundMechanics';
import type { CardInstance, GameState } from './types';

const card = (cardId: string, instanceId = cardId, faceUp = true): CardInstance => ({
  cardId,
  instanceId,
  faceUp,
  placedOrder: 1,
});
function stage(s: GameState, row: number, col: number, ...cards: CardInstance[]) {
  for (const card of cards) recordPlacement(s, card);
  cellAt(s, row, col).stack.push(...cards);
  return cards[0];
}

describe('Season 4 retention and positioning', () => {
  it('Koala retains the next card and its stack even when Bat turns face down', () => {
    const s = emptyState();
    const koala = stage(s, 0, 0, card('s4_koala'));
    s.playerDeck = [card('s3_bat')];
    resolvePlacement(s, koala);
    flipStep(s);
    while (s.revealedCardId || s.automatic.length) flipStep(s);
    expect(gridCards(s).find((card) => card.cardId === 's3_bat')?.faceUp).toBe(false);
    collectGrid(s, true);
    expect(gridCards(s).map((card) => card.cardId)).toEqual(['s4_koala', 's3_bat']);
  });
  it('Hedgehog flips face-down without retaining itself or scheduling a wake', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    s.events = [];
    const hedgehog = stage(s, 0, 0, card('s4_hedgehog'));
    resolvePlacement(s, hedgehog);
    const next = gameReducer(s, { type: 'STEP' });
    expect(gridCards(next)[0].faceUp).toBe(false);
    expect(next.hibernateUntil).toEqual({});
    expect(next.events).toContainEqual({
      type: 'selfFlip',
      cardId: 's4_hedgehog',
      instanceId: hedgehog.instanceId,
    });
    const collected = structuredClone(next);
    collectGrid(collected, true);
    expect(gridCards(collected)).toHaveLength(0);
    expect(collected.playerDeck[0].cardId).toBe('s4_hedgehog');
  });
  it('Panda persists with its whole stack, costs one Fame to dismiss, and loses retention when flipped', () => {
    const s = emptyState();
    const panda = stage(s, 0, 0, card('s4_panda'), card('p4_flea'));
    expect(dismissCost(s, panda)).toBe(1);
    collectGrid(s, true);
    expect(gridCards(s)).toHaveLength(2);
    s.roundStartIds = gridCards(s).map((card) => card.instanceId);
    expect(calculateFame(s)[panda.instanceId]).toBe(3);
    flipCard(s, panda);
    collectGrid(s, true);
    expect(gridCards(s)).toHaveLength(0);
  });
  it('Iguana dismisses an adjacent card after Market and does not swap or dismiss itself', () => {
    const s = emptyState();
    s.phase = 'POST_MARKET_DISMISS';
    const iguana = stage(s, 0, 0, card('s4_iguana'), card('s1_bee'));
    const target = stage(s, 0, 1, card('s4_wallaby'));
    expect(postGridStep(s)).toBe(false);
    resolvePostMarket(s, iguana);
    expect(s.choice?.candidates).toEqual([target.instanceId]);
    const next = gameReducer(s, { type: 'CHOOSE', ids: [target.instanceId] });
    expect(next.dismissedPile[0].cardId).toBe('s4_wallaby');
    expect(cellAt(next, 0, 0).stack.map((card) => card.cardId)).toEqual(['s4_iguana', 's1_bee']);
  });
  it('Kangaroo offers stacking only for a lower-rank next card and preserves that card’s reveal', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const kangaroo = stage(s, 0, 0, card('s4_kangaroo'));
    s.playerDeck = [card('s3_bat')];
    resolvePlacement(s, kangaroo);
    flipStep(s);
    flipStep(s);
    expect(s.choice?.kind).toBe('stack');
    let next = gameReducer(s, { type: 'CHOOSE', ids: ['s3_bat'] });
    next = gameReducer(next, { type: 'STEP' });
    next = gameReducer(next, { type: 'STEP' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.error).toBeNull();
    expect(cellAt(next, 0, 0).stack.map((card) => [card.cardId, card.faceUp])).toEqual([
      ['s4_kangaroo', true],
      ['s3_bat', false],
    ]);
  });
  it('Warthog explicitly wakes and reactivates a reveal, while ordinary wake does not', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const warthog = stage(s, 0, 0, card('s4_warthog'));
    stage(s, 0, 1, card('s1_eagle', 'eagle', false));
    resolvePlacement(s, warthog);
    let next = gameReducer(s, { type: 'CHOOSE', ids: ['eagle'] });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.pending).toContainEqual({ type: 'flip', sourceId: 'eagle' });
  });
  it('Red Panda can retain itself or any other complete stack for just the following round', () => {
    const s = emptyState();
    const redPanda = stage(s, 0, 0, card('s4_red_panda'));
    stage(s, 0, 1, card('s1_bee'), card('s1_snail'));
    stage(s, 1, 1, card('p4_flea', 'p4_flea', false));
    resolvePlacement(s, redPanda);
    expect(s.choice?.candidates).toContain(redPanda.instanceId);
    const hiddenHeld = gameReducer(s, { type: 'CHOOSE', ids: ['p4_flea'] });
    expect(hiddenHeld.hibernateUntil.p4_flea).toBe(2);
    expect(gridCards(hiddenHeld).find((card) => card.instanceId === 'p4_flea')?.faceUp).toBe(false);
    const next = gameReducer(s, { type: 'CHOOSE', ids: ['s1_bee'] });
    expect(next.error).toBeNull();
    const held = structuredClone(next);
    collectGrid(held, true);
    expect(gridCards(held).map((card) => card.cardId)).toEqual(['s1_bee', 's1_snail']);
    held.round++;
    collectGrid(held, true);
    expect(gridCards(held)).toHaveLength(0);
    const alone = emptyState();
    const self = stage(alone, 0, 0, card('s4_red_panda'));
    resolvePlacement(alone, self);
    const selfHeld = gameReducer(alone, { type: 'CHOOSE', ids: [self.instanceId] });
    expect(selfHeld.hibernateUntil[self.instanceId]).toBe(2);
  });
  it('counts unique moved cards, retained cards and actual placement order, not geometric order', () => {
    const s = emptyState();
    const octopus = stage(s, 0, 0, card('s4_octopus'));
    const elk = stage(s, 0, 1, card('s4_elk'));
    const grizzly = stage(s, 0, 2, card('s4_grizzly_bear'));
    stage(s, 1, 0, card('s4_whale'));
    s.roundStartIds = [grizzly.instanceId];
    swapSlots(s, cellAt(s, 0, 0), cellAt(s, 0, 1));
    swapSlots(s, cellAt(s, 0, 0), cellAt(s, 0, 1));
    const scores = calculateFame(s);
    expect(scores[octopus.instanceId]).toBe(6);
    expect(scores[grizzly.instanceId]).toBe(6);
    expect(scores[elk.instanceId]).toBe(6);
  });
  it('a completely retained core grid scores and advances instead of endlessly collecting', () => {
    const s = startGame(DEFAULT_CONFIG);
    for (let index = 0; index < 6; index++)
      stage(s, Math.floor(index / 3), index % 3, card('s4_panda', `p${index}`));
    s.phase = 'CLEANUP';
    s.cleanupStage = 'collect';
    let next = gameReducer(s, { type: 'STEP' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.round).toBe(2);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.phase).toBe('POST_FLIP_TRIGGERS');
  });
  it('Bison flips the previous card, remains immune, and does not hibernate', () => {
    const s = emptyState();
    const previous = stage(s, 0, 0, card('s1_bee'));
    const bison = stage(s, 0, 1, card('s4_bison'));
    resolvePlacement(s, bison);
    resolvePostMarket(s, bison);
    expect(previous.faceUp).toBe(false);
    expect(bison.faceUp).toBe(true);
    expect(flipCard(s, bison)).toBe(false);
    collectGrid(s, true);
    expect(gridCards(s)).toHaveLength(0);
  });
  it('Polar Bear retains the previous whole stack, and Wombat dismisses a face-up card when hired', () => {
    const s = emptyState();
    stage(s, 0, 0, card('s1_bee'), card('s1_snail'));
    const polarBear = stage(s, 0, 1, card('s4_polar_bear'));
    resolvePlacement(s, polarBear);
    collectGrid(s, true);
    expect(gridCards(s).map((card) => card.cardId)).toEqual(['s1_bee', 's1_snail']);
    resolveEvent(s, card('s4_wombat'), 'ON_HIRE');
    expect(s.choice?.kind).toBe('dismiss');
    expect(s.choice?.optional).toBe(false);
    expect(s.choice?.candidates).toEqual(['s1_bee', 's1_snail']);
  });
  it('Wombat can freely dismiss Dodo but not Pig, protected cards, or face-down cards', () => {
    const s = emptyState();
    stage(s, 0, 0, card('s5_dodo'));
    stage(s, 0, 1, card('s1_pig'));
    stage(s, 0, 2, card('s5_wolf'));
    stage(s, 1, 0, card('s5_mink', 'hidden', false));
    resolveEvent(s, card('s4_wombat'), 'ON_HIRE');
    expect(s.choice?.candidates).toEqual(['s5_dodo']);
    const next = gameReducer(s, { type: 'CHOOSE', ids: ['s5_dodo'] });
    expect(next.error).toBeNull();
    expect(next.dismissedPile.map((card) => card.cardId)).toEqual(['s5_dodo']);
  });
  it.each([
    ['s3_frog', false],
    ['s3_bat', true],
    ['s4_whale', true],
  ])('Pangolin stacks on %s only at rank nine or higher', (previousId, stacks) => {
    const s = emptyState();
    stage(s, 0, 0, card(previousId));
    const pangolin = stage(s, 0, 1, card('s4_pangolin'));
    resolvePlacement(s, pangolin);
    expect(locate(s, pangolin.instanceId)?.col).toBe(stacks ? 0 : 1);
    expect(flipCard(s, pangolin)).toBe(false);
  });
  it('Armadillo no longer hibernates, Gazelle uses row Fame, and Whale counts high-rank face-up cards', () => {
    const s = emptyState();
    stage(s, 0, 0, card('s1_bee'));
    const armadillo = stage(s, 0, 1, card('s4_armadillo'));
    resolvePlacement(s, armadillo);
    expect(locate(s, armadillo.instanceId)?.col).toBe(0);
    expect(s.hibernateUntil).toEqual({});
    const gazelle = stage(s, 0, 1, card('s4_gazelle'));
    resolvePlacement(s, gazelle);
    const whale = stage(s, 1, 1, card('s4_whale'));
    stage(s, 1, 2, card('s3_moose', 'hidden', false));
    expect(calculateFame(s)[gazelle.instanceId]).toBe(7);
    expect(calculateFame(s)[whale.instanceId]).toBe(9);
    expect(postGridStep(s)).toBe(false);
  });
});
