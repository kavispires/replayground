import { describe, expect, it } from 'vitest';
import { BUTTON_CARDS, CARDS, definition } from '../data/seasons';
import { buttonPowers, buttonRules } from './buttonManager';
import { DEFAULT_CONFIG, emptyState, poolDetails, startGame } from './deckBuilder';
import { calculateFame } from './fameCalculator';
import { gameReducer, isAutomatic } from './gameReducer';
import { cellAt, gridCards } from './helpers';
import type { CardInstance, GameState } from './types';

function card(cardId: string, i: number, faceUp = true): CardInstance {
  return { cardId, instanceId: `${cardId}_${i}`, faceUp, placedOrder: i + 1 };
}
function allCards(state: GameState) {
  return [
    ...gridCards(state),
    ...state.playerDeck,
    ...state.toonDeck,
    ...state.market.filter((c) => c !== null),
    ...state.dismissedPile,
    ...state.toonDiscardPile,
  ];
}
function recount(state: GameState) {
  state.fameByCard = calculateFame(state);
  state.currentFame = Object.values(state.fameByCard).reduce((sum, fame) => sum + fame, 0);
  state.scoreCursor = 6;
}
function ready(id = 'button_axolotl') {
  const state = emptyState();
  state.config = { ...DEFAULT_CONFIG, buttonCardId: id };
  state.buttonFaceUp = true;
  state.phase = 'BUTTON';
  for (let i = 0; i < 6; i++) cellAt(state, Math.floor(i / 3), i % 3).stack.push(card('s1_bee', i));
  state.order = 6;
  state.prices = [3, 4, 7, 10, 15];
  state.market = Array.from({ length: 5 }, (_, i) => card('s1_dog', i + 10));
  state.toonDeck = Array.from({ length: 5 }, (_, i) => card('s1_goat', i + 20));
  recount(state);
  return state;
}
function advance(state: GameState, stop: (state: GameState) => boolean) {
  const total = allCards(state).length;
  let next = state;
  for (let i = 0; i < 150 && !stop(next); i++) {
    next = gameReducer(next, { type: 'STEP' });
    expect(next.error).toBeNull();
    expect(allCards(next)).toHaveLength(total);
    expect(new Set(allCards(next).map((c) => c.instanceId)).size).toBe(total);
  }
  expect(stop(next)).toBe(true);
  return next;
}

describe('Button card setup', () => {
  it.each([1, 5])(
    'resolves Random to exactly one eligible, repeatable Button type with Season %i',
    (season) => {
      const selected = new Set<string | null>();
      for (let seed = 1; seed <= 40; seed++) {
        const config = {
          ...DEFAULT_CONFIG,
          seasons: [season],
          selectedCardIds: CARDS.filter((card) => card.season === season && !card.isCameo).map(
            (card) => card.id,
          ),
          buttonCardId: 'random',
          seed,
        };
        const state = startGame(config);
        const id = state.config.buttonCardId;
        selected.add(id);
        expect(BUTTON_CARDS.some((card) => card.id === id)).toBe(true);
        expect(
          allCards(state)
            .filter((card) => definition(card).isButtonCard)
            .map((card) => card.cardId),
        ).toEqual([id, id]);
        expect(startGame(config)).toEqual(state);
        expect(poolDetails(config).count).toBe(55);
        expect(state.buttonFaceUp).toBe(true);
      }
      expect([...selected].sort()).toEqual(
        BUTTON_CARDS.filter((card) => !card.requiredSeason || card.requiredSeason === season)
          .map((card) => card.id)
          .sort(),
      );
    },
  );
  it('rejects Echidna without Season 5', () => {
    expect(() => startGame({ ...DEFAULT_CONFIG, buttonCardId: 'button_echidna' })).toThrow(
      'requires Season 5',
    );
  });
  it.each([1, 2, 3, 4, 5])(
    'adds exactly the chosen rank-26 type to Season %i, independent of seasons and granular selection',
    (season) => {
      for (const selected of BUTTON_CARDS) {
        if (selected.requiredSeason && selected.requiredSeason !== season) continue;
        const config = {
          ...DEFAULT_CONFIG,
          seasons: [season],
          selectedCardIds: CARDS.filter((c) => c.season === season).map((c) => c.id),
          buttonCardId: selected.id,
        };
        const state = startGame(config);
        const buttons = allCards(state).filter((c) => definition(c).isButtonCard);
        expect(buttons.map((c) => c.cardId)).toEqual([selected.id, selected.id]);
        expect(state.buttonFaceUp).toBe(true);
        expect(poolDetails(config).count).toBe(
          CARDS.filter((c) => c.season === season && !c.isCameo).reduce((n, c) => n + c.count, 0) + 2,
        );
      }
      expect(startGame(DEFAULT_CONFIG).buttonFaceUp).toBe(false);
      expect(allCards(startGame(DEFAULT_CONFIG)).some((c) => definition(c).isButtonCard)).toBe(false);
    },
  );
  it('rejects an unknown type or a seasonal card as a Button choice', () => {
    for (const id of ['missing', 's1_dog'])
      expect(() => startGame({ ...DEFAULT_CONFIG, buttonCardId: id })).toThrow('valid rank-26 Button card');
  });
});

describe('pre-Market Button activation', () => {
  it('Echidna grants locked coins, sets a local final die, and recounts without moving the cast or market', () => {
    const state = ready('button_echidna');
    state.config = { ...state.config, seasons: [5] };
    cellAt(state, 0, 0).stack = [card('button_echidna', 0)];
    state.spotlightDie = 2;
    state.spotlightRerolled = true;
    state.spotlightCardValues = { old: 1 };
    const market = state.market.map((card) => card?.instanceId);
    const cast = gridCards(state).map((card) => card.instanceId);
    expect(buttonPowers(state)).toContain('royalties');
    let next = gameReducer(state, { type: 'USE_BUTTON', power: 'royalties' });
    expect(next.buttonFaceUp).toBe(false);
    expect(next.earnedRoyalties).toBe(2);
    expect(next.royalties).toBe(0);
    expect(next.choice?.candidates).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(gameReducer(next, { type: 'CHOOSE', ids: [] }).error).toContain('requires a target');
    next = gameReducer(next, { type: 'CHOOSE', ids: ['5'] });
    expect(next.spotlightOverride).toBe(5);
    expect(next.spotlightCardValues).toEqual({});
    expect(next.spotlightRerolled).toBe(true);
    expect(next.phase).toBe('POST_FLIP_TRIGGERS');
    expect(next.market.map((card) => card?.instanceId)).toEqual(market);
    expect(gridCards(next).map((card) => card.instanceId)).toEqual(cast);
    expect(advance(next, (s) => s.phase === 'MARKET').earnedRoyalties).toBe(2);
  });
  it('does not expose Echidna’s power when it is hidden or absent', () => {
    const state = ready('button_echidna');
    expect(buttonPowers(state)).not.toContain('royalties');
    cellAt(state, 0, 0).stack = [card('button_echidna', 0, false)];
    expect(gameReducer(state, { type: 'USE_BUTTON', power: 'royalties' }).error).toContain('not available');
  });
  it('Button recasts collect held stacks without maturing coins or aging retention', () => {
    const state = ready();
    cellAt(state, 0, 0).stack = [card('p4_cicada', 0), card('s4_koala', 1, false)];
    state.hibernateUntil.s4_koala_1 = state.round + 1;
    state.royalties = 2;
    state.earnedRoyalties = 3;
    state.spotlightDie = 4;
    state.spotlightRerolled = true;
    let next = gameReducer(state, { type: 'USE_BUTTON', power: 'recast' });
    next = gameReducer(next, { type: 'STEP' });
    expect(gridCards(next)).toHaveLength(0);
    expect(next.playerDeck).toHaveLength(7);
    expect(next.royalties).toBe(2);
    expect(next.earnedRoyalties).toBe(3);
    expect(next.hibernateUntil.s4_koala_1).toBe(2);
    expect(next.round).toBe(1);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.spotlightDie).toBe(4);
    expect(next.spotlightRerolled).toBe(true);
  });
  it('waits for the player only after the initial score, and skipping keeps the Button ready', () => {
    const state = ready();
    state.phase = 'CHECK_FAME';
    const offered = gameReducer(state, { type: 'STEP' });
    expect(offered.phase).toBe('BUTTON');
    expect(isAutomatic(offered)).toBe(false);
    const market = gameReducer(offered, { type: 'SKIP_BUTTON' });
    expect(market.error).toBeNull();
    expect(market.phase).toBe('MARKET');
    expect(market.buttonFaceUp).toBe(true);
    expect(market.spendingFame).toBe(6);
    expect(market.actionsRemaining).toBe(2);
    expect(gameReducer(market, { type: 'USE_BUTTON', power: 'market' }).error).toContain('before the Market');
  });
  it('refreshes the entire market together, then refills in separate steps and recounts fame', () => {
    const state = ready();
    const original = state.market.map((c) => c?.instanceId);
    let next = gameReducer(state, { type: 'USE_BUTTON', power: 'market' });
    expect(next.buttonFaceUp).toBe(false);
    expect(next.market.map((c) => c?.instanceId)).toEqual(original);
    expect(isAutomatic(next)).toBe(true);
    expect(gameReducer(next, { type: 'USE_BUTTON', power: 'recast' }).error).toContain('before the Market');
    next = gameReducer(next, { type: 'STEP' });
    expect(next.market.every((c) => c === null)).toBe(true);
    expect(next.toonDiscardPile.map((c) => c.instanceId)).toEqual(original);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.market.filter(Boolean)).toHaveLength(1);
    expect(next.triggers).toHaveLength(0);
    const market = advance(next, (s) => s.phase === 'MARKET');
    expect(market.market.filter(Boolean)).toHaveLength(5);
    expect(market.actionsRemaining).toBe(2);
    expect(market.spendingFame).toBe(6);
    expect(market.round).toBe(1);
  });
  it('re-evaluates market-based scores and grants Firefly’s discount only on the final count', () => {
    const state = ready();
    cellAt(state, 0, 0).stack = [card('s1_dog', 0)];
    cellAt(state, 0, 1).stack = [card('s2_firefly', 0)];
    for (const cell of state.grid.slice(2)) cell.stack[0].faceUp = false;
    recount(state);
    expect(state.currentFame).toBe(6);
    const used = gameReducer(state, { type: 'USE_BUTTON', power: 'market' });
    const market = advance(used, (s) => s.phase === 'MARKET');
    expect(market.currentFame).toBe(1);
    expect(market.hireDiscount).toBe(1);
    expect(market.actionsRemaining).toBe(2);
  });
  it('returns the whole studio before shuffling and recasting in the same round, preserving earned rewards', () => {
    const state = ready();
    state.playerDeck = [card('s1_snail', 99, false)];
    state.marketBonusFame = 2;
    state.actionsRemaining = 1;
    state.hireDiscount = 2;
    const marketIds = state.market.map((c) => c?.instanceId);
    let next = gameReducer(state, { type: 'USE_BUTTON', power: 'recast' });
    next = gameReducer(next, { type: 'STEP' });
    expect(gridCards(next)).toHaveLength(0);
    expect(next.playerDeck).toHaveLength(7);
    expect(next.playerDeck.every((c) => !c.faceUp)).toBe(true);
    next = gameReducer(next, { type: 'STEP' });
    expect(next.phase).toBe('FLIP');
    expect(next.round).toBe(1);
    expect(next.currentFame).toBe(0);
    expect(next.firstPlacedSlot).toBeNull();
    const market = advance(next, (s) => s.phase === 'MARKET');
    expect(gridCards(market)).toHaveLength(6);
    expect(market.playerDeck).toHaveLength(1);
    expect(market.market.map((c) => c?.instanceId)).toEqual(marketIds);
    expect(market.spendingFame).toBe(market.currentFame + 2);
    expect(market.actionsRemaining).toBe(3);
    expect(market.hireDiscount).toBe(2);
    expect(market.buttonFaceUp).toBe(false);
  });
  it('loses explicitly if a Button refresh cannot refill the casting call', () => {
    const state = ready();
    state.toonDeck.pop();
    const used = gameReducer(state, { type: 'USE_BUTTON', power: 'market' });
    const lost = advance(used, (s) => s.phase === 'GAME_OVER');
    expect(lost.result).toBe('defeat');
    expect(lost.log.at(-1)).toContain('cannot refill');
  });
});

describe('rank-26 powers', () => {
  it.each(BUTTON_CARDS.map((c) => c.id))(
    '%s recharges the Button on Hire, without bonus fame or actions',
    (id) => {
      for (const alreadyReady of [false, true]) {
        const state = ready(id);
        state.phase = 'MARKET';
        state.buttonFaceUp = alreadyReady;
        state.market = [card(id, 80)];
        state.prices = [3];
        state.spendingFame = 3;
        state.actionsRemaining = 2;
        const hired = gameReducer(state, { type: 'HIRE', id: `${id}_80` });
        expect(hired.buttonFaceUp).toBe(alreadyReady);
        const recharged = gameReducer(hired, { type: 'STEP' });
        expect(recharged.error).toBeNull();
        expect(recharged.buttonFaceUp).toBe(true);
        expect(recharged.spendingFame).toBe(0);
        expect(recharged.actionsRemaining).toBe(1);
      }
    },
  );
  it('Platypus scores its used-Button bonus after a refresh, including a resulting victory', () => {
    const state = ready('button_platypus');
    const ids = ['button_platypus', 's2_swordfish', 's1_goat', 's2_swordfish', 's1_bee', 's1_bee'];
    for (let i = 0; i < ids.length; i++) state.grid[i].stack = [card(ids[i], i)];
    recount(state);
    expect(state.currentFame).toBe(27);
    const used = gameReducer(state, { type: 'USE_BUTTON', power: 'market' });
    const won = advance(used, (s) => s.phase === 'GAME_OVER');
    expect(won.currentFame).toBe(30);
    expect(won.fameByCard.button_platypus_0).toBe(8);
    expect(won.result).toBe('victory');
  });
  it('Tapir allows both powers only while face up, and refreshes before recasting', () => {
    const state = ready('button_tapir');
    const tapir = card('button_tapir', 0);
    state.grid[0].stack = [tapir];
    expect(buttonPowers(state)).toContain('both');
    tapir.faceUp = false;
    expect(buttonPowers(state)).not.toContain('both');
    expect(gameReducer(state, { type: 'USE_BUTTON', power: 'both' }).error).toContain('not available');
    const enabled = ready('button_tapir');
    enabled.grid[0].stack = [card('button_tapir', 0)];
    recount(enabled);
    let next = gameReducer(enabled, { type: 'USE_BUTTON', power: 'both' });
    next = advance(next, (s) => s.buttonEffect?.stage === 'collectCast');
    expect(next.market.filter(Boolean)).toHaveLength(5);
    expect(gridCards(next)).toHaveLength(6);
    next = gameReducer(next, { type: 'STEP' });
    expect(gridCards(next)).toHaveLength(0);
    const market = advance(next, (s) => s.phase === 'MARKET');
    expect(market.buttonFaceUp).toBe(false);
    expect(market.round).toBe(1);
  });
  it('Tasmania Devil automatically requires a market refresh, unless face down or the Button is already used', () => {
    const state = ready('button_tasmania_devil');
    state.grid[0].stack = [card('button_tasmania_devil', 0)];
    recount(state);
    expect(isAutomatic(state)).toBe(true);
    expect(gameReducer(state, { type: 'SKIP_BUTTON' }).error).toContain('requires');
    expect(gameReducer(state, { type: 'USE_BUTTON', power: 'recast' }).error).toContain('not available');
    const forced = gameReducer(state, { type: 'STEP' });
    expect(forced.buttonEffect?.power).toBe('market');
    expect(forced.buttonFaceUp).toBe(false);
    const market = advance(forced, (s) => s.phase === 'MARKET');
    expect(market.currentFame).toBe(15);
    const hidden = ready('button_tasmania_devil');
    hidden.grid[0].stack = [card('button_tasmania_devil', 0, false)];
    expect(buttonRules(hidden).mustRefreshMarket).toBe(false);
    expect(isAutomatic(hidden)).toBe(false);
    hidden.buttonFaceUp = false;
    hidden.phase = 'CHECK_FAME';
    expect(gameReducer(hidden, { type: 'STEP' }).phase).toBe('MARKET');
  });
});
