import { describe, expect, it } from 'vitest';
import { handState, testCatalog } from '../test/fixtures';
import {
  createGame,
  distanceToTarget,
  expandDeck,
  liveCopies,
  recruit,
  trackSpace,
  transition,
} from './engine';
import type { CardDefinition, GameState, PlayerId } from './types';

function offerFirst(state: GameState, cards: CardDefinition[]) {
  const hand = state.players[state.activePlayer].hand;
  const down = hand.find((card) => card.cardId !== hand[0].cardId);
  if (!down) throw new Error('Test expected a legal offer.');
  return transition(state, cards, {
    type: 'offer',
    player: state.activePlayer,
    upUid: hand[0].uid,
    downUid: down.uid,
  });
}

describe('canonical game rules', () => {
  it('deals reproducibly and conserves every physical copy through a turn', () => {
    const catalog = testCatalog();
    const first = createGame(catalog, 'fixed');
    expect(first).toEqual(createGame(catalog, 'fixed'));
    expect(first.players.HUMAN.hand).toHaveLength(4);
    expect(distanceToTarget(first, 'HUMAN')).toBe(7);
    const offered = offerFirst(first, catalog);
    const next = transition(offered, catalog, { type: 'draft', player: 'BOT', choice: 'up' });
    expect(next.activePlayer).toBe('BOT');
    expect(next.players.HUMAN.recruited[0]).toEqual(
      offered.phase.kind === 'draft' ? offered.phase.offer.down : null,
    );
    expect(next.players.BOT.recruited[0]).toEqual(
      offered.phase.kind === 'draft' ? offered.phase.offer.up : null,
    );
    expect(next.players.HUMAN.hand).toHaveLength(4);
    expect(next.players.BOT.hand).toHaveLength(4);
    expect(new Set(liveCopies(next).map((card) => card.uid)).size).toBe(expandDeck(catalog).length);
    expect(first.history).toHaveLength(0);
  });
  it('rejects wrong phases, ownership and same-name offers', () => {
    const catalog = testCatalog();
    const state = handState(catalog, {
      HUMAN: ['test-0', 'test-0', 'test-1', 'test-2'],
      BOT: ['test-3', 'test-4', 'test-5', 'test-6'],
    });
    expect(() =>
      transition(state, catalog, { type: 'offer', player: 'BOT', upUid: 'x', downUid: 'y' }),
    ).toThrow('active player');
    expect(() =>
      transition(state, catalog, {
        type: 'offer',
        player: 'HUMAN',
        upUid: state.players.HUMAN.hand[0].uid,
        downUid: state.players.HUMAN.hand[1].uid,
      }),
    ).toThrow('differently named');
    expect(() =>
      transition(state, catalog, { type: 'offer', player: 'HUMAN', upUid: 'foreign', downUid: 'foreign2' }),
    ).toThrow('belong');
    expect(() => transition(state, catalog, { type: 'draft', player: 'BOT', choice: 'up' })).toThrow(
      'draft phase',
    );
  });
  it('uses the third tier for fourth and later copies', () => {
    const catalog = testCatalog();
    catalog[0].values = [0, 0, -2];
    const state = handState(catalog);
    for (let i = 0; i < 4; i++) {
      const index = state.deck.findIndex((copy) => copy.cardId === 'test-0');
      recruit(state, catalog, 'HUMAN', state.deck.splice(index, 1)[0]);
    }
    expect(state.players.HUMAN.position).toBe(-4);
  });
  it('uses unwrapped catch math, including backward movement that helps an opponent', () => {
    const catalog = testCatalog();
    catalog[1].values = [-7, -7, -7];
    catalog[0].values = [0, 0, 0];
    const next = transition(offerFirst(handState(catalog), catalog), catalog, {
      type: 'draft',
      player: 'BOT',
      choice: 'up',
    });
    expect(next.outcome).toEqual({ winner: 'BOT', reason: 'catch' });
    expect(trackSpace(-1)).toBe(13);
    expect(trackSpace(28)).toBe(0);
  });
  it.each<{
    activePlayer: PlayerId;
    human: number;
    bot: number;
    winner: PlayerId | null;
  }>([
    { activePlayer: 'HUMAN', human: 7, bot: 1, winner: null },
    { activePlayer: 'BOT', human: 1, bot: 7, winner: null },
    { activePlayer: 'HUMAN', human: -7, bot: -1, winner: null },
    { activePlayer: 'BOT', human: -1, bot: -7, winner: null },
    { activePlayer: 'HUMAN', human: 8, bot: 1, winner: 'HUMAN' },
    { activePlayer: 'BOT', human: 1, bot: 8, winner: 'BOT' },
    { activePlayer: 'HUMAN', human: -8, bot: -1, winner: 'BOT' },
    { activePlayer: 'BOT', human: -1, bot: -8, winner: 'HUMAN' },
  ])(
    'checks catches after both movements: $activePlayer offers, You $human, Bot $bot',
    ({ activePlayer, human, bot, winner }) => {
      const catalog = testCatalog();
      const state = handState(catalog);
      state.activePlayer = activePlayer;
      const [up, down] = state.players[activePlayer].hand;
      for (const [copy, movement] of [
        [up, activePlayer === 'HUMAN' ? bot : human],
        [down, activePlayer === 'HUMAN' ? human : bot],
      ] as const) {
        const card = catalog.find((entry) => entry.id === copy.cardId);
        if (!card) throw new Error('Missing fixture definition.');
        card.values = [movement, movement, movement];
      }
      const offered = offerFirst(state, catalog);
      const next = transition(offered, catalog, {
        type: 'draft',
        player: activePlayer === 'HUMAN' ? 'BOT' : 'HUMAN',
        choice: 'up',
      });
      expect(next.players.HUMAN.position).toBe(human);
      expect(next.players.BOT.position).toBe(7 + bot);
      expect(next.outcome).toEqual(winner ? { winner, reason: 'catch' } : null);
      expect(next.history[0].recruitments).toHaveLength(2);
      expect(liveCopies(next)).toHaveLength(expandDeck(catalog).length);
    },
  );
  it('recruits both WIN cards and uses offerer priority for conflicting special effects', () => {
    const catalog = testCatalog();
    catalog[0].values = ['WIN', 'WIN', 'WIN'];
    catalog[1].values = ['WIN', 'WIN', 'WIN'];
    const offered = offerFirst(handState(catalog), catalog);
    const next = transition(offered, catalog, { type: 'draft', player: 'BOT', choice: 'up' });
    expect(next.outcome).toEqual({ winner: 'HUMAN', reason: 'WIN' });
    expect(next.players.BOT.recruited).toHaveLength(1);
    expect(next.history[0].recruitments).toHaveLength(2);
    expect(liveCopies(next)).toHaveLength(expandDeck(catalog).length);
    expect(() => offerFirst(next, catalog)).toThrow('already ended');
  });
  it('applies both cards even when the offerer recruits LOSE', () => {
    const catalog = testCatalog();
    catalog[1].values = ['LOSE', 'LOSE', 'LOSE'];
    const next = transition(offerFirst(handState(catalog), catalog), catalog, {
      type: 'draft',
      player: 'BOT',
      choice: 'up',
    });
    expect(next.outcome).toEqual({ winner: 'BOT', reason: 'LOSE' });
    expect(next.history[0].recruitments).toHaveLength(2);
    expect(next.players.BOT.position).toBe(8);
  });
  it('gives a special effect priority over a catch after applying both cards', () => {
    const catalog = testCatalog();
    catalog[1].values = [7, 7, 7];
    catalog[0].values = ['WIN', 'WIN', 'WIN'];
    const next = transition(offerFirst(handState(catalog), catalog), catalog, {
      type: 'draft',
      player: 'BOT',
      choice: 'up',
    });
    expect(next.players.HUMAN.position).toBe(7);
    expect(next.outcome).toEqual({ winner: 'BOT', reason: 'WIN' });
    expect(next.history[0].recruitments).toHaveLength(2);
  });
  it('reshuffles only discards and draws if hands cannot refill', () => {
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = [0, 0, 0];
    });
    const state = handState(catalog);
    state.discard = state.deck.splice(0);
    const next = transition(offerFirst(state, catalog), catalog, {
      type: 'draft',
      player: 'BOT',
      choice: 'up',
    });
    expect(next.outcome).toBeNull();
    expect(next.discard).toHaveLength(0);
    const limited = handState(catalog);
    limited.deck = [];
    const exhausted = transition(offerFirst(limited, catalog), catalog, {
      type: 'draft',
      player: 'BOT',
      choice: 'up',
    });
    expect(exhausted.outcome).toEqual({ winner: null, reason: 'exhaustion' });
  });
  it('redraws four identical cards and terminates an impossible redraw', () => {
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = [0, 0, 0];
    });
    const state = handState(catalog, {
      HUMAN: ['test-0', 'test-1', 'test-2', 'test-3'],
      BOT: ['test-4', 'test-4', 'test-4', 'test-4'],
    });
    const next = transition(offerFirst(state, catalog), catalog, {
      type: 'draft',
      player: 'BOT',
      choice: 'up',
    });
    expect(new Set(next.players.BOT.hand.map((card) => card.cardId)).size).toBeGreaterThan(1);
    const blocked = handState(catalog, {
      HUMAN: ['test-0', 'test-1', 'test-2', 'test-3'],
      BOT: ['test-4', 'test-4', 'test-4', 'test-4'],
    });
    blocked.deck = blocked.deck.filter((card) => card.cardId === 'test-4');
    // Only enough refill cards for the human, then the bot has no alternative name.
    const stopped = transition(offerFirst(blocked, catalog), catalog, {
      type: 'draft',
      player: 'BOT',
      choice: 'up',
    });
    expect(stopped.outcome).toEqual({ winner: null, reason: 'no-legal-offer' });
  });
});
