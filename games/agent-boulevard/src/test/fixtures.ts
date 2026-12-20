import { expandDeck } from '../game/engine';
import { seedNumber } from '../game/random';
import type { CardDefinition, GameState, PlayerId } from '../game/types';

export function testCatalog(): CardDefinition[] {
  return Array.from({ length: 9 }, (_, index) => ({
    id: `test-${index}`,
    name: `Test Agent ${index}`,
    quantity: 8,
    imageId: '',
    color: '#60A5FA',
    values: [1, 2, -1],
  }));
}

export function handState(
  catalog = testCatalog(),
  hands: Record<PlayerId, string[]> = {
    HUMAN: ['test-0', 'test-1', 'test-2', 'test-3'],
    BOT: ['test-4', 'test-5', 'test-6', 'test-7'],
  },
): GameState {
  const deck = expandDeck(catalog);
  const take = (ids: string[]) =>
    ids.map((id) => {
      const index = deck.findIndex((card) => card.cardId === id);
      if (index < 0) throw new Error(`Test fixture cannot deal ${id}.`);
      return deck.splice(index, 1)[0];
    });
  return {
    seed: 'fixture',
    rng: seedNumber('fixture'),
    turn: 1,
    deck,
    discard: [],
    players: {
      HUMAN: { position: 0, hand: take(hands.HUMAN), recruited: [] },
      BOT: { position: 7, hand: take(hands.BOT), recruited: [] },
    },
    activePlayer: 'HUMAN',
    phase: { kind: 'offer' },
    outcome: null,
    history: [],
  };
}
