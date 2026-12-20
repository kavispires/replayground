import { describe, expect, it } from 'vitest';
import { CARDS } from '../data/seasons';
import { DEFAULT_CONFIG, emptyState, startGame } from '../engine/deckBuilder';
import { gameReducer, isAutomatic } from '../engine/gameReducer';
import { cellAt, gridCards } from '../engine/helpers';
import type { CardInstance, Choice } from '../engine/types';
import { Bot, forecast, marketPlans } from './bots';
import { choose } from './choices';
import { ev, matches } from './evaluation';
import { apply, copy, lastTurn, legalActions, observation, royaltyChoice, settle } from './world';

function card(cardId: string, index = 0): CardInstance {
  return { cardId, instanceId: `${cardId}-${index}`, faceUp: true, placedOrder: index + 1 };
}
function market() {
  const state = emptyState();
  state.phase = 'MARKET';
  state.prices = [3, 4];
  state.market = [card('s1_bee', 10), card('s1_snail', 11)];
  state.spendingFame = 6;
  state.actionsRemaining = 2;
  for (let i = 0; i < 6; i++) cellAt(state, Math.floor(i / 3), i % 3).stack.push(card('s1_bee', i));
  return state;
}

describe('authoritative simulation and information boundaries', () => {
  it('matches reducer execution without Immer overhead or changed gameplay', () => {
    let immutable = startGame(DEFAULT_CONFIG);
    const mutable = structuredClone(immutable);
    for (let step = 0; mutable.phase !== 'GAME_OVER'; step++) {
      expect(step).toBeLessThan(1500);
      const action = mutable.choice
        ? { type: 'CHOOSE' as const, ids: choose(mutable) }
        : isAutomatic(mutable)
          ? { type: 'STEP' as const }
          : (legalActions(mutable)[0] ?? { type: 'END_MARKET' as const });
      immutable = gameReducer(immutable, action);
      apply(mutable, action);
      expect(immutable.error).toBeNull();
      expect(mutable).toEqual(immutable);
    }
  });
  it('does not expose hidden deck orders, setup discards, historical shuffle signatures, or the real RNG', () => {
    const a = startGame(DEFAULT_CONFIG);
    const b = structuredClone(a);
    b.toonDeck.reverse();
    b.playerDeck.reverse();
    b.toonDiscardPile.reverse();
    b.rng = 999;
    b.config.seed = 999;
    b.seenFlipStates = ['hidden historical deck order'];
    expect(observation(a, 123)).toEqual(observation(b, 123));
    const before = structuredClone(a);
    observation(a, 234);
    expect(a).toEqual(before);
  });
  it('isolates forecast sampling from the actual game and gives reproducible estimates', () => {
    const state = startGame(DEFAULT_CONFIG);
    settle(state, choose);
    expect(state.phase).toBe('MARKET');
    const before = structuredClone(state);
    expect(forecast(state, [], 2, 123)).toEqual(forecast(state, [], 2, 123));
    forecast(state, [], 3, 123);
    expect(state).toEqual(before);
    const reversed = structuredClone(state);
    reversed.toonDeck.reverse();
    reversed.rng++;
    expect(new Bot('rollout', { seed: 42, rollouts: 2 }, 0).decide(state)).toEqual(
      new Bot('rollout', { seed: 42, rollouts: 2 }, 0).decide(reversed),
    );
  });
});

describe('legal Market plans and the approved Royalty policy', () => {
  it('enumerates ordered one- and two-action plans, respects discounts, and does not spend locked coins', () => {
    const state = market();
    state.spendingFame = 8;
    const plans = marketPlans(state);
    expect(
      plans.some((plan) => plan.actions[0]?.type === 'HIRE' && plan.actions[1]?.type === 'DISMISS'),
    ).toBe(true);
    expect(
      plans.some((plan) => plan.actions[0]?.type === 'DISMISS' && plan.actions[1]?.type === 'HIRE'),
    ).toBe(true);
    state.spendingFame = 0;
    state.earnedRoyalties = 100;
    expect(legalActions(state)).toEqual([]);
    state.hireDiscount = 3;
    expect(legalActions(state)).toEqual([{ type: 'HIRE', id: state.market[0]?.instanceId }]);
  });
  it('protects facedown/immune cards and counts individual stacked cards toward minimum cast size', () => {
    const state = market();
    state.grid = [];
    cellAt(state, 0, 0).stack.push(card('s1_cat'), card('s1_bee'), card('s1_snail'));
    expect(legalActions(state).filter((action) => action.type === 'DISMISS')).toHaveLength(0);
    cellAt(state, 0, 1).stack.push(card('s1_bee', 1));
    expect(legalActions(state).filter((action) => action.type === 'DISMISS')).toHaveLength(3);
    cellAt(state, 0, 1).stack[0].faceUp = false;
    expect(legalActions(state).filter((action) => action.type === 'DISMISS')).toHaveLength(2);
  });
  it('allows the cushion only before guaranteed exhaustion, with existing vacancies and Unicorn exception', () => {
    const state = market();
    state.phase = 'CHECK_FAME';
    state.royalties = 6;
    state.choice = {
      kind: 'option',
      optionAction: 'finalScore',
      title: 'Final',
      optional: false,
      candidates: ['0', '3', '6'],
    };
    state.toonDeck = [card('s1_dog')];
    expect(lastTurn(state)).toBe(true);
    expect(royaltyChoice(state)).toEqual(['3']);
    state.toonDeck.push(card('s1_dog', 1));
    expect(lastTurn(state)).toBe(false);
    expect(royaltyChoice(state)).toEqual(['0']);
    state.market[0] = null;
    expect(lastTurn(state)).toBe(true);
    state.choice.candidates = ['0', '6'];
    expect(royaltyChoice(state)).toEqual(['0']);
    const unicorn = card('cameo_unicorn');
    const actualUnicorn = CARDS.find((card) => card.name === 'Unicorn');
    if (!actualUnicorn) throw new Error('Missing Unicorn.');
    unicorn.cardId = actualUnicorn.id;
    cellAt(state, 0, 0).stack.push(unicorn);
    state.cameoUsedIds.push(unicorn.instanceId);
    expect(royaltyChoice(state)).toEqual(['6']);
  });
});

describe('complete deterministic choice policies', () => {
  it('classifies the revised cards by their current mechanics rather than their old animal powers', () => {
    for (const [name, archetype, expected] of [
      ['Grizzly Bear', 'hibernate', true],
      ['Panda', 'hibernate', true],
      ['Hedgehog', 'hibernate', false],
      ['Armadillo', 'hibernate', false],
      ['Dodo', 'spotlight', true],
      ['Wolf', 'spotlight', false],
      ['Penguin', 'royalties', true],
      ['Emu', 'royalties', false],
      ['Dolphin', 'royalties', false],
      ['Okapi', 'royalties', false],
    ] as const) {
      const data = CARDS.find((card) => card.name === name);
      if (!data) throw new Error(`Missing ${name}.`);
      expect(matches(data, archetype), `${name}/${archetype}`).toBe(expected);
    }
  });
  it('has a finite generic-board static evaluation for the entire actual catalog', () => {
    for (const data of CARDS) expect(Number.isFinite(ev(data)), data.id).toBe(true);
  });
  const kinds: Choice['kind'][] = [
    'dismiss',
    'hireDismissed',
    'hireMarket',
    'refresh',
    'return',
    'swap',
    'flipSwap',
    'hibernate',
    'recall',
    'wake',
    'stack',
    'marketCoin',
    'flipSelected',
    'cameoDismiss',
    'cameoReturn',
    'griffinWake',
    'rearrange',
    'destination',
  ];
  it.each(kinds)('resolves %s using legal targets without mutating its input', (kind) => {
    const state = market();
    const target = gridCards(state)[1];
    const source = gridCards(state)[0];
    state.choice = {
      kind,
      title: kind,
      candidates: [target.instanceId],
      sourceId: source.instanceId,
      optional: true,
      maxTargets: 1,
    };
    if (kind === 'recall' || kind === 'hireDismissed') {
      const recalled = card('s1_dog');
      state.dismissedPile = [recalled];
      state.choice.candidates = [recalled.instanceId];
      state.choice.destination = 'stack';
    }
    if (kind === 'hireMarket' || kind === 'refresh' || kind === 'marketCoin')
      state.choice.candidates = state.market.filter((card) => card !== null).map((card) => card.instanceId);
    if (kind === 'marketCoin') state.royalties = 1;
    if (kind === 'destination') {
      state.choice.candidates = ['1:1'];
      state.choice.optional = false;
      state.choice.rearrangeSourceId = source.instanceId;
    }
    if (kind === 'wake' || kind === 'griffinWake') target.faceUp = false;
    const before = structuredClone(state);
    const ids = choose(state);
    expect(state).toEqual(before);
    expect(ids.every((id) => state.choice?.candidates.includes(id))).toBe(true);
    expect(ids.length).toBeLessThanOrEqual(kind === 'refresh' ? 2 : 1);
    const sample = copy(state);
    apply(sample, { type: 'CHOOSE', ids });
    expect(sample.error).toBeNull();
  });
  it.each(['rerollValue', 'dieForCard', 'spend', 'echidna', 'cameo'] as const)(
    'resolves numeric %s decisions without inventing options',
    (optionAction) => {
      const state = market();
      state.royalties = 2;
      state.spotlightDie = 3;
      state.previousSpotlightDie = 2;
      state.choice = {
        kind: 'option',
        optionAction,
        title: optionAction,
        optional: false,
        sourceId: gridCards(state)[0].instanceId,
        candidates: ['0', '1'],
      };
      if (optionAction === 'rerollValue' || optionAction === 'dieForCard')
        state.choice.candidates = ['2', '3'];
      if (optionAction === 'echidna') state.choice.candidates = ['1', '2', '3', '4', '5', '6'];
      const ids = choose(state);
      expect(ids).toHaveLength(1);
      expect(state.choice.candidates).toContain(ids[0]);
    },
  );
});
