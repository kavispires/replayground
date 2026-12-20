import { afterEach, describe, expect, it, vi } from 'vitest';
import { handState, testCatalog } from '../test/fixtures';
import { chooseAction, evaluateCardFor, expectedHiddenScore } from './bots';
import { transition } from './engine';
import { observe } from './observations';
import * as randomness from './random';
import { DIFFICULTIES } from './types';

afterEach(() => vi.restoreAllMocks());

function scriptedRandom(values: number[]) {
  let index = 0;
  return vi
    .spyOn(randomness, 'random')
    .mockClear()
    .mockImplementation((rng) => {
      if (index >= values.length) throw new Error('Unexpected extra random draw.');
      return { value: values[index++], rng: rng + 1 };
    });
}

describe('fair bot observations and decisions', () => {
  it.each(DIFFICULTIES)('%s offers legal cards reproducibly', (difficulty) => {
    const catalog = testCatalog();
    const state = handState(catalog);
    const observation = observe(state, catalog, 'HUMAN');
    const first = chooseAction(observation, difficulty, 123);
    expect(first).toEqual(chooseAction(observation, difficulty, 123));
    expect(() => transition(state, catalog, first.action)).not.toThrow();
  });
  it.each(DIFFICULTIES)(
    '%s ranks preventing an immediate loss correctly but permits probabilistic mistakes',
    (difficulty) => {
      const catalog = testCatalog();
      catalog[0].values = [0, 0, 'WIN'];
      const state = handState(catalog);
      for (let i = 0; i < 2; i++) {
        const index = state.deck.findIndex((card) => card.cardId === 'test-0');
        state.players.HUMAN.recruited.push(state.deck.splice(index, 1)[0]);
      }
      const offered = transition(state, catalog, {
        type: 'offer',
        player: 'HUMAN',
        upUid: state.players.HUMAN.hand[0].uid,
        downUid: state.players.HUMAN.hand[1].uid,
      });
      const chance = { Easy: 0.3, Medium: 0.65, Hard: 0.85 }[difficulty];
      for (const [roll, choice] of [
        [chance - 0.000001, 'up'],
        [chance, 'down'],
      ] as const) {
        const draws = scriptedRandom([0, 0, 0, 0, 0, roll]);
        const decision = chooseAction(observe(offered, catalog, 'BOT'), difficulty, 42);
        expect(decision.action).toEqual({ type: 'draft', player: 'BOT', choice });
        expect(draws).toHaveBeenCalledTimes(6);
        expect(decision.rng).toBe(48);
        const result = transition(offered, catalog, decision.action);
        expect(result.outcome?.winner).toBe(choice === 'down' ? 'HUMAN' : undefined);
      }
    },
  );
  it.each(DIFFICULTIES)('%s cannot distinguish private hidden states', (difficulty) => {
    const catalog = testCatalog();
    const state = handState(catalog);
    const offer = transition(state, catalog, {
      type: 'offer',
      player: 'HUMAN',
      upUid: state.players.HUMAN.hand[0].uid,
      downUid: state.players.HUMAN.hand[1].uid,
    });
    const alternate = structuredClone(offer);
    if (alternate.phase.kind !== 'draft') throw new Error('Expected draft fixture.');
    const replacement = alternate.deck.pop();
    if (!replacement) throw new Error('Expected hidden replacement.');
    alternate.deck.push(alternate.phase.offer.down);
    alternate.phase.offer.down = replacement;
    alternate.players.HUMAN.hand.reverse();
    alternate.deck.reverse();
    expect(observe(offer, catalog, 'BOT')).toEqual(observe(alternate, catalog, 'BOT'));
    expect(chooseAction(observe(offer, catalog, 'BOT'), difficulty, 42)).toEqual(
      chooseAction(observe(alternate, catalog, 'BOT'), difficulty, 42),
    );
  });
  it('weights unknown cards by remaining quantities and excludes the visible name', () => {
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = [0, 0, 0];
    });
    catalog[1].values = [2, 2, 2];
    const observation = observe(handState(catalog), catalog, 'HUMAN');
    // 8 copies of test-1, minus the one in our hand; remaining eligible pool is 61 copies.
    expect(expectedHiddenScore(observation, 'HUMAN', 'test-0')).toBeCloseTo((7 * 20) / 61 - 5);
    expect(evaluateCardFor({ ...catalog[0], values: ['LOSE', 0, 0] }, observation, 'HUMAN')).toBe(-1000);
  });
  it('Hard honors offerer priority when both simultaneous recruitments trigger WIN', () => {
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = ['WIN', 'WIN', 'WIN'];
    });
    const state = handState(catalog);
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'HUMAN',
      upUid: state.players.HUMAN.hand[0].uid,
      downUid: state.players.HUMAN.hand[1].uid,
    });
    const decision = chooseAction(observe(offered, catalog, 'BOT'), 'Hard', 42);
    const outcome = transition(offered, catalog, decision.action);
    expect(outcome.outcome?.winner).toBe('HUMAN');
  });

  it.each(DIFFICULTIES)('%s evaluates both movements before estimating a catch', (difficulty) => {
    const catalog = testCatalog();
    catalog.forEach((card, index) => {
      const movement = index === 0 ? 7 : 8;
      card.values = [movement, movement, movement];
    });
    const state = handState(catalog);
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'HUMAN',
      upUid: state.players.HUMAN.hand[0].uid,
      downUid: state.players.HUMAN.hand[1].uid,
    });
    scriptedRandom([0, 0, 0, 0, 0, 0]);
    const decision = chooseAction(observe(offered, catalog, 'BOT'), difficulty, 42);
    expect(decision.action).toEqual({ type: 'draft', player: 'BOT', choice: 'down' });
    const result = transition(offered, catalog, decision.action);
    expect(result.outcome).toBeNull();
    expect(result.players.HUMAN.position).toBe(7);
    expect(result.players.BOT.position).toBe(15);
  });

  it.each([
    ['Easy', [35, 30, 20, 10, 5]],
    ['Medium', [5, 25, 35, 25, 10]],
    ['Hard', [2, 8, 20, 30, 40]],
  ] as const)(
    '%s selects the ranked offers at the advertised probability boundaries',
    (difficulty, weights) => {
      const catalog = testCatalog();
      catalog.forEach((card, index) => {
        card.values = [index < 4 ? index : 0, 0, 0];
      });
      const state = handState(catalog);
      for (const card of catalog.slice(0, 4)) {
        const index = state.deck.findIndex((copy) => copy.cardId === card.id);
        state.players.BOT.recruited.push(state.deck.splice(index, 1)[0]);
      }
      const observation = observe(state, catalog, 'HUMAN');
      // The opponent receives zero movement; these offers give us increasing expected movement.
      const rankedPairs = [
        [1, 0],
        [0, 1],
        [0, 2],
        [1, 2],
        [0, 3],
      ];
      let lower = 0;
      for (const [rank, weight] of weights.entries()) {
        const upper = lower + weight / 100;
        for (const roll of [lower + 0.000001, upper - 0.000001]) {
          const draws = scriptedRandom([...Array<number>(10).fill(0), roll]);
          const decision = chooseAction(observation, difficulty, 42);
          const [up, down] = rankedPairs[rank];
          expect(decision.action).toEqual({
            type: 'offer',
            player: 'HUMAN',
            upUid: state.players.HUMAN.hand[up].uid,
            downUid: state.players.HUMAN.hand[down].uid,
          });
          expect(draws).toHaveBeenCalledTimes(11);
          expect(() => transition(state, catalog, decision.action)).not.toThrow();
        }
        lower = upper;
      }
    },
  );

  it('only Hard changes hidden-card estimates when quantities and public discards change', () => {
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = [0, 0, 0];
    });
    catalog[1].values = ['WIN', 'WIN', 'WIN'];
    catalog[2].values = ['LOSE', 'LOSE', 'LOSE'];
    const state = handState(catalog);
    const original = observe(state, catalog, 'HUMAN');
    const changed = structuredClone(original);
    changed.catalog[1].quantity += 8;
    changed.discard = state.deck.filter((copy) => copy.cardId === 'test-2');
    for (const difficulty of ['Easy', 'Medium'] as const) {
      expect(expectedHiddenScore(changed, 'HUMAN', 'test-0', false, difficulty)).toBe(
        expectedHiddenScore(original, 'HUMAN', 'test-0', false, difficulty),
      );
      for (const phase of ['offer', 'draft'] as const) {
        for (const seed of [1, 42, 123]) {
          const before = {
            ...original,
            phase,
            activePlayer: phase === 'draft' ? ('BOT' as const) : ('HUMAN' as const),
            faceUp: phase === 'draft' ? state.players.BOT.hand[0] : null,
          };
          expect(
            chooseAction({ ...before, catalog: changed.catalog, discard: changed.discard }, difficulty, seed),
          ).toEqual(chooseAction(before, difficulty, seed));
        }
      }
    }
    expect(expectedHiddenScore(changed, 'HUMAN', 'test-0', false, 'Hard')).toBeGreaterThan(
      expectedHiddenScore(original, 'HUMAN', 'test-0', false, 'Hard'),
    );
  });

  it.each(DIFFICULTIES)('%s handles fewer distinct offers without offering identical names', (difficulty) => {
    const catalog = testCatalog();
    const state = handState(catalog, {
      HUMAN: ['test-0', 'test-0', 'test-0', 'test-1'],
      BOT: ['test-4', 'test-5', 'test-6', 'test-7'],
    });
    const observation = observe(state, catalog, 'HUMAN');
    for (const seed of [1, 42, 123]) {
      const decision = chooseAction(observation, difficulty, seed);
      expect(() => transition(state, catalog, decision.action)).not.toThrow();
    }
  });

  it.each(DIFFICULTIES)('%s rejects an empty hidden-card pool explicitly', (difficulty) => {
    const catalog = testCatalog();
    const observation = observe(handState(catalog), catalog, 'HUMAN');
    observation.hand = [];
    observation.catalog.forEach((card, index) => {
      card.quantity = index === 0 ? 8 : 0;
    });
    observation.phase = 'draft';
    observation.activePlayer = 'BOT';
    observation.faceUp = { uid: 'test-0:0', cardId: 'test-0' };
    expect(() => chooseAction(observation, difficulty, 42)).toThrow('No eligible unseen cards');
  });
});
