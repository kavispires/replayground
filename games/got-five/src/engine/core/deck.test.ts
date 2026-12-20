import { describe, expect, it } from 'vitest';
import { Color } from '../types';
import {
  countTiles,
  createDeck,
  getColorForTileNumber,
  getMedianTile,
  shuffleTiles,
  validateDeck,
} from './deck';

describe('createDeck', () => {
  it('builds a valid 60-tile deck', () => {
    const deck = createDeck();
    expect(validateDeck(deck)).toEqual({ isValid: true, errors: [] });
    expect(countTiles(deck, Color.RED)).toBe(12);
    expect(countTiles(deck, undefined, 2)).toBe(20);
  });

  it('assigns color and dot count from the tile number', () => {
    const deck = createDeck();
    const byNumber = (n: number) => deck.find((tile) => tile.number === n);
    expect(byNumber(1)).toMatchObject({ color: Color.GREEN, dotCount: 1 });
    expect(byNumber(7)).toMatchObject({ color: Color.PURPLE, dotCount: 2 });
    expect(byNumber(15)).toMatchObject({ color: Color.YELLOW, dotCount: 3 });
    expect(byNumber(16)).toMatchObject({ color: Color.GREEN, dotCount: 1 });
  });
});

describe('validateDeck', () => {
  it('reports duplicates and missing numbers', () => {
    const deck = createDeck();
    const broken = [...deck.slice(1), deck[1]];
    const { isValid, errors } = validateDeck(broken);
    expect(isValid).toBe(false);
    expect(errors).toContain(`Duplicate tile number: ${deck[1].number}`);
    expect(errors).toContain(`Missing tile number: ${deck[0].number}`);
  });
});

describe('getColorForTileNumber', () => {
  it('cycles through the five colors', () => {
    expect([1, 2, 3, 4, 5, 60].map(getColorForTileNumber)).toEqual([
      Color.GREEN,
      Color.PURPLE,
      Color.BLUE,
      Color.RED,
      Color.YELLOW,
      Color.YELLOW,
    ]);
  });
});

describe('shuffleTiles', () => {
  it('returns a permutation without mutating the input', () => {
    const deck = createDeck();
    const snapshot = [...deck];
    const shuffled = shuffleTiles(deck);
    expect(deck).toEqual(snapshot);
    expect(shuffled).not.toBe(deck);
    expect([...shuffled].sort((a, b) => a.number - b.number)).toEqual(
      [...deck].sort((a, b) => a.number - b.number),
    );
  });
});

describe('getMedianTile', () => {
  it('returns the middle tile by number regardless of order', () => {
    const tiles = createDeck().filter((tile) => [50, 3, 20, 41, 9].includes(tile.number));
    expect(getMedianTile(tiles)?.number).toBe(20);
    expect(getMedianTile([])).toBeUndefined();
  });
});
