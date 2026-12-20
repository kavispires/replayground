import { describe, expect, it } from 'vitest';
import { CARDS } from '../data/seasons';
import { resolveEvent, resolvePlacement, resolvePostMarket } from './abilityRegistry';
import { DEFAULT_CONFIG, emptyState, startGame } from './deckBuilder';
import { calculateFame } from './fameCalculator';
import { gameReducer, isAutomatic } from './gameReducer';
import { cellAt, flipCard, gridCards, locate, moveCard } from './helpers';
import { availableMoney } from './roundMechanics';
import { fly, skyCards, wake } from './skyAndRecall';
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

describe('Season 3 Sky and recall', () => {
  it.each(CARDS.filter((card) => card.tags.includes('FLY')))('$name cannot be flipped', (definition) => {
    const s = emptyState();
    const target = stage(s, -1, 0, card(definition.id));
    expect(flipCard(s, target)).toBe(false);
    expect(target.faceUp).toBe(true);
  });
  it('Bat flips itself before stacking on the previous card, and scores four when woken', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const previous = stage(s, 0, 0, card('s1_bee'));
    const bat = stage(s, 0, 1, card('s3_bat'));
    bat.placedOrder = 2;
    s.order = 2;
    resolvePlacement(s, bat);
    expect(bat.faceUp).toBe(true);
    const flipped = gameReducer(s, { type: 'STEP' });
    expect(locate(flipped, bat.instanceId)).toMatchObject({ row: 0, col: 1 });
    expect(cellAt(flipped, 0, 1).stack[0].faceUp).toBe(false);
    const stacked = gameReducer(flipped, { type: 'STEP' });
    expect(stacked.error).toBeNull();
    expect(cellAt(stacked, 0, 0).stack.map((card) => card.instanceId)).toEqual([
      previous.instanceId,
      bat.instanceId,
    ]);
    expect(cellAt(stacked, 0, 0).stack[0].faceUp).toBe(true);
    expect(calculateFame(stacked)[bat.instanceId]).toBeUndefined();
    const woken = structuredClone(stacked);
    expect(wake(woken, cellAt(woken, 0, 0).stack[1], 'wake-source')).toBe(true);
    expect(calculateFame(woken)[bat.instanceId]).toBe(4);
    expect(cellAt(woken, 0, 0).stack).toHaveLength(2);
  });
  it('Bat placed first still flips itself without attempting to stack', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const bat = stage(s, 0, 0, card('s3_bat'));
    resolvePlacement(s, bat);
    const next = gameReducer(s, { type: 'STEP' });
    expect(next.error).toBeNull();
    expect(cellAt(next, 0, 0).stack[0].faceUp).toBe(false);
    expect(next.automatic).toHaveLength(0);
    expect(gridCards(next)).toHaveLength(1);
  });
  it.each([
    { occupied: [], column: 0 },
    { occupied: [0], column: 1 },
    { occupied: [1], column: 0 },
  ])('FLY chooses leftmost free column $column with occupied columns $occupied', ({ occupied, column }) => {
    const s = emptyState();
    for (const col of occupied) stage(s, -1, col, card('s3_hummingbird', `occupied-${col}`, false));
    const arriving = stage(s, 0, 2, card('s3_hummingbird'));
    resolvePlacement(s, arriving);
    expect(locate(s, arriving.instanceId)).toMatchObject({ row: -1, col: column });
  });
  it('FLIP never wakes a face-down card; only WAKE restores it', () => {
    const s = emptyState();
    const target = stage(s, 0, 0, card('s1_bee', 'hidden', false));
    expect(flipCard(s, target)).toBe(false);
    expect(target.faceUp).toBe(false);
    expect(wake(s, target, 'source')).toBe(true);
    expect(target.faceUp).toBe(true);
  });
  it('fills a free normal Sky column, counts occupied stacks, and suppresses overflow reveal powers', () => {
    const s = emptyState();
    stage(s, -1, 0, card('s3_hummingbird'));
    const arriving = stage(s, 0, 0, card('s3_woodpecker'));
    resolvePlacement(s, arriving);
    expect(locate(s, arriving.instanceId)?.col).toBe(1);
    stage(s, -1, 2, card('s1_monkey'));
    const overflow = stage(s, 0, 2, card('s3_swallow'));
    resolvePlacement(s, overflow);
    expect(s.dismissedPile.map((card) => card.instanceId)).toEqual([overflow.instanceId]);
    expect(s.dismissedThisRound).toHaveLength(1);
    expect(s.pending.filter((effect) => effect.type === 'flip')).toHaveLength(0);
    expect(s.pending.at(-1)).toMatchObject({ type: 'slot', row: 0, col: 2 });
  });
  it('Sparrow can stack when all Sky slots are occupied, while exceptional arrivals overflow safely', () => {
    const s = emptyState();
    stage(s, -1, 0, card('s3_sparrow'));
    stage(s, -1, 1, card('s1_monkey'));
    stage(s, -1, 2, card('s2_goldfish'));
    const sparrow = stage(s, 0, 0, card('s3_sparrow', 'second'));
    expect(fly(s, sparrow)).toBe(true);
    expect(cellAt(s, -1, 0).stack).toHaveLength(2);
    const exceptional = stage(s, 0, 1, card('s3_hummingbird', 'exception'));
    expect(fly(s, exceptional, true)).toBe(true);
    expect(skyCards(s)).toHaveLength(5);
  });
  it('normal WAKE restores base and passives without reactivating a reveal', () => {
    const s = emptyState();
    const weasel = stage(s, 0, 1, card('s3_weasel'));
    weasel.placedOrder = 2;
    const snake = stage(s, 0, 0, card('s1_snake', 'snake', false));
    resolvePlacement(s, weasel);
    expect(snake.faceUp).toBe(true);
    expect(s.automatic).toHaveLength(0);
    expect(calculateFame(s)[weasel.instanceId]).toBe(5);
    expect(wake(s, snake, weasel.instanceId)).toBe(false);
    expect(s.wokeByCard[weasel.instanceId]).toBe(1);
  });
  it('Jackal dismisses the top card and draws a replacement without recalling a dismissed card', () => {
    const s = emptyState();
    s.phase = 'FLIP';
    const jackal = stage(s, 0, 0, card('s3_jackal'));
    const frog = card('s3_frog');
    s.dismissedPile = [frog];
    s.playerDeck = [card('s3_hamster'), card('s1_snail')];
    s.toonDeck = [card('s3_beaver')];
    resolvePlacement(s, jackal);
    expect(s.choice).toBeNull();
    let next = gameReducer(s, { type: 'STEP' });
    expect(next.dismissedPile.map((card) => card.cardId)).toEqual(['s3_frog', 's3_hamster']);
    expect(next.triggers).toHaveLength(1);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.playerDeck.map((card) => card.cardId)).toEqual(['s3_beaver', 's1_snail']);
    expect(next.triggers.map((trigger) => trigger.event)).toEqual(['ON_DISMISS']);
  });
  it('filters Wolverine rank and Hyena ties; stacking a recalled Snake never re-runs its power', () => {
    const s = emptyState();
    const wolverine = stage(s, 0, 0, card('s3_wolverine'));
    const hyena = stage(s, 0, 1, card('s3_hyena'));
    s.dismissedPile = [card('s1_bee'), card('s1_snake'), card('s2_mongoose')];
    resolvePlacement(s, wolverine);
    expect(s.choice?.candidates).toEqual(['s1_bee']);
    resolvePlacement(s, hyena);
    expect(s.choice?.candidates).toEqual(['s1_snake', 's2_mongoose']);
    const next = gameReducer(s, { type: 'CHOOSE', ids: ['s1_snake'] });
    expect(cellAt(next, 0, 1).stack.map((card) => card.cardId)).toEqual(['s3_hyena', 's1_snake']);
    expect(next.automatic).toHaveLength(0);
    expect(next.triggers).toHaveLength(0);
  });
  it('Lynx recalls into the next space and dismisses that exact instance after Market', () => {
    const s = emptyState();
    const lynx = stage(s, 0, 0, card('s3_lynx'));
    s.dismissedPile = [card('s3_hamster')];
    resolvePlacement(s, lynx);
    let next = gameReducer(s, { type: 'CHOOSE', ids: ['s3_hamster'] });
    expect(locate(next, 's3_hamster')?.col).toBe(1);
    next = { ...next, phase: 'POST_MARKET_DISMISS' };
    next = gameReducer(next, { type: 'STEP' });
    expect(next.dismissedPile.map((card) => card.cardId)).toEqual(['s3_hamster']);
    expect(next.triggers).toHaveLength(1);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.spendingFame).toBe(2);
  });
  it('Beaver refreshes the Market without offering the removed recall ability', () => {
    const s = emptyState();
    s.phase = 'MARKET';
    s.market = [card('s1_bee')];
    s.prices = [3];
    s.toonDeck = [card('s1_snail')];
    s.dismissedPile = [card('s3_hamster')];
    resolveEvent(s, card('s3_beaver'), 'ON_HIRE');
    let next = gameReducer(s, { type: 'CHOOSE', ids: ['s1_bee'] });
    expect(next.choice).toBeNull();
    for (let step = 0; step < 4 && next.resumeAfterRefill; step++) next = gameReducer(next, { type: 'STEP' });
    expect(next.choice).toBeNull();
    expect(next.market[0]?.cardId).toBe('s1_snail');
    expect(next.dismissedPile.map((card) => card.cardId)).toEqual(['s3_hamster']);
    expect(next.error).toBeNull();
  });
  it('Sky scoring, rank ranges and same-round dismissals include the intended zones', () => {
    const s = emptyState();
    stage(s, -1, 0, card('s3_hummingbird'), card('s3_sparrow'));
    const meerkat = stage(s, 0, 0, card('s3_meerkat'));
    const giraffe = stage(s, 0, 1, card('s3_giraffe'));
    const moose = stage(s, 0, 2, card('s3_moose'));
    const quail = stage(s, 1, 0, card('s3_quail'));
    s.dismissedThisRound = ['one', 'two'];
    const scores = calculateFame(s);
    expect(scores[meerkat.instanceId]).toBe(5);
    expect(scores[giraffe.instanceId]).toBe(6);
    expect(scores[moose.instanceId]).toBe(7);
    expect(scores[quail.instanceId]).toBe(2);
  });
  it('Ferret checks its row, while Cheetah dismisses an adjacent card rather than a Sky capstone', () => {
    const s = emptyState();
    const ferret = stage(s, 0, 0, card('s3_ferret'));
    stage(s, -1, 0, card('s3_sparrow'), card('s3_sparrow', 'second'));
    resolvePostMarket(s, ferret);
    expect(s.dismissedPile).toHaveLength(0);
    moveCard(s, ferret, cellAt(s, 1, 0));
    resolvePostMarket(s, ferret);
    expect(s.dismissedPile).toHaveLength(1);
    const cheetah = stage(s, 0, 1, card('s3_cheetah'));
    stage(s, -1, 1, card('s3_moose'));
    stage(s, 0, 2, card('s1_bee'));
    resolvePostMarket(s, cheetah);
    expect(s.choice?.candidates).toEqual(['s1_bee']);
  });
  it('Walrus uses its new base Fame and Orangutan requires seven face-up cards without recalling', () => {
    const s = emptyState();
    const walrus = stage(s, 0, 0, card('s3_walrus'));
    const orangutan = stage(s, 0, 1, card('s3_orangutan'));
    for (let index = 0; index < 4; index++) stage(s, 1, 0, card('s1_bee', `bee-${index}`));
    const sleeping = stage(s, 1, 0, card('s1_bee', 'sleeping', false));
    resolvePlacement(s, orangutan);
    expect(s.choice).toBeNull();
    expect(calculateFame(s)[walrus.instanceId]).toBe(8);
    expect(calculateFame(s)[orangutan.instanceId]).toBe(4);
    sleeping.faceUp = true;
    expect(calculateFame(s)[orangutan.instanceId]).toBe(8);
  });
  it.each([3, 4, 5])('plays all starting packs with standalone Season %i and mixed seasons', (season) => {
    for (let seed = 1; seed <= 30; seed++) {
      let s = startGame({
        ...DEFAULT_CONFIG,
        seed,
        starterPack: (seed % 5) + 1,
        seasons: seed % 2 ? [season] : Array.from({ length: season }, (_, index) => index + 1),
        selectedCardIds: CARDS.filter((card) => card.season).map((card) => card.id),
      });
      const all = (s: GameState) => [
        ...s.playerDeck,
        ...gridCards(s),
        ...s.market.filter((card) => card !== null),
        ...s.toonDeck,
        ...s.dismissedPile,
        ...s.toonDiscardPile,
      ];
      const total = all(s).length;
      for (let step = 0; step < 2000 && s.phase !== 'GAME_OVER'; step++) {
        if (s.choice)
          s = gameReducer(s, {
            type: 'CHOOSE',
            ids: s.choice.optional ? [] : s.choice.candidates.slice(0, 1),
          });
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
