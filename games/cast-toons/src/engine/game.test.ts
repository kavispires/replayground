import { describe, expect, it } from 'vitest';
import { CARDS, definition } from '../data/seasons';
import {
  eventHandlers,
  placeHandlers,
  postMarketHandlers,
  resolvePlacement,
  resolvePostMarket,
} from './abilityRegistry';
import { DEFAULT_CONFIG, emptyState, poolDetails, startGame } from './deckBuilder';
import { calculateFame, fameHandlers } from './fameCalculator';
import { flipStep as animationStep } from './flipResolver';
import { gameReducer, isAutomatic } from './gameReducer';
import { cellAt, dismissCard, dismissible, gridCards, locate } from './helpers';
import { dismissCost, insertMarketCard } from './marketManager';
import { lowFameHandlers, postGridHandlers } from './roundMechanics';
import type { CardInstance, GameState, SetupConfig } from './types';

function card(cardId: string, index = 0, faceUp = true): CardInstance {
  return { cardId, instanceId: `${cardId}_${index}`, faceUp, placedOrder: index + 1 };
}
function stage(state: GameState, row: number, col: number, ...cards: CardInstance[]) {
  cellAt(state, row, col).stack.push(...cards);
  return cards[0];
}
function flipStep(state: GameState) {
  animationStep(state);
  while (state.revealedCardId) animationStep(state);
}
function advance(state: GameState, stop: (state: GameState) => boolean, limit = 400): GameState {
  let next = state;
  for (let i = 0; i < limit && !stop(next); i++) {
    next = gameReducer(next, { type: 'STEP' });
    expect(next.error).toBeNull();
  }
  expect(stop(next)).toBe(true);
  return next;
}
const combined: SetupConfig = {
  ...DEFAULT_CONFIG,
  seasons: [1, 2],
  selectedCardIds: CARDS.filter((c) => !c.isStarter && !c.soloExcluded).map((c) => c.id),
};

describe('solo setup', () => {
  it.each([
    [1, 28],
    [2, 28],
  ])('builds the solo starter and Season %i deck', (season, deckSize) => {
    const state = startGame({
      ...DEFAULT_CONFIG,
      seasons: [season],
      selectedCardIds: CARDS.filter((card) => card.season === season && !card.soloExcluded).map(
        (card) => card.id,
      ),
    });
    expect(state.playerDeck).toHaveLength(6);
    expect(state.playerDeck.filter((c) => c.cardId === 's1_caterpillar')).toHaveLength(2);
    expect(state.playerDeck.filter((c) => c.cardId === 's1_skunk')).toHaveLength(1);
    expect(state.playerDeck.every((c) => definition(c).season === undefined)).toBe(true);
    expect(
      [
        ...state.playerDeck,
        ...state.toonDeck,
        ...state.market.filter((c) => c !== null),
        ...state.toonDiscardPile,
      ].every((c) => !definition(c).soloExcluded),
    ).toBe(true);
    expect(state.toonDiscardPile).toHaveLength(20);
    expect(state.toonDeck).toHaveLength(deckSize);
  });
  it.each([
    ['easy', 31],
    ['normal', 28],
    ['hard', 25],
  ] as const)('keeps %i cards for combined %s', (difficulty, kept) => {
    const state = startGame({ ...combined, difficulty });
    expect(state.toonDeck.length).toBe(kept);
    expect(state.market).toHaveLength(7);
    expect(state.toonDiscardPile).toHaveLength(106 - kept - 7);
  });
  it('supports independent starting packs and market seasons', () => {
    const state = startGame({ ...DEFAULT_CONFIG, starterPack: 2 });
    expect(state.playerDeck.filter((c) => c.cardId === 's2_mosquito')).toHaveLength(2);
    expect(state.playerDeck.filter((c) => c.cardId === 's2_firefly')).toHaveLength(1);
    expect(state.playerDeck.every((c) => definition(c).starterPack === 2)).toBe(true);
    expect(state.toonDeck.every((c) => definition(c).season === 1)).toBe(true);
  });
  it('offers five independent starting packs and never includes starters in a season pool', () => {
    for (const starterPack of [1, 2, 3, 4, 5]) {
      for (const season of [1, 2]) {
        const state = startGame({
          ...DEFAULT_CONFIG,
          starterPack,
          seasons: [season],
          selectedCardIds: CARDS.filter((c) => c.season === season).map((c) => c.id),
        });
        expect(state.playerDeck).toHaveLength(6);
        expect(state.playerDeck.every((c) => definition(c).starterPack === starterPack)).toBe(true);
        expect(poolDetails(state.config).pool.every((c) => !c.isStarter && c.starterPack === undefined)).toBe(
          true,
        );
      }
    }
    expect(() => startGame({ ...DEFAULT_CONFIG, starterPack: 6 })).toThrow('valid starting pack');
  });
  it('rejects undersized granular pools and empty selections', () => {
    expect(() => startGame({ ...DEFAULT_CONFIG, selectedCardIds: ['s1_dog'] })).toThrow('at least');
    expect(() => startGame({ ...combined, selectedCardIds: ['s1_dog'] })).toThrow('at least 35');
    expect(poolDetails({ ...DEFAULT_CONFIG, seasons: [] }).count).toBe(0);
  });
  it('rejects unsupported solo rules', () => {
    const config = { ...DEFAULT_CONFIG };
    Reflect.set(config, 'soloRules', 'unsupported');
    expect(() => startGame(config)).toThrow('Choose valid Solo Rules');
  });
  it('is reproducible for a given seed without mutating its input', () => {
    expect(startGame({ ...combined, seed: 42 })).toEqual(startGame({ ...combined, seed: 42 }));
  });
});

describe('sequential flip resolution', () => {
  it('shows a reveal before animating its on-place effect', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s1_monkey')];
    animationStep(state);
    expect(cellAt(state, 0, 0).stack[0].cardId).toBe('s1_monkey');
    animationStep(state);
    expect(cellAt(state, 0, 0).stack).toHaveLength(0);
    expect(cellAt(state, -1, 0).stack[0].cardId).toBe('s1_monkey');
  });
  it('fills the six core slots in reading order', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = Array.from({ length: 7 }, (_, i) => card('s1_bee', i, false));
    for (let i = 0; i < 7; i++) flipStep(state);
    expect(state.phase).toBe('POST_FLIP_TRIGGERS');
    expect(gridCards(state).map((c) => c.instanceId)).toEqual(
      Array.from({ length: 6 }, (_, i) => `s1_bee_${i}`),
    );
    expect(state.playerDeck).toHaveLength(1);
  });
  it('stacks the next card, including when Ostrich occupies the last core slot', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [
      ...Array.from({ length: 5 }, (_, i) => card('s1_bee', i)),
      card('s1_ostrich'),
      card('s1_snail'),
    ];
    for (let i = 0; i < 7; i++) flipStep(state);
    expect(cellAt(state, 1, 2).stack.map((c) => c.cardId)).toEqual(['s1_ostrich', 's1_snail']);
  });
  it('suppresses a flipped card ability but respects cannot-be-flipped', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s1_eagle'), card('s1_ostrich'), card('s1_bee')];
    flipStep(state);
    flipStep(state);
    expect(cellAt(state, 0, 1).stack[0].faceUp).toBe(false);
    expect(state.pending).toHaveLength(0);
    state.playerDeck = [card('s1_eagle', 1), card('s1_rabbit')];
    flipStep(state);
    flipStep(state);
    expect(gridCards(state).find((c) => c.cardId === 's1_rabbit')?.faceUp).toBe(true);
  });
  it('Elephant flips the previous card without reactivating its ability', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s1_bee'), card('s1_elephant')];
    flipStep(state);
    flipStep(state);
    expect(gridCards(state)[0].faceUp).toBe(false);
  });
  it('moves Monkey above the upper row and fills its original slot next', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s1_monkey'), card('s1_bee')];
    flipStep(state);
    flipStep(state);
    expect(cellAt(state, -1, 0).stack[0].cardId).toBe('s1_monkey');
    expect(cellAt(state, 0, 0).stack[0].cardId).toBe('s1_bee');
  });
  it('Monkey preserves its exact slot even when revealed into a stack', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s1_ostrich'), card('s1_monkey'), card('s1_bee')];
    flipStep(state);
    flipStep(state);
    flipStep(state);
    expect(cellAt(state, 0, 0).stack.map((c) => c.cardId)).toEqual(['s1_ostrich', 's1_bee']);
  });
  it('Gorilla uses additional rows without consuming a core slot', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    stage(state, -1, 0, card('s1_monkey'));
    state.playerDeck = [card('s2_gorilla'), card('s1_bee'), card('s1_snail')];
    flipStep(state);
    flipStep(state);
    flipStep(state);
    expect(cellAt(state, -2, 0).stack[0].cardId).toBe('s1_bee');
    expect(cellAt(state, 0, 1).stack[0].cardId).toBe('s1_snail');
  });
  it('Salamander returns low ranks face-down to the bottom without activation', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s2_salamander'), card('s1_ostrich'), card('s1_snail')];
    flipStep(state);
    flipStep(state);
    expect(state.playerDeck.map((c) => c.cardId)).toEqual(['s1_snail', 's1_ostrich']);
    expect(state.playerDeck[1].faceUp).toBe(false);
    expect(state.pending).toHaveLength(0);
  });
  it('ends a Crab-only return loop immediately', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s1_bee'), card('s2_crab'), card('s2_crab', 1)];
    flipStep(state);
    flipStep(state);
    expect(state.phase).toBe('POST_FLIP_TRIGGERS');
    expect(state.playerDeck).toHaveLength(2);
  });
  it('Coyote returns the previous card, or stacks with a protected Zebra', () => {
    const state = emptyState();
    const bee = stage(state, 0, 0, card('s1_bee', 0));
    const coyote = stage(state, 0, 1, card('s2_coyote', 1));
    resolvePlacement(state, coyote);
    expect(state.playerDeck[0].instanceId).toBe(bee.instanceId);
    expect(locate(state, coyote.instanceId)?.col).toBe(1);
    const protectedState = emptyState();
    stage(protectedState, 0, 0, card('s2_zebra', 0));
    const next = stage(protectedState, 0, 1, card('s2_coyote', 1));
    resolvePlacement(protectedState, next);
    expect(cellAt(protectedState, 0, 0).stack).toHaveLength(2);
  });
  it('Zebra lets the player choose a tied lowest rank and takes its space', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    stage(state, 0, 0, card('s1_bee'));
    stage(state, 0, 1, card('s1_snail'));
    const zebra = stage(state, 0, 2, card('s2_zebra', 2));
    resolvePlacement(state, zebra);
    expect(state.choice?.candidates).toHaveLength(2);
    const next = gameReducer(state, { type: 'CHOOSE', ids: ['s1_snail_0'] });
    expect(locate(next, zebra.instanceId)?.col).toBe(1);
    expect(next.playerDeck[0].cardId).toBe('s1_snail');
  });
  it('Snake animates dismissal and acquisition as distinct steps', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s1_snake'), card('s2_crow'), card('s1_bee')];
    state.toonDeck = [card('s1_ostrich'), card('s1_snail')];
    flipStep(state);
    expect(state.dismissedPile).toHaveLength(0);
    flipStep(state);
    expect(state.dismissedPile[0].cardId).toBe('s2_crow');
    expect(state.triggers[0].event).toBe('ON_DISMISS');
    flipStep(state);
    expect(cellAt(state, 0, 0).stack.map((c) => c.cardId)).toEqual(['s1_snake', 's1_ostrich']);
    expect(state.pending[0].type).toBe('stack');
  });
  it('Mongoose respects dismissal immunity and draws to the top', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.playerDeck = [card('s2_mongoose'), card('s1_tiger')];
    state.toonDeck = [card('s1_bee')];
    flipStep(state);
    flipStep(state);
    flipStep(state);
    expect(state.dismissedPile).toHaveLength(0);
    expect(state.playerDeck.map((c) => c.cardId)).toEqual(['s1_bee', 's1_tiger']);
  });
});

describe('completed Season 1 rules', () => {
  it('Cat counts dismissed starters from either pack, not low-rank toons, and cannot be dismissed', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.actionsRemaining = 2;
    state.spendingFame = 10;
    const cat = stage(state, 0, 0, card('s1_cat'));
    stage(state, 0, 1, card('s1_bee'), card('s1_snail'), card('s1_skunk'));
    state.dismissedPile = [card('s1_caterpillar'), card('s2_mosquito'), card('s1_ostrich')];
    expect(calculateFame(state)[cat.instanceId]).toBe(3);
    expect(dismissCard(state, cat)).toBe(false);
    const next = gameReducer(state, { type: 'DISMISS', id: cat.instanceId });
    expect(next.error).toContain('can be dismissed');
    expect(locate(next, cat.instanceId)).toBeDefined();
  });
  it.each([
    ['s1_cat', true, 7],
    ['s1_lion', true, 7],
    ['s1_tiger', true, 3],
    ['s1_bee', false, 3],
  ] as const)('Lion checks adjacent %s (face up: %s)', (id, faceUp, expected) => {
    const state = emptyState();
    const lion = stage(state, 0, 0, card('s1_lion'));
    stage(state, 0, 1, card(id, 1, faceUp));
    expect(calculateFame(state)[lion.instanceId]).toBe(expected);
  });
  it('Lion ignores same-stack and diagonal ranks, but checks every card in adjacent stacks', () => {
    const state = emptyState();
    const lion = stage(state, 0, 0, card('s1_lion'), card('s1_tiger'));
    stage(state, 1, 1, card('s1_bear'));
    expect(calculateFame(state)[lion.instanceId]).toBe(7);
    stage(state, 0, 1, card('s1_bee'), card('s1_tiger', 1));
    expect(calculateFame(state)[lion.instanceId]).toBe(3);
  });
  it('Deer requires unique face-up names including stacks, ignoring hidden duplicates', () => {
    const state = emptyState();
    const deer = stage(state, 0, 0, card('s1_deer'), card('s1_bee'));
    stage(state, 0, 1, card('s1_bee', 1, false));
    expect(calculateFame(state)[deer.instanceId]).toBe(8);
    stage(state, 0, 0, card('s1_bee', 2));
    expect(calculateFame(state)[deer.instanceId]).toBe(3);
  });
  it.each([
    [5, 0, 2],
    [2, 3, 2],
    [0, 7, 1],
  ])(
    'automatically pays Pig’s discounted price with %i fame, discount %i, and %i actions',
    (fame, discount, actions) => {
      const state = emptyState();
      state.phase = 'MARKET';
      state.currentFame = fame;
      state.spendingFame = fame;
      state.hireDiscount = discount;
      state.actionsRemaining = actions;
      state.market = [card('s1_pig')];
      state.prices = [5];
      expect(isAutomatic(state)).toBe(true);
      const next = gameReducer(state, { type: 'STEP' });
      expect(next.error).toBeNull();
      expect(next.spendingFame).toBe(fame - Math.max(0, 5 - discount));
      expect(next.currentFame).toBe(fame);
      expect(next.actionsRemaining).toBe(actions - 1);
      expect(next.hireDiscount).toBe(0);
      expect(next.market).toEqual([null]);
      expect(next.playerDeck.map((c) => [c.cardId, c.faceUp])).toEqual([['s1_pig', false]]);
      expect(isAutomatic(next)).toBe(false);
    },
  );
  it.each([
    [4, 2],
    [5, 0],
  ])('does not force Pig with %i fame and %i actions', (fame, actions) => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.spendingFame = fame;
    state.actionsRemaining = actions;
    state.market = [card('s1_pig')];
    state.prices = [5];
    expect(isAutomatic(state)).toBe(false);
    const next = gameReducer(state, { type: 'END_MARKET' });
    expect(next.error).toBeNull();
    expect(next.phase).toBe('POST_MARKET_DISMISS');
    expect(next.market[0]?.cardId).toBe('s1_pig');
  });
  it('cannot skip affordable Pig with another hire, a dismissal, or ending Market', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.spendingFame = 5;
    state.actionsRemaining = 2;
    state.market = [card('s1_pig'), card('s1_dog')];
    state.prices = [5, 3];
    const bee = stage(state, 0, 0, card('s1_bee'));
    for (const action of [
      { type: 'HIRE', id: 's1_dog_0' },
      { type: 'DISMISS', id: bee.instanceId },
      { type: 'END_MARKET' },
    ] as const) {
      const next = gameReducer(state, action);
      expect(next.error).toContain('Pig must be hired');
      expect(next.actionsRemaining).toBe(2);
      expect(next.spendingFame).toBe(5);
      expect(next.market[0]?.cardId).toBe('s1_pig');
    }
    const hired = gameReducer(state, { type: 'HIRE', id: 's1_pig_0' });
    expect(hired.error).toBeNull();
    expect(hired.playerDeck[0].cardId).toBe('s1_pig');
  });
  it('finishes triggered choices before forcing Pig', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.spendingFame = 5;
    state.actionsRemaining = 2;
    state.market = [card('s1_pig')];
    state.prices = [5];
    stage(state, 0, 0, card('s1_caterpillar'));
    state.triggers = [{ cardId: 's1_butterfly', instanceId: 'butterfly', event: 'ON_HIRE' }];
    const choosing = gameReducer(state, { type: 'STEP' });
    expect(choosing.choice?.kind).toBe('dismiss');
    expect(choosing.market[0]?.cardId).toBe('s1_pig');
    expect(isAutomatic(choosing)).toBe(false);
    const resolved = gameReducer(choosing, { type: 'CHOOSE', ids: [] });
    const hired = gameReducer(resolved, { type: 'STEP' });
    expect(hired.error).toBeNull();
    expect(hired.playerDeck[0].cardId).toBe('s1_pig');
  });
  it('allows paid Market dismissal of Pig but not an adjacent Alligator dismissal', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.actionsRemaining = 2;
    state.spendingFame = 5;
    const pig = stage(state, 0, 0, card('s1_pig'));
    const alligator = stage(state, 0, 1, card('s1_alligator'));
    state.playerDeck = [card('s1_bee', 0, false), card('s1_snail', 0, false)];
    expect([alligator, pig].filter(dismissible)).toEqual([alligator]);
    resolvePostMarket(state, alligator);
    expect(state.dismissedPile).toHaveLength(0);
    expect(state.choice).toBeNull();
    const next = gameReducer(state, { type: 'DISMISS', id: pig.instanceId });
    expect(next.error).toBeNull();
    expect(next.spendingFame).toBe(0);
    expect(next.actionsRemaining).toBe(1);
    expect(next.dismissedPile.map((c) => c.cardId)).toEqual(['s1_pig']);
  });
  it('allows Pig’s paid Dismiss action even when discounts reduce its fame cost to zero', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.actionsRemaining = 1;
    const pig = stage(state, 0, 0, card('s1_pig'), ...Array.from({ length: 3 }, (_, i) => card('s2_rat', i)));
    stage(state, 0, 1, card('s2_ladybug'));
    expect(dismissCost(state, pig)).toBe(0);
    const next = gameReducer(state, { type: 'DISMISS', id: pig.instanceId });
    expect(next.error).toBeNull();
    expect(next.actionsRemaining).toBe(0);
    expect(next.dismissedPile[0].cardId).toBe('s1_pig');
  });
  it.each(['s1_snake', 's2_mongoose'])('%s skips a hidden Pig without revealing or losing it', (id) => {
    const state = emptyState();
    state.phase = 'FLIP';
    const source = stage(state, 0, 0, card(id));
    state.playerDeck = [card('s1_pig', 0, false)];
    state.toonDeck = [card('s1_dog')];
    resolvePlacement(state, source);
    const skipped = gameReducer(state, { type: 'STEP' });
    expect(skipped.playerDeck[0].cardId).toBe('s1_pig');
    expect(skipped.playerDeck[0].faceUp).toBe(false);
    const drawn = gameReducer(skipped, { type: 'STEP' });
    expect(drawn.error).toBeNull();
    expect(drawn.dismissedPile).toHaveLength(0);
    const all = [...drawn.playerDeck, ...gridCards(drawn), ...drawn.toonDeck];
    expect(all).toHaveLength(3);
    expect(new Set(all.map((c) => c.instanceId)).size).toBe(3);
  });
});

describe('completed Season 2 rules', () => {
  it('Mole moves onto the stack above and frees its lower-row slot', () => {
    const state = emptyState();
    const bee = stage(state, 0, 1, card('s1_bee'), card('s1_snail'));
    const mole = stage(state, 1, 1, card('s2_mole', 2));
    resolvePlacement(state, mole);
    expect(locate(state, mole.instanceId)?.stack.map((c) => c.cardId)).toEqual([
      's1_bee',
      's1_snail',
      's2_mole',
    ]);
    expect(locate(state, bee.instanceId)?.col).toBe(1);
    expect(cellAt(state, 1, 1).stack).toHaveLength(0);
  });
  it('Mole stays put outside the lower row or when the slot above is empty', () => {
    const state = emptyState();
    const upper = stage(state, 0, 0, card('s2_mole'));
    const lower = stage(state, 1, 1, card('s2_mole', 1));
    resolvePlacement(state, upper);
    resolvePlacement(state, lower);
    expect(locate(state, upper.instanceId)?.row).toBe(0);
    expect(locate(state, lower.instanceId)?.row).toBe(1);
  });
  it('Hen counts face-up ranks six or higher, including itself and stacked cards', () => {
    const state = emptyState();
    const hen = stage(state, 0, 0, card('s2_hen'), card('s2_hen', 1), card('s2_swordfish', 0, false));
    stage(state, 0, 1, card('s1_cow'), card('s2_mole'), card('s1_bee'));
    expect(calculateFame(state)[hen.instanceId]).toBe(3);
  });
  it.each([
    ['s1_bee', true, false],
    ['s2_goldfish', true, true],
    ['s2_swordfish', true, true],
    ['s1_bee', false, false],
  ] as const)(
    'Starfish flips previous %s before separately stacking (initial face up: %s)',
    (id, before, after) => {
      const state = emptyState();
      state.phase = 'FLIP';
      const previous = stage(state, 0, 0, card(id, 0, before));
      const starfish = stage(state, 0, 1, card('s2_starfish', 1));
      resolvePlacement(state, starfish);
      const flipped = gameReducer(state, { type: 'STEP' });
      expect(flipped.error).toBeNull();
      expect(locate(flipped, previous.instanceId)?.stack[0].faceUp).toBe(after);
      expect(locate(flipped, starfish.instanceId)?.col).toBe(1);
      const stacked = gameReducer(flipped, { type: 'STEP' });
      expect(stacked.error).toBeNull();
      expect(cellAt(stacked, 0, 0).stack.map((c) => c.cardId)).toEqual([id, 's2_starfish']);
      expect(locate(stacked, starfish.instanceId)?.stack[1].faceUp).toBe(true);
      expect(gridCards(stacked)).toHaveLength(2);
    },
  );
  it('Starfish placed first has no stacking target', () => {
    const state = emptyState();
    const starfish = stage(state, 0, 0, card('s2_starfish'));
    resolvePlacement(state, starfish);
    expect(state.automatic).toHaveLength(0);
    expect(locate(state, starfish.instanceId)?.col).toBe(0);
  });
  it.each([
    ['s2_starfish', true, 5],
    ['s2_goldfish', true, 5],
    ['s2_shark', true, 3],
    ['s2_swordfish', true, 5],
    ['s2_goldfish', false, 3],
  ] as const)('Clownfish checks the adjacent %s’s face-up Fish tag', (id, faceUp, expected) => {
    const state = emptyState();
    const clownfish = stage(state, 0, 0, card('s2_clownfish'), card('s2_goldfish'));
    stage(state, 1, 1, card('s2_starfish'));
    stage(state, 0, 1, card(id, 1, faceUp));
    expect(calculateFame(state)[clownfish.instanceId]).toBe(expected);
  });
  it('Goldfish and Shark include Swordfish in their Fish counts', () => {
    const state = emptyState();
    const goldfish = stage(state, 0, 0, card('s2_goldfish'));
    const shark = stage(state, 0, 1, card('s2_shark'));
    stage(state, 0, 2, card('s2_starfish'), card('s2_clownfish'), card('s2_swordfish'));
    const scores = calculateFame(state);
    expect(scores[goldfish.instanceId]).toBe(5);
    expect(scores[shark.instanceId]).toBe(7);
  });
  it.each(['s2_hen', 's1_rooster'])(
    'Fox recognizes %s in its own grid or the market, but not face down',
    (id) => {
      const state = emptyState();
      const fox = stage(state, 0, 0, card('s2_fox'));
      const target = card(id, 0, false);
      state.market = [target];
      expect(calculateFame(state)[fox.instanceId]).toBe(3);
      target.faceUp = true;
      expect(calculateFame(state)[fox.instanceId]).toBe(6);
      state.market = [];
      stage(state, 1, 2, card(id));
      expect(calculateFame(state)[fox.instanceId]).toBe(6);
    },
  );
  it('Swordfish flips the previous card before revealing and suppressing the next card’s placement', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    const previous = stage(state, 0, 0, card('s1_bee'));
    const swordfish = stage(state, 0, 1, card('s2_swordfish', 1));
    state.order = 2;
    state.playerDeck = [card('s2_sloth', 2, false)];
    resolvePlacement(state, swordfish);
    const flipped = gameReducer(state, { type: 'STEP' });
    expect(locate(flipped, previous.instanceId)?.stack[0].faceUp).toBe(false);
    const revealed = gameReducer(flipped, { type: 'STEP' });
    expect(cellAt(revealed, 0, 2).stack[0].faceUp).toBe(true);
    const suppressed = gameReducer(revealed, { type: 'STEP' });
    expect(cellAt(suppressed, 0, 2).stack[0].faceUp).toBe(false);
    const resolved = gameReducer(suppressed, { type: 'STEP' });
    expect(resolved.error).toBeNull();
    expect(locate(resolved, 's2_sloth_2')?.col).toBe(2);
  });
  it('Swordfish respects both previous and next flip immunity, including when placed first', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    const previous = stage(state, 0, 0, card('s1_eagle'));
    const swordfish = stage(state, 0, 1, card('s2_swordfish', 1));
    state.order = 2;
    state.playerDeck = [card('s2_goldfish', 2, false)];
    resolvePlacement(state, swordfish);
    let next = gameReducer(state, { type: 'STEP' });
    expect(locate(next, previous.instanceId)?.stack[0].faceUp).toBe(true);
    next = gameReducer(next, { type: 'STEP' });
    next = gameReducer(next, { type: 'STEP' });
    expect(cellAt(next, 0, 2).stack[0].faceUp).toBe(true);
    const first = emptyState();
    const alone = stage(first, 0, 0, card('s2_swordfish'));
    resolvePlacement(first, alone);
    expect(first.automatic).toHaveLength(0);
    expect(first.pending[0].type).toBe('flip');
  });
  it('Rhinoceros counts odd ranks throughout neighboring stacks, not hidden or diagonal cards', () => {
    const state = emptyState();
    const rhino = stage(state, 0, 1, card('s2_rhinoceros'), card('s1_rooster'));
    stage(state, 0, 0, card('s2_mole'), card('s2_mongoose'));
    stage(state, 0, 2, card('s2_hen'), card('s2_starfish', 0, false));
    stage(state, 1, 0, card('s1_dog'));
    expect(calculateFame(state)[rhino.instanceId]).toBe(7);
  });
  it('Sloth reveals before its secondary placement ability stacks it on the previous card', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    stage(state, 0, 0, card('s1_bee'));
    state.order = 1;
    state.playerDeck = [card('s2_sloth', 1, false)];
    const revealed = gameReducer(state, { type: 'STEP' });
    expect(cellAt(revealed, 0, 1).stack[0].cardId).toBe('s2_sloth');
    const stacked = gameReducer(revealed, { type: 'STEP' });
    expect(stacked.error).toBeNull();
    expect(cellAt(stacked, 0, 0).stack.map((c) => c.cardId)).toEqual(['s1_bee', 's2_sloth']);
    expect(cellAt(stacked, 0, 1).stack).toHaveLength(0);
  });
  it.each([7, 8])('Sloth checks a grid of %i cards, including hidden stack contents', (count) => {
    const state = emptyState();
    const sloth = stage(
      state,
      0,
      0,
      card('s2_sloth'),
      ...Array.from({ length: count - 1 }, (_, i) => card('s1_bee', i, false)),
    );
    expect(calculateFame(state)[sloth.instanceId]).toBe(count >= 8 ? 8 : 3);
  });
});

describe('fame and dismissal costs', () => {
  it('counts cards below and above within a stack without treating them as adjacent', () => {
    const state = emptyState();
    const grasshopper = stage(
      state,
      0,
      0,
      card('s2_grasshopper'),
      card('s1_bee', 0, false),
      card('s2_spider'),
    );
    const spider = cellAt(state, 0, 0).stack[2];
    const scores = calculateFame(state);
    expect(scores[grasshopper.instanceId]).toBe(3);
    expect(scores[spider.instanceId]).toBe(3);
  });
  it('scores all face-up stack cards but only orthogonal adjacent names', () => {
    const state = emptyState();
    const fly = stage(state, 0, 1, card('s1_dragonfly'), card('s1_snail'));
    stage(state, 0, 0, card('s1_bee'), card('s1_bee', 1));
    stage(state, 1, 1, card('s1_snail', 1), card('s1_dog', 0, false));
    stage(state, 1, 0, card('s1_tiger'));
    expect(calculateFame(state)[fly.instanceId]).toBe(2);
    expect(Object.values(calculateFame(state)).reduce((a, b) => a + b, 0)).toBe(11);
  });
  it('extra rows are adjacent but are not the upper row', () => {
    const state = emptyState();
    const goat = stage(state, -1, 0, card('s1_goat'));
    const fly = stage(state, 0, 0, card('s1_dragonfly'));
    expect(calculateFame(state)[goat.instanceId]).toBe(1);
    expect(calculateFame(state)[fly.instanceId]).toBe(1);
  });
  it('Spider and Grasshopper count face-down cards in their column direction', () => {
    const state = emptyState();
    const spider = stage(state, 0, 0, card('s2_spider'));
    const grasshopper = stage(state, 1, 0, card('s2_grasshopper'), card('s1_bee', 1, false));
    stage(state, -1, 0, card('s1_bee', 2, false));
    expect(calculateFame(state)[spider.instanceId]).toBe(3);
    expect(calculateFame(state)[grasshopper.instanceId]).toBe(4);
  });
  it('market-dependent bonuses and fish bonuses exclude face-down identities', () => {
    const state = emptyState();
    const dog = stage(state, 0, 0, card('s1_dog'));
    const camel = stage(state, 0, 1, card('s1_camel'));
    const fish = stage(state, 1, 0, card('s2_goldfish'), card('s2_goldfish', 1, false));
    const shark = stage(state, 1, 1, card('s2_shark'));
    state.market = [card('s1_dog', 1), card('s1_camel', 1)];
    const scores = calculateFame(state);
    expect(scores[dog.instanceId]).toBe(5);
    expect(scores[camel.instanceId]).toBe(4);
    expect(scores[fish.instanceId]).toBe(2);
    expect(scores[shark.instanceId]).toBe(4);
  });
  it('counts dismissed pairs, deck size, and face-down presence independently', () => {
    const state = emptyState();
    const opossum = stage(state, 0, 0, card('s2_opossum'));
    const bull = stage(state, 0, 1, card('s1_bull'), card('s1_bee', 0, false));
    const capybara = stage(state, 0, 2, card('s2_capybara'));
    const hippo = stage(state, 1, 0, card('s2_hippopotamus'));
    state.dismissedPile = [card('s1_bee', 1), card('s1_bee', 2), card('s1_bee', 3)];
    state.playerDeck = [card('s1_snail'), card('s1_snail', 1), card('s1_snail', 2)];
    const scores = calculateFame(state);
    expect(scores[opossum.instanceId]).toBe(4);
    expect(scores[bull.instanceId]).toBe(10);
    expect(scores[capybara.instanceId]).toBe(6);
    expect(scores[hippo.instanceId]).toBe(8);
  });
  it('resolves Cow copy chains without recursive loops', () => {
    const state = emptyState();
    const cow = stage(state, 0, 0, card('s1_cow'));
    stage(state, 0, 1, card('s1_cow', 1));
    stage(state, 0, 2, card('s1_eagle'));
    expect(calculateFame(state)[cow.instanceId]).toBe(4);
  });
  it('combines Caterpillar, Ladybug, and Rat discounts with a floor of zero', () => {
    const state = emptyState();
    const bee = stage(state, 0, 0, card('s1_bee'), ...Array.from({ length: 4 }, (_, i) => card('s2_rat', i)));
    stage(state, 0, 1, card('s2_ladybug'));
    expect(dismissCost(state, bee)).toBe(0);
    cellAt(state, 0, 0).stack = [bee];
    expect(dismissCost(state, bee)).toBe(3);
    const caterpillar = stage(state, 1, 2, card('s1_caterpillar'));
    expect(dismissCost(state, caterpillar)).toBe(3);
  });
});

describe('market, triggers, and cleanup', () => {
  it.each([0, 3, 4, 5])('Firefly grants one Hire discount only when %i scored fame is below four', (fame) => {
    const state = emptyState();
    state.phase = 'CHECK_FAME';
    state.currentFame = fame;
    state.scoreCursor = 1;
    stage(state, 0, 0, card('s2_firefly'));
    const next = gameReducer(state, { type: 'STEP' });
    expect(next.phase).toBe('MARKET');
    expect(next.hireDiscount).toBe(fame < 4 ? 1 : 0);
    expect(next.currentFame).toBe(fame);
  });
  it('does not grant Firefly discounts while face down or after Skunk raises the scored total to four', () => {
    const state = emptyState();
    state.phase = 'CHECK_FAME';
    state.currentFame = 3;
    stage(state, 0, 0, card('s2_firefly', 0, false));
    expect(gameReducer(state, { type: 'STEP' }).hireDiscount).toBe(0);
    const withSkunk = emptyState();
    withSkunk.phase = 'CHECK_FAME';
    withSkunk.currentFame = 3;
    stage(withSkunk, 0, 0, card('s2_firefly'));
    stage(withSkunk, 0, 1, card('s1_skunk', 1));
    withSkunk.scoreCursor = 2;
    const next = advance(withSkunk, (s) => s.phase === 'MARKET');
    expect(next.currentFame).toBe(4);
    expect(next.hireDiscount).toBe(0);
  });
  it('uses Firefly discounts on exactly one paid Hire and combines them with existing discounts', () => {
    const state = emptyState();
    state.phase = 'CHECK_FAME';
    state.currentFame = 3;
    state.scoreCursor = 1;
    state.hireDiscount = 2;
    stage(state, 0, 0, card('s2_firefly'));
    state.market = [card('s1_dog', 1), card('s1_goat', 2)];
    state.prices = [3, 3];
    let next = gameReducer(state, { type: 'STEP' });
    expect(next.hireDiscount).toBe(3);
    next = gameReducer(next, { type: 'HIRE', id: 's1_dog_1' });
    expect(next.spendingFame).toBe(3);
    expect(next.hireDiscount).toBe(0);
    next = gameReducer(next, { type: 'HIRE', id: 's1_goat_2' });
    expect(next.spendingFame).toBe(0);
    expect(next.actionsRemaining).toBe(0);
  });
  it.each([0, 1, 3, 4, 8])('Skunk floors %i scored fame at four without reducing higher totals', (fame) => {
    const state = emptyState();
    state.phase = 'CHECK_FAME';
    state.currentFame = fame;
    state.scoreCursor = 1;
    stage(state, 0, 0, card('s1_skunk'));
    state.fameByCard = { s1_skunk_0: 0 };
    const next = advance(state, (s) => s.phase === 'MARKET');
    expect(next.currentFame).toBe(Math.max(fame, 4));
    expect(next.spendingFame).toBe(Math.max(fame, 4));
    expect(next.fameByCard.s1_skunk_0).toBe(0);
  });
  it('animates the Skunk floor after counting cards and before opening the market', () => {
    const state = emptyState();
    state.phase = 'CHECK_FAME';
    state.currentFame = 2;
    state.scoreCursor = 1;
    stage(state, 0, 0, card('s1_skunk'));
    state.fameByCard = { s1_skunk_0: 0 };
    const raised = gameReducer(state, { type: 'STEP' });
    expect(raised.currentFame).toBe(4);
    expect(raised.phase).toBe('CHECK_FAME');
    expect(gameReducer(raised, { type: 'STEP' }).phase).toBe('MARKET');
  });
  it('does not activate Skunk while face down or in the dismissed pile', () => {
    for (const dismissed of [false, true]) {
      const state = emptyState();
      state.phase = 'CHECK_FAME';
      state.currentFame = 2;
      if (dismissed) state.dismissedPile = [card('s1_skunk')];
      else stage(state, 0, 0, card('s1_skunk', 0, false));
      expect(gameReducer(state, { type: 'STEP' }).currentFame).toBe(2);
    }
  });
  it('applies Skunk once to the total without turning its floor into copyable card fame', () => {
    const state = emptyState();
    state.phase = 'POST_FLIP_TRIGGERS';
    const skunk = stage(state, 0, 0, card('s1_skunk'));
    const cow = stage(state, 0, 1, card('s1_cow', 1));
    stage(state, 1, 0, card('s1_skunk', 2));
    const next = advance(state, (s) => s.phase === 'MARKET');
    expect(next.currentFame).toBe(4);
    expect(next.fameByCard[skunk.instanceId]).toBe(0);
    expect(next.fameByCard[cow.instanceId]).toBe(0);
  });
  it('collects every studio card in one cleanup step, including stacks and bonus rows', () => {
    const state = emptyState();
    state.phase = 'CLEANUP';
    state.cleanupStage = 'collect';
    state.playerDeck = [{ ...card('s1_snail', 9, false), placedOrder: 0 }];
    stage(state, -1, 0, card('s1_monkey', 1));
    stage(state, 0, 1, card('s1_bee', 2), card('s1_caterpillar', 3, false));
    stage(state, 2, 2, card('s1_bee', 4));
    const next = gameReducer(state, { type: 'STEP' });
    expect(next.error).toBeNull();
    expect(gridCards(next)).toHaveLength(0);
    expect(next.playerDeck.map((card) => card.instanceId)).toEqual([
      's1_snail_9',
      's1_bee_4',
      's1_caterpillar_3',
      's1_bee_2',
      's1_monkey_1',
    ]);
    expect(next.playerDeck.every((card) => !card.faceUp && card.placedOrder === 0)).toBe(true);
    expect(next.phase).toBe('CLEANUP');
    expect(state.playerDeck).toHaveLength(1);
    expect(gridCards(state)).toHaveLength(4);
  });
  it('does not insert idle animation steps for cards without triggered effects', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.prices = [3];
    state.market = [card('s1_bee')];
    state.spendingFame = 3;
    state.actionsRemaining = 2;
    stage(state, 0, 0, card('s1_snail'));
    let next = gameReducer(state, { type: 'HIRE', id: 's1_bee_0' });
    expect(isAutomatic(next)).toBe(false);
    next = gameReducer(next, { type: 'END_MARKET' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.phase).toBe('CLEANUP');
  });
  it('carries pre-market Peacock rewards into the market without changing scored fame', () => {
    const state = emptyState();
    state.phase = 'POST_FLIP_TRIGGERS';
    stage(state, 0, 0, card('s1_bee'));
    state.triggers = [{ cardId: 's1_peacock', instanceId: 'peacock', event: 'ON_HIRE' }];
    const next = advance(state, (s) => s.phase === 'MARKET');
    expect(next.currentFame).toBe(1);
    expect(next.spendingFame).toBe(3);
    expect(next.actionsRemaining).toBe(3);
  });
  it('Horse refills its own purchased slot even when zero cards are discarded', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.prices = [3];
    state.market = [null];
    state.toonDeck = [card('s1_bee')];
    state.triggers = [{ cardId: 's1_horse', instanceId: 'horse', event: 'ON_HIRE' }];
    let next = gameReducer(state, { type: 'STEP' });
    expect(next.choice?.kind).toBe('refresh');
    next = gameReducer(next, { type: 'CHOOSE', ids: [] });
    next = advance(next, (s) => !s.resumeAfterRefill);
    expect(next.market[0]?.cardId).toBe('s1_bee');
    expect(next.toonDiscardPile).toHaveLength(0);
  });
  it('inserts new ties to the right and retains empty purchased price slots', () => {
    const state = emptyState();
    state.prices = [3, 4, 7, 10, 15];
    state.market = [card('s1_dog'), null, card('s1_camel'), null, null];
    insertMarketCard(state, card('s1_dog', 1));
    expect(state.market.map((c) => c?.instanceId)).toEqual([
      's1_dog_0',
      's1_dog_1',
      's1_camel_0',
      undefined,
      undefined,
    ]);
    state.phase = 'MARKET';
    state.actionsRemaining = 2;
    state.spendingFame = 8;
    const hired = gameReducer(state, { type: 'HIRE', id: 's1_dog_0' });
    expect(hired.market[0]).toBeNull();
    expect(hired.market[1]?.instanceId).toBe('s1_dog_1');
    expect(hired.spendingFame).toBe(5);
  });
  it('locks fame while allowing Peacock to add spending fame and an action', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.currentFame = 10;
    state.spendingFame = 10;
    state.actionsRemaining = 2;
    state.prices = [3];
    state.market = [card('s1_peacock')];
    const hired = gameReducer(state, { type: 'HIRE', id: 's1_peacock_0' });
    const resolved = gameReducer(hired, { type: 'STEP' });
    expect(resolved.currentFame).toBe(10);
    expect(resolved.spendingFame).toBe(9);
    expect(resolved.actionsRemaining).toBe(2);
  });
  it('prevents manual dismissal below the minimum cast size and of protected cards', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.actionsRemaining = 2;
    state.spendingFame = 20;
    stage(state, 0, 0, card('s1_bee'));
    expect(gameReducer(state, { type: 'DISMISS', id: 's1_bee_0' }).error).toContain('three');
    stage(state, 0, 1, card('s1_tiger'));
    expect(gameReducer(state, { type: 'DISMISS', id: 's1_tiger_0' }).error).toContain('dismissed');
  });
  it('resolves Butterfly optional dismissals without spending fame or actions', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.actionsRemaining = 2;
    state.spendingFame = 7;
    state.prices = [3];
    state.market = [card('s1_butterfly')];
    stage(state, 0, 0, card('s1_caterpillar'));
    let next = gameReducer(state, { type: 'HIRE', id: 's1_butterfly_0' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.choice?.optional).toBe(true);
    next = gameReducer(next, { type: 'CHOOSE', ids: ['s1_caterpillar_0'] });
    expect(next.dismissedPile).toHaveLength(1);
    expect(next.actionsRemaining).toBe(1);
    expect(next.spendingFame).toBe(4);
  });
  it('Crow free hires refill one card at a time and run acquired on-hire effects', () => {
    const state = emptyState();
    state.phase = 'POST_FLIP_TRIGGERS';
    state.prices = [3];
    state.market = [card('s1_peacock')];
    state.toonDeck = [card('s1_snail')];
    state.triggers = [{ cardId: 's2_crow', instanceId: 'crow', event: 'ON_DISMISS' }];
    let next = gameReducer(state, { type: 'STEP' });
    next = gameReducer(next, { type: 'CHOOSE', ids: ['s1_peacock_0'] });
    expect(next.market[0]).toBeNull();
    next = advance(next, (s) => !s.resumeAfterRefill && !s.triggers.length);
    expect(next.market[0]?.cardId).toBe('s1_snail');
    expect(next.marketBonusFame).toBe(2);
    expect(next.actionsRemaining).toBe(1);
  });
  it('Horse refreshes selected cards then detects an exhausted refill', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.prices = [3, 4];
    state.market = [card('s1_bee'), card('s1_snail')];
    state.triggers = [{ cardId: 's1_horse', instanceId: 'horse', event: 'ON_HIRE' }];
    let next = gameReducer(state, { type: 'STEP' });
    next = gameReducer(next, { type: 'CHOOSE', ids: ['s1_bee_0', 's1_snail_0'] });
    expect(next.toonDiscardPile).toHaveLength(0);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.toonDiscardPile).toHaveLength(1);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.toonDiscardPile).toHaveLength(2);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.result).toBe('defeat');
  });
  it('mandatory Alligator and Vulture effects offer only legal targets and cannot be skipped', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    stage(state, 0, 0, card('s1_alligator'));
    stage(state, 0, 1, card('s1_bee'));
    let next = gameReducer(state, { type: 'END_MARKET' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.choice?.candidates).toEqual(['s1_bee_0']);
    expect(gameReducer(next, { type: 'CHOOSE', ids: [] }).error).toContain('requires');
    const noTargets = emptyState();
    noTargets.phase = 'POST_MARKET_DISMISS';
    stage(noTargets, 0, 0, card('s2_vulture'));
    stage(noTargets, 0, 1, card('s1_tiger'));
    noTargets.postMarketIds = ['s2_vulture_0'];
    // Vulture itself is a lower rank and can be its own target.
    expect(gameReducer(noTargets, { type: 'STEP' }).choice?.candidates).toEqual(['s2_vulture_0']);
  });
  it('Donkey lower-row dismissal happens after market and does not change snapshot fame', () => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.currentFame = 6;
    stage(state, 1, 0, card('s1_donkey'));
    let next = gameReducer(state, { type: 'END_MARKET' });
    next = gameReducer(next, { type: 'STEP' });
    expect(next.dismissedPile[0].cardId).toBe('s1_donkey');
    expect(next.currentFame).toBe(6);
  });
  it('refills holes, churns both edges, refills again, and collects every stack card', () => {
    const state = emptyState();
    state.phase = 'CLEANUP';
    state.prices = [3, 4, 7];
    state.market = [card('s1_dog'), null, card('s1_camel')];
    state.toonDeck = [card('s1_snail'), card('s1_bee'), card('s1_goat')];
    stage(state, -1, 0, card('s1_monkey'));
    stage(state, 0, 0, card('s1_ostrich'), card('s1_bee', 1, false));
    const next = advance(state, (s) => s.round === 2);
    expect(next.toonDiscardPile.map((c) => c.cardId)).toEqual(['s1_snail', 's1_camel']);
    expect(next.market.map((c) => c?.cardId)).toEqual(['s1_bee', 's1_dog', 's1_goat']);
    expect(next.playerDeck).toHaveLength(3);
    expect(next.playerDeck.every((c) => !c.faceUp)).toBe(true);
    expect(next.grid).toHaveLength(0);
  });
  it.each([
    ['default', 5, [1, 9], [2, 3, 4, 5, 7]],
    ['cheap-market', 5, [1, 3], [2, 4, 5, 7, 9]],
    ['expensive-market', 5, [9, 7], [1, 2, 3, 4, 5]],
    ['default', 7, [1, 13], [2, 3, 4, 5, 7, 9, 11]],
    ['cheap-market', 7, [1, 3], [2, 4, 5, 7, 9, 11, 13]],
    ['expensive-market', 7, [13, 11], [1, 2, 3, 4, 5, 7, 9]],
  ] as const)(
    '%s refills before discarding two cards in separate steps in a %i-slot market',
    (soloRules, slots, discardedRanks, remainingRanks) => {
      const state = emptyState();
      state.config = { ...DEFAULT_CONFIG, soloRules };
      state.phase = 'CLEANUP';
      state.prices = slots === 5 ? [3, 4, 7, 10, 15] : [3, 3, 4, 7, 10, 15, 15];
      const rankedCard = (rank: number) => {
        const data = CARDS.find((card) => card.season === 1 && card.rank === rank);
        if (!data) throw new Error(`Missing Season 1 rank ${rank}.`);
        return card(data.id);
      };
      state.market = Array.from({ length: slots }, (_, index) =>
        index === 1 ? null : rankedCard(index * 2 + 1),
      );
      state.toonDeck = [rankedCard(3), rankedCard(2), rankedCard(4)];
      const ranks = (cards: CardInstance[]) => cards.map((card) => definition(card).rank);
      let next = gameReducer(state, { type: 'STEP' });
      expect(next.market.every(Boolean)).toBe(true);
      expect(next.toonDiscardPile).toHaveLength(0);
      next = gameReducer(next, { type: 'STEP' });
      next = gameReducer(next, { type: 'STEP' });
      expect(ranks(next.toonDiscardPile)).toEqual(discardedRanks.slice(0, 1));
      expect(next.market.filter((card) => card === null)).toHaveLength(1);
      expect(next.toonDeck).toHaveLength(2);
      next = gameReducer(next, { type: 'STEP' });
      expect(ranks(next.toonDiscardPile)).toEqual(discardedRanks);
      expect(next.market.filter((card) => card === null)).toHaveLength(2);
      expect(next.toonDeck).toHaveLength(2);
      next = advance(next, (state) => state.cleanupStage === 'collect');
      expect(ranks(next.market.filter((card) => card !== null))).toEqual(remainingRanks);
      expect(next.toonDeck).toHaveLength(0);
    },
  );
  it.each(['refill', 'refillAfterChurn'] as const)('loses on incomplete %s', (cleanupStage) => {
    const state = emptyState();
    state.phase = 'CLEANUP';
    state.cleanupStage = cleanupStage;
    state.prices = [3, 4];
    state.market = [card('s1_bee'), null];
    expect(gameReducer(state, { type: 'STEP' }).result).toBe('defeat');
  });
  it('wins immediately after the fame check, before any market action', () => {
    const state = emptyState();
    state.phase = 'POST_FLIP_TRIGGERS';
    for (let i = 0; i < 6; i++) stage(state, Math.floor(i / 3), i % 3, card('s1_elephant', i));
    const next = advance(state, (s) => s.phase === 'GAME_OVER');
    expect(next.currentFame).toBe(30);
    expect(next.result).toBe('victory');
  });
  it('surfaces unsupported custom mechanics rather than silently ignoring them', () => {
    const data = CARDS.find((c) => c.id === 's1_bee');
    if (!data) throw new Error('Missing fixture.');
    const original = data.ability;
    try {
      data.ability = { trigger: 'ON_PLACE', type: 'UNREGISTERED', params: {} };
      const state = emptyState();
      state.phase = 'FLIP';
      state.playerDeck = [card('s1_bee')];
      const revealed = gameReducer(state, { type: 'STEP' });
      expect(gameReducer(revealed, { type: 'STEP' }).error).toContain('Unsupported');
      expect(state.playerDeck).toHaveLength(1);
    } finally {
      data.ability = original;
    }
  });
});

describe('complete games and catalog coverage', () => {
  it('provides handlers for every non-excluded supplied ability', () => {
    for (const data of CARDS.filter((c) => !c.soloExcluded && c.ability)) {
      const ability = data.ability;
      if (!ability) continue;
      const registry =
        ability.trigger === 'ON_PLACE'
          ? placeHandlers
          : ability.trigger === 'CHECK_FAME'
            ? fameHandlers
            : ability.trigger === 'POST_MARKET'
              ? postMarketHandlers
              : ability.trigger === 'LOW_FAME'
                ? lowFameHandlers
                : ability.trigger === 'POST_GRID'
                  ? postGridHandlers
                  : eventHandlers;
      if (ability.trigger !== 'PASSIVE' && !ability.type.startsWith('COPY_'))
        expect(registry[ability.type], data.name).toBeTypeOf('function');
      if (ability.onHire) expect(eventHandlers[ability.onHire.type], data.name).toBeTypeOf('function');
      if (ability.onDismiss) expect(eventHandlers[ability.onDismiss.type], data.name).toBeTypeOf('function');
      if (ability.onPlace) expect(placeHandlers[ability.onPlace.type], data.name).toBeTypeOf('function');
      if (ability.onPostGrid)
        expect(postGridHandlers[ability.onPostGrid.type], data.name).toBeTypeOf('function');
    }
  });
  it('plays seeded Season 2 and combined games without card duplication or stalled effects', () => {
    for (let seed = 1; seed <= 80; seed++) {
      let state = startGame({
        ...combined,
        seasons: seed % 2 ? [2] : [1, 2],
        seed,
        starterPack: (seed % 5) + 1,
      });
      const total =
        state.playerDeck.length + state.toonDeck.length + state.market.length + state.toonDiscardPile.length;
      for (let step = 0; step < 1500 && state.phase !== 'GAME_OVER'; step++) {
        if (state.choice) {
          state = gameReducer(state, { type: 'CHOOSE', ids: state.choice.candidates.slice(0, 1) });
        } else if (isAutomatic(state)) state = gameReducer(state, { type: 'STEP' });
        else {
          const index = state.market.findIndex((c, index) => c && state.prices[index] <= state.spendingFame);
          const available = state.market[index];
          state =
            available && state.actionsRemaining > 0
              ? gameReducer(state, { type: 'HIRE', id: available.instanceId })
              : gameReducer(state, { type: 'END_MARKET' });
        }
        expect(state.error, `seed ${seed}`).toBeNull();
        const all = [
          ...state.playerDeck,
          ...gridCards(state),
          ...state.toonDeck,
          ...state.market.filter((c): c is CardInstance => c !== null),
          ...state.toonDiscardPile,
          ...state.dismissedPile,
        ];
        expect(all).toHaveLength(total);
        expect(new Set(all.map((c) => c.instanceId)).size).toBe(total);
      }
      expect(state.phase, `seed ${seed}`).toBe('GAME_OVER');
    }
  });
});
