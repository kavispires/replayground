import { describe, expect, it } from 'vitest';
import { CAMEO_CARDS, CARDS } from '../data/seasons';
import { resolvePlacement } from './abilityRegistry';
import { DEFAULT_CONFIG, emptyState, poolDetails, startGame } from './deckBuilder';
import { finalRoyaltyStep, spotlightStep, spotlightValue } from './economySpotlight';
import { calculateFame } from './fameCalculator';
import { gameReducer, isAutomatic } from './gameReducer';
import { cellAt, gridCards, hibernate, locate } from './helpers';
import { boxUsedCameo, markCameoUsed } from './legendaryMechanics';
import { availableMoney, postGridStep } from './roundMechanics';
import { wake } from './skyAndRecall';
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
function choose(s: GameState, ids: string[]) {
  const next = gameReducer(s, { type: 'CHOOSE', ids });
  expect(next.error, next.log.at(-1)).toBeNull();
  return structuredClone(next);
}
function use(s: GameState, c: CardInstance) {
  resolvePlacement(s, c);
  let next = choose(s, ['1']);
  next = structuredClone(gameReducer(next, { type: 'STEP' }));
  expect(next.error).toBeNull();
  return next;
}

describe('Legendary Cameo setup and lifecycle', () => {
  it.each([1, 2, 3, 4, 5])('only includes explicitly enabled, matching Season %i Cameos', (season) => {
    const config = {
      ...DEFAULT_CONFIG,
      seasons: [season],
      selectedCardIds: CARDS.filter((card) => card.season === season).map((card) => card.id),
    };
    const cameo = CAMEO_CARDS.find((card) => card.season === season);
    if (!cameo) throw new Error('Missing matching Cameo.');
    expect(poolDetails(config).count).toBe(53);
    expect(poolDetails({ ...config, cameoCardIds: [cameo.id] }).count).toBe(54);
    const s = startGame({ ...config, cameoCardIds: [cameo.id] });
    expect(
      [...s.toonDeck, ...s.toonDiscardPile, ...s.market.filter((card) => card !== null)].filter(
        (card) => card.cardId === cameo.id,
      ),
    ).toHaveLength(1);
    const other = CAMEO_CARDS.find((card) => card.season !== season);
    expect(() => startGame({ ...config, cameoCardIds: [other?.id ?? 'invalid'] })).toThrow(
      'matching Legendary',
    );
  });
  it.each([
    { id: 'cameo_kraken', name: 'Kraken', baseFame: 4 },
    { id: 'cameo_phoenix', name: 'Phoenix', baseFame: 3 },
  ])(
    'saving overrides $name’s flip immunity; ordinary WAKE scores base only without activating its power',
    ({ id, baseFame }) => {
      const s = emptyState();
      s.phase = 'FLIP';
      const cameo = stage(s, 0, 0, card(id));
      stage(s, 0, 1, card('s1_bee'));
      resolvePlacement(s, cameo);
      const next = choose(s, ['0']);
      const saved = gridCards(next).find((card) => card.instanceId === cameo.instanceId);
      if (!saved) throw new Error('Missing saved Cameo.');
      expect(saved.faceUp).toBe(false);
      expect(calculateFame(next)[saved.instanceId]).toBeUndefined();
      wake(next, saved, 'test');
      expect(calculateFame(next)[saved.instanceId]).toBe(baseFame);
      expect(next.cameoUsedIds).toHaveLength(0);
      expect(next.choice).toBeNull();
      expect(boxUsedCameo(next)).toBe(false);
    },
  );
  it('a suppressed Cameo does not offer a choice or activate', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    s.pending = [{ type: 'flip', sourceId: 'eagle' }];
    s.playerDeck = [card('cameo_dragon')];
    let next = gameReducer(s, { type: 'STEP' });
    next = gameReducer(next, { type: 'STEP' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.choice).toBeNull();
    expect(gridCards(next)[0].faceUp).toBe(false);
    expect(next.cameoUsedIds).toHaveLength(0);
  });
  it('explicit WAKE plus reveal marks a saved Cameo used, without presenting use/save again', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const warthog = stage(s, 0, 0, card('s4_warthog'));
    stage(s, 0, 1, card('cameo_unicorn', 'unicorn', false));
    s.cameoSavedIds = ['unicorn'];
    resolvePlacement(s, warthog);
    let next = choose(s, ['unicorn']);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(next.cameoUsedIds).toEqual(['unicorn']);
    expect(next.cameoSavedIds).toEqual([]);
    expect(next.royalties).toBe(3);
    expect(next.choice).toBeNull();
  });
  it('returns used Cameos to the box before post-Market dismissals, overriding retention without dismissal triggers', () => {
    const s = emptyState();
    s.phase = 'POST_MARKET_DISMISS';
    const phoenix = stage(s, -1, 0, card('cameo_phoenix'));
    s.cameoUsedIds = [phoenix.instanceId];
    s.recalledForDismiss = [phoenix.instanceId];
    hibernate(s, phoenix);
    s.persistentHeldIds = [phoenix.instanceId];
    let next = gameReducer(s, { type: 'STEP' });
    expect(next.boxedCards.map((card) => card.cardId)).toEqual(['cameo_phoenix']);
    expect(next.dismissedPile).toHaveLength(0);
    expect(next.dismissedThisRound).toHaveLength(0);
    expect(next.triggers).toHaveLength(0);
    expect(next.persistentHeldIds).toHaveLength(0);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.boxedCards).toHaveLength(1);
    expect(next.dismissedPile).toHaveLength(0);
  });
  it('a used Cameo can recast but never repeats its single-use power', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const unicorn = stage(s, 0, 0, card('cameo_unicorn'));
    const used = use(s, unicorn);
    expect(used.royalties).toBe(3);
    const instance = gridCards(used)[0];
    resolvePlacement(used, instance);
    expect(used.royalties).toBe(3);
    expect(used.choice).toBeNull();
    expect(used.cameoUsedIds).toHaveLength(1);
  });
  it('Button recasts preserve Cameo usage and dice state, then box the instance exactly once', () => {
    const s = emptyState();
    s.phase = 'BUTTON';
    s.config = {
      ...DEFAULT_CONFIG,
      seasons: [5],
      buttonCardId: 'button_axolotl',
      cameoCardIds: ['cameo_unicorn'],
    };
    s.buttonFaceUp = true;
    s.royalties = 3;
    s.spotlightDie = 2;
    s.spotlightRerolled = true;
    s.cameoUsedIds = ['unicorn'];
    stage(s, 0, 0, card('cameo_unicorn', 'unicorn'));
    for (let index = 1; index < 6; index++)
      stage(s, Math.floor(index / 3), index % 3, card('s1_bee', `bee${index}`));
    let next = gameReducer(s, { type: 'USE_BUTTON', power: 'recast' });
    for (let step = 0; step < 100 && next.phase !== 'MARKET'; step++) {
      next = next.choice
        ? gameReducer(next, { type: 'CHOOSE', ids: [next.choice.candidates[0]] })
        : gameReducer(next, { type: 'STEP' });
      expect(next.error).toBeNull();
    }
    expect(next.phase).toBe('MARKET');
    expect(next.royalties).toBe(3);
    expect(next.spotlightDie).toBe(2);
    expect(next.spotlightRerolled).toBe(true);
    next = gameReducer(next, { type: 'END_MARKET' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.boxedCards.map((card) => card.instanceId)).toEqual(['unicorn']);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.boxedCards).toHaveLength(1);
    expect(next.dismissedPile).toHaveLength(0);
  });
});

describe('Legendary Cameo powers', () => {
  it('Dragon dismisses selected grid/deck cards one at a time, respects protections and scores the pile', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const dragon = stage(s, 0, 0, card('cameo_dragon'));
    stage(s, 0, 1, card('s1_cat'), card('p3_ant'));
    s.playerDeck = [
      card('s1_snail', 'deck', false),
      card('s1_tiger', 'protected', false),
      card('s1_pig', 'pig', false),
    ];
    let next = use(s, dragon);
    expect(next.choice?.candidates).not.toContain('s1_cat');
    expect(next.choice?.candidates).not.toContain('protected');
    expect(next.choice?.candidates).not.toContain('pig');
    next = choose(next, ['p3_ant', 'deck']);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(next.dismissedPile).toHaveLength(1);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(next.dismissedPile).toHaveLength(2);
    expect(calculateFame(next)[dragon.instanceId]).toBe(6);
  });
  it('Kraken counts as three Fish and scores successful returns plus the remaining deck', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const kraken = stage(s, 0, 0, card('cameo_kraken'));
    const goldfish = stage(s, 0, 1, card('s2_goldfish'));
    const shark = stage(s, 0, 2, card('s2_shark'));
    stage(s, 1, 0, card('s1_bee'));
    let next = use(s, kraken);
    expect(calculateFame(next)[goldfish.instanceId]).toBe(5);
    expect(calculateFame(next)[shark.instanceId]).toBe(7);
    next = choose(next, ['s1_bee']);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(next.playerDeck).toHaveLength(1);
    expect(calculateFame(next)[kraken.instanceId]).toBe(8);
  });
  it('Phoenix ignores a full Sky Row, wakes first, then recalls up to three without activating reveals', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const phoenix = stage(s, 0, 0, card('cameo_phoenix'));
    stage(s, -1, 0, card('s3_sparrow'));
    stage(s, -1, 1, card('s3_hummingbird'));
    stage(s, -1, 2, card('s1_monkey'));
    stage(s, 0, 1, card('s1_eagle', 'hidden', false));
    s.dismissedPile = [card('s1_snake'), card('s3_hamster'), card('s5_mink'), card('s1_bee')];
    let next = use(s, phoenix);
    expect(locate(next, phoenix.instanceId)?.row).toBeLessThan(-1);
    expect(next.choice).toBeNull();
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(gridCards(next).find((card) => card.instanceId === 'hidden')?.faceUp).toBe(true);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(next.choice?.maxTargets).toBe(3);
    next = choose(next, ['s1_snake', 's3_hamster', 's5_mink']);
    expect(locate(next, phoenix.instanceId)?.stack).toHaveLength(4);
    expect(next.automatic).toHaveLength(0);
    expect(next.earnedRoyalties).toBe(0);
    expect(next.dismissedPile).toHaveLength(1);
  });
  it('Griffin wakes, rearranges intact stacks including empty Sky spaces, then grants persistent holds', () => {
    const s = emptyState();
    s.phase = 'POST_FLIP_TRIGGERS';
    const griffin = stage(s, 0, 0, card('cameo_griffin'));
    stage(s, 0, 1, card('s1_bee', 'bee', false), card('s1_snail', 'snail'));
    markCameoUsed(s, griffin);
    s.cameoActivationPending = null;
    postGridStep(s);
    let next = choose(s, ['bee']);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(next.choice?.kind).toBe('rearrange');
    next = choose(next, ['bee']);
    expect(next.choice?.kind).toBe('destination');
    next = choose(next, ['-1:0']);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    expect(cellAt(next, -1, 0).stack.map((card) => card.instanceId)).toEqual(['bee', 'snail']);
    next = structuredClone(gameReducer(next, { type: 'STEP' }));
    next = choose(next, []);
    expect(next.choice?.persistent).toBe(true);
    next = choose(next, ['bee']);
    expect(next.persistentHeldIds).toEqual(['bee']);
  });
  it('Unicorn grants exactly three immediately spendable coins, per-card dice and uncapped eligible final scoring', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    s.earnedRoyalties = 5;
    const unicorn = stage(s, 0, 0, card('cameo_unicorn'));
    const lemming = stage(s, 0, 1, card('s5_lemming'));
    let next = use(s, unicorn);
    expect(next.royalties).toBe(3);
    expect(next.earnedRoyalties).toBe(5);
    for (let step = 0; step < 20 && spotlightStep(next); step++) {
      if (next.choice) next = choose(next, [next.choice.sourceId === lemming.instanceId ? '6' : '1']);
    }
    expect(spotlightValue(next, lemming)).toBe(6);
    expect(spotlightValue(next, unicorn)).toBe(1);
    next.royalties = 7;
    next.currentFame = 24;
    expect(finalRoyaltyStep(next)).toBe(true);
    expect(next.choice?.candidates).toEqual(['0', '6', '7']);
    next = choose(next, ['7']);
    expect(next.currentFame).toBe(31);
    expect(next.royalties).toBe(0);
    expect(next.earnedRoyalties).toBe(5);
  });
  it('reopens Unicorn per-card choices when a newly revealed Tarsier rerolls the shared die', () => {
    const s = emptyState();
    s.phase = 'POST_FLIP_TRIGGERS';
    s.spotlightDie = 3;
    s.rng = 1;
    const unicorn = stage(s, 0, 0, card('cameo_unicorn'));
    const lemming = stage(s, 0, 1, card('s5_lemming'));
    markCameoUsed(s, unicorn);
    s.spotlightProcessed = [`unicorn:${lemming.instanceId}`];
    s.spotlightCardValues[lemming.instanceId] = 6;
    stage(s, 0, 2, card('s5_tarsier'));
    expect(spotlightStep(s)).toBe(true);
    let next = choose(s, ['3']);
    spotlightStep(next);
    next = choose(next, ['1']);
    spotlightStep(next);
    expect(next.choice?.sourceId).toBe(lemming.instanceId);
    next = choose(next, ['6']);
    expect(spotlightValue(next, lemming)).toBe(6);
  });
  it('plays Cameos and Buttons across all seasons with every card conserved, including boxed cards', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const season = (seed % 5) + 1;
      const seasons = seed % 2 ? [season] : [1, 2, 3, 4, 5];
      let s = startGame({
        ...DEFAULT_CONFIG,
        seed,
        starterPack: (seed % 5) + 1,
        seasons,
        selectedCardIds: CARDS.filter((card) => card.season && !card.isCameo).map((card) => card.id),
        cameoCardIds: CAMEO_CARDS.filter((card) => card.season && seasons.includes(card.season)).map(
          (card) => card.id,
        ),
        buttonCardId: season === 5 ? 'button_echidna' : 'button_axolotl',
      });
      const all = (s: GameState) => [
        ...s.playerDeck,
        ...gridCards(s),
        ...s.market.filter((card) => card !== null),
        ...s.toonDeck,
        ...s.dismissedPile,
        ...s.toonDiscardPile,
        ...s.boxedCards,
      ];
      const total = all(s).length;
      for (let step = 0; step < 3000 && s.phase !== 'GAME_OVER'; step++) {
        if (s.choice)
          s = gameReducer(s, {
            type: 'CHOOSE',
            ids: s.choice.optional ? [] : s.choice.candidates.slice(0, 1),
          });
        else if (s.phase === 'BUTTON' && !s.buttonEffect) s = gameReducer(s, { type: 'SKIP_BUTTON' });
        else if (isAutomatic(s)) s = gameReducer(s, { type: 'STEP' });
        else {
          const index = s.market.findIndex((card, index) => card && s.prices[index] <= availableMoney(s));
          const target = s.market[index];
          s =
            target && s.actionsRemaining
              ? gameReducer(s, { type: 'HIRE', id: target.instanceId })
              : gameReducer(s, { type: 'END_MARKET' });
        }
        expect(s.error, `seed ${seed}: ${s.log.at(-1)}`).toBeNull();
        expect(all(s)).toHaveLength(total);
        expect(new Set(all(s).map((card) => card.instanceId)).size).toBe(total);
      }
      expect(s.phase, `seed ${seed}`).toBe('GAME_OVER');
    }
  });
});
