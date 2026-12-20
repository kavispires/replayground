import { describe, expect, it } from 'vitest';
import { resolveEvent, resolvePlacement, resolvePostMarket } from './abilityRegistry';
import { DEFAULT_CONFIG, emptyState } from './deckBuilder';
import { finalRoyaltyStep, putMarketCoin, spotlightStep } from './economySpotlight';
import { calculateFame } from './fameCalculator';
import { gameReducer } from './gameReducer';
import { cellAt, discardMarketCard, dismissible, gridCards, hireCard, marketDismissible } from './helpers';
import { forcedHireTarget } from './marketManager';
import type { CardInstance, GameState } from './types';

const card = (cardId: string, instanceId = cardId, faceUp = true): CardInstance => ({
  cardId,
  instanceId,
  faceUp,
  placedOrder: 1,
});
function stage(s: GameState, row: number, col: number, ...cards: CardInstance[]) {
  cellAt(s, row, col).stack.push(...cards);
  return cards[0];
}
function choose(s: GameState, value: string) {
  const next = gameReducer(s, { type: 'CHOOSE', ids: [value] });
  expect(next.error).toBeNull();
  return structuredClone(next);
}
function resolveDice(s: GameState) {
  for (let step = 0; step < 100; step++) {
    if (s.choice) s = choose(s, s.choice.candidates[0]);
    else if (!spotlightStep(s)) return s;
  }
  throw new Error('Spotlight did not settle.');
}

describe('Season 5 economy and Spotlight', () => {
  it('defers threshold rewards until the final count after the Button decision', () => {
    const s = emptyState();
    s.config = { ...DEFAULT_CONFIG, buttonCardId: 'button_axolotl' };
    s.buttonFaceUp = true;
    s.phase = 'CHECK_FAME';
    s.currentFame = 3;
    stage(s, 0, 0, card('p5_cricket'));
    s.scoreCursor = 1;
    let next = gameReducer(s, { type: 'STEP' });
    expect(next.phase).toBe('BUTTON');
    expect(next.earnedRoyalties).toBe(0);
    next = gameReducer(next, { type: 'SKIP_BUTTON' });
    expect(next.earnedRoyalties).toBe(2);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.phase).toBe('MARKET');
    expect(next.earnedRoyalties).toBe(2);
    expect(next.buttonFaceUp).toBe(true);
  });
  it('rolls deterministically once and never rerolls on score calculation or a recount', () => {
    const s = emptyState();
    s.rng = 42;
    stage(s, 0, 0, card('s5_lemming'));
    const first = resolveDice(s);
    const rng = first.rng;
    expect(first.spotlightDie).toBeGreaterThanOrEqual(1);
    expect(first.spotlightDie).toBeLessThanOrEqual(6);
    expect(spotlightStep(first)).toBe(false);
    calculateFame(first);
    expect(first.rng).toBe(rng);
    const replay = emptyState();
    replay.rng = 42;
    stage(replay, 0, 0, card('s5_lemming'));
    expect(resolveDice(replay).spotlightDie).toBe(first.spotlightDie);
  });
  it('scores Lemming, Baboon and Dodo from the shared die', () => {
    const s = emptyState();
    s.spotlightDie = 4;
    const lemming = stage(s, 0, 0, card('s5_lemming'));
    const baboon = stage(s, 0, 1, card('s5_baboon'));
    const dodo = stage(s, 1, 0, card('s5_dodo'));
    const scores = calculateFame(s);
    expect(scores[lemming.instanceId]).toBe(4);
    expect(scores[baboon.instanceId]).toBe(2);
    expect(scores[dodo.instanceId]).toBe(-4);
  });
  it('Tarsier rerolls once, chooses its own value, and shares the new die with all other Spotlight cards', () => {
    const s = emptyState();
    s.spotlightDie = 3;
    s.rng = 1;
    stage(s, 0, 0, card('s5_tarsier'));
    stage(s, 0, 1, card('s5_tarsier', 'second'));
    stage(s, 0, 2, card('s5_lemming'));
    stage(s, 1, 0, card('s5_baboon'));
    stage(s, 1, 1, card('s5_dodo'));
    expect(spotlightStep(s)).toBe(true);
    const rng = s.rng;
    const newDie = s.spotlightDie;
    if (newDie === null) throw new Error('Tarsier did not resolve the shared Spotlight die.');
    expect(newDie).not.toBe(3);
    let next = choose(s, '3');
    spotlightStep(next);
    next = choose(next, String(newDie));
    expect(next.rng).toBe(rng);
    expect(next.spotlightRerolled).toBe(true);
    expect(calculateFame(next)).toMatchObject({
      s5_tarsier: 3,
      second: newDie,
      s5_lemming: newDie,
      s5_baboon: 6 - newDie,
      s5_dodo: -newDie,
    });
  });
  it('Lobster scores its lower row and Narwhal counts low ranks without rolling extra dice', () => {
    const s = emptyState();
    const lobster = stage(s, 1, 0, card('s5_lobster'));
    const narwhal = stage(s, 0, 0, card('s5_narwhal'));
    stage(s, 0, 1, card('s5_penguin'), card('s1_bee'));
    stage(s, 0, 2, card('s5_lemming', 'hidden', false));
    expect(spotlightStep(s)).toBe(false);
    expect(calculateFame(s)[lobster.instanceId]).toBe(5);
    expect(calculateFame(s)[narwhal.instanceId]).toBe(7);
  });
  it('Wolf counts unique face-up ranks and cannot be dismissed, without spending Royalties', () => {
    const s = emptyState();
    s.royalties = 4;
    const wolf = stage(s, 0, 0, card('s5_wolf'));
    stage(s, 0, 1, card('s5_mink'), card('s3_meerkat'));
    stage(s, 0, 2, card('s1_bee'));
    stage(s, 1, 0, card('s5_narwhal', 'hidden', false));
    expect(spotlightStep(s)).toBe(false);
    expect(calculateFame(s)[wolf.instanceId]).toBe(10);
    expect(marketDismissible(wolf)).toBe(false);
    expect(s.royalties).toBe(4);
  });
  it.each([
    ['s5_quokka', true, 0, 1, 4],
    ['s5_mink', true, 0, 1, 1],
    ['s5_quokka', false, 0, 1, 1],
    ['s5_quokka', true, 1, 1, 1],
  ] as const)('Parrot scores adjacent same-parity cards: %s/%s/%s/%s', (id, faceUp, row, col, fame) => {
    const s = emptyState();
    const parrot = stage(s, 0, 0, card('s5_parrot'));
    stage(s, row, col, card(id, 'neighbor', faceUp));
    expect(calculateFame(s)[parrot.instanceId]).toBe(fame);
  });
  it('market coins follow sorted cards, are collected on hire, and return to supply on discard', () => {
    const s = emptyState();
    s.royalties = 2;
    s.market = [card('s1_bee')];
    putMarketCoin(s, card('s5_flamingo'));
    const next = choose(s, 's1_bee');
    expect(next.marketRoyalties.s1_bee).toBe(1);
    const hired = next.market[0];
    if (!hired) throw new Error('Missing market card.');
    next.market = [null];
    hireCard(next, hired);
    expect(next.royalties).toBe(2);
    expect(next.marketRoyalties).toEqual({});
    next.marketRoyalties.s1_snail = 2;
    discardMarketCard(next, card('s1_snail'));
    expect(next.marketRoyalties).toEqual({});
  });
  it('Penguin gains two locked Royalties and Flamingo transfers only mature coins', () => {
    const s = emptyState();
    s.market = [card('s1_bee')];
    const flamingo = stage(s, 0, 0, card('s5_flamingo'));
    resolvePlacement(s, flamingo);
    expect(s.earnedRoyalties).toBe(2);
    expect(s.choice).toBeNull();
    const penguin = stage(s, 0, 1, card('s5_penguin'));
    resolvePlacement(s, penguin);
    resolvePlacement(s, penguin);
    expect(s.earnedRoyalties).toBe(4);
    s.royalties = 1;
    const secondFlamingo = stage(s, 0, 2, card('s5_flamingo', 'second-flamingo'));
    resolvePlacement(s, secondFlamingo);
    const next = choose(s, 's1_bee');
    expect(next.royalties).toBe(0);
    expect(next.earnedRoyalties).toBe(6);
    expect(next.marketRoyalties.s1_bee).toBe(1);
  });
  it('Ocelot requires spendable coins, Manatee has no upkeep, and Mandrill spends the chosen amount', () => {
    const s = emptyState();
    s.earnedRoyalties = 5;
    const ocelot = stage(s, 0, 0, card('s5_ocelot'));
    resolvePlacement(s, ocelot);
    expect(ocelot.faceUp).toBe(false);
    const manatee = stage(s, 0, 1, card('s5_manatee'));
    resolvePostMarket(s, manatee);
    expect(s.dismissedPile).toHaveLength(0);
    expect(manatee.faceUp).toBe(true);
    s.royalties = 3;
    const mandrill = stage(s, 0, 2, card('s5_mandrill'));
    resolvePlacement(s, mandrill);
    const next = choose(s, '2');
    expect(next.royalties).toBe(1);
    expect(calculateFame(next)[mandrill.instanceId]).toBe(6);
    expect(next.earnedRoyalties).toBe(5);
  });
  it('Mink earns dismissal Royalties, Kiwi only refreshes, and Okapi grants Fame plus a bonus action', () => {
    const s = emptyState();
    s.phase = 'MARKET';
    resolveEvent(s, card('s5_mink'), 'ON_DISMISS');
    expect(s.earnedRoyalties).toBe(4);
    s.market = [card('s1_bee')];
    s.prices = [3];
    resolveEvent(s, card('s5_kiwi'), 'ON_HIRE');
    expect(s.choice?.title).toContain('Kiwi');
    let next = gameReducer(s, { type: 'CHOOSE', ids: [] });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.earnedRoyalties).toBe(4);
    const mutable = structuredClone(next);
    resolveEvent(mutable, card('s5_okapi'), 'ON_HIRE');
    expect(mutable.actionsRemaining).toBe(1);
    expect(mutable.spendingFame).toBe(2);
    expect(mutable.earnedRoyalties).toBe(4);
  });
  it('Orca wakes each hidden card in animated steps and scores successful wakes only', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const orca = stage(s, 0, 0, card('s5_orca'));
    stage(s, 0, 1, card('s1_snake', 'snake', false));
    stage(s, 0, 2, card('s1_bee', 'bee', false));
    resolvePlacement(s, orca);
    let next = gameReducer(s, { type: 'STEP' });
    expect(gridCards(next).filter((card) => card.faceUp)).toHaveLength(2);
    next = gameReducer(next, { type: 'STEP' });
    expect(calculateFame(next)[orca.instanceId]).toBe(6);
    expect(next.triggers).toHaveLength(0);
    expect(next.automatic).toHaveLength(0);
  });
  it('Yak dismisses a lowest-rank face-up card without requiring Spotlight', () => {
    const s = emptyState();
    const yak = stage(s, 0, 0, card('s5_yak'));
    stage(s, 1, 0, card('s5_quokka'));
    stage(s, 1, 1, card('s1_bee'));
    resolvePostMarket(s, yak);
    expect(s.choice?.candidates).toEqual(['s1_bee']);
    const next = choose(s, 's1_bee');
    expect(next.dismissedPile[0].cardId).toBe('s1_bee');
  });
  it('Quokka stacks the next card, Gopher dismisses from the upper row, and Dolphin wakes without coins', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const quokka = stage(s, 0, 0, card('s5_quokka'));
    s.playerDeck = [card('s1_bee', 'next', false)];
    resolvePlacement(s, quokka);
    const next = gameReducer(s, { type: 'STEP' });
    expect(cellAt(next, 0, 0).stack.map((card) => card.cardId)).toEqual(['s5_quokka', 's1_bee']);
    const cast = emptyState();
    const upper = stage(cast, 0, 1, card('s5_gopher'));
    const lower = stage(cast, 1, 1, card('s5_gopher', 'lower'));
    resolvePostMarket(cast, upper);
    resolvePostMarket(cast, lower);
    expect(cast.dismissedPile.map((card) => card.instanceId)).toEqual([upper.instanceId]);
    const dolphin = stage(cast, 1, 0, card('s5_dolphin'));
    stage(cast, 1, 1, card('s1_snake', 'sleeping-snake', false));
    resolvePlacement(cast, dolphin);
    const woke = choose(cast, 'sleeping-snake');
    expect(calculateFame(woke)[dolphin.instanceId]).toBe(4);
    expect(woke.earnedRoyalties).toBe(0);
    expect(woke.automatic).toHaveLength(0);
  });
  it('Emu replaces the top deck card without coins or a self-flip', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const emu = stage(s, 0, 0, card('s5_emu'));
    s.playerDeck = [card('s1_bee'), card('s1_snail')];
    s.toonDeck = [card('s4_wombat')];
    resolvePlacement(s, emu);
    let next = gameReducer(s, { type: 'STEP' });
    expect(next.dismissedPile[0].cardId).toBe('s1_bee');
    next = gameReducer(next, { type: 'STEP' });
    expect(next.playerDeck.map((card) => card.cardId)).toEqual(['s4_wombat', 's1_snail']);
    expect(next.triggers).toHaveLength(0);
    expect(gridCards(next)[0].faceUp).toBe(true);
    expect(next.earnedRoyalties).toBe(0);
  });
  it.each([
    [2, 1, 0, true],
    [1, 1, 0, false],
    [1, 1, 1, true],
  ] as const)(
    'Dodo forces a legal purchase using Fame %s, Royalties %s and discount %s',
    (fame, coins, discount, affordable) => {
      const s = emptyState();
      s.phase = 'MARKET';
      s.actionsRemaining = 2;
      s.spendingFame = fame;
      s.royalties = coins;
      s.earnedRoyalties = 100;
      s.hireDiscount = discount;
      s.prices = [3];
      s.market = [card('s5_dodo')];
      expect(!!forcedHireTarget(s)).toBe(affordable);
      if (!affordable) return;
      expect(gameReducer(s, { type: 'END_MARKET' }).error).toContain('Dodo must be hired');
      const next = gameReducer(s, { type: 'STEP' });
      expect(next.error).toBeNull();
      expect(next.playerDeck.map((card) => card.cardId)).toEqual(['s5_dodo']);
      expect(next.actionsRemaining).toBe(1);
      expect(dismissible(card('s5_dodo'))).toBe(true);
      expect(dismissible(card('s1_pig'))).toBe(false);
    },
  );
  it('forces both Pig and Dodo while actions and funds remain', () => {
    const s = emptyState();
    s.phase = 'MARKET';
    s.actionsRemaining = 2;
    s.spendingFame = 3;
    s.prices = [1, 2];
    s.market = [card('s5_dodo'), card('s1_pig')];
    const next = gameReducer(gameReducer(s, { type: 'STEP' }), { type: 'STEP' });
    expect(next.playerDeck.map((card) => card.cardId)).toEqual(['s5_dodo', 's1_pig']);
    expect(next.actionsRemaining).toBe(0);
    expect(next.spendingFame).toBe(0);
  });
  it('Cassowary counts a seven-card grid including face-down cards, not the Royalty wallet', () => {
    const s = emptyState();
    s.royalties = 20;
    const cassowary = stage(s, 0, 0, card('s5_cassowary'));
    for (let index = 0; index < 5; index++) stage(s, 0, 1, card('s1_bee', `bee-${index}`));
    expect(calculateFame(s)[cassowary.instanceId]).toBe(3);
    stage(s, 0, 1, card('s1_bee', 'seventh', false));
    expect(calculateFame(s)[cassowary.instanceId]).toBe(7);
  });
  it('final Royalties are optional, capped at three and removed before victory without double spending', () => {
    const s = emptyState();
    s.phase = 'CHECK_FAME';
    s.currentFame = 28;
    s.royalties = 7;
    s.earnedRoyalties = 20;
    expect(finalRoyaltyStep(s)).toBe(true);
    expect(s.choice?.candidates).toEqual(['0', '2', '3']);
    let next = choose(s, '2');
    expect(next.currentFame).toBe(30);
    expect(next.royalties).toBe(5);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.result).toBe('victory');
    expect(next.spendingFame).toBe(0);
    expect(next.earnedRoyalties).toBe(20);
  });
});
