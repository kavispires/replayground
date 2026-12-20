/**
 * Deck factory and tile utilities for Got Five! game.
 * Handles creation, shuffling, and querying of the tile deck.
 */

import type { Tile } from '../types';
import { Color } from '../types';

/**
 * Creates a complete deck of 60 tiles for Got Five!
 * Distribution:
 * - Numbers: 1-60
 * - Color order: GREEN, PURPLE, BLUE, RED, YELLOW, repeating every 5 numbers
 * - Dot columns: 1, 2, 3, repeating every 3 columns of 5 numbers
 *
 * @returns Array of 60 shuffled tiles
 */
export function createDeck(): Tile[] {
  const tiles: Tile[] = [];

  // Create tiles with distribution:
  // Each number gets assigned a color and dot count according to the physical board.
  // This ensures:
  // - Each color appears exactly 12 times (60 / 5)
  // - Each dot count appears exactly 20 times (60 / 3, with slight variation)
  for (let number = 1; number <= 60; number++) {
    const color = getColorForTileNumber(number);
    const dotCount = getDotCountForNumber(number) as 1 | 2 | 3;

    tiles.push({
      id: `tile-${number}-${color}`,
      number,
      color,
      dotCount,
    });
  }

  // Shuffle and return
  return shuffleTiles(tiles);
}

/**
 * Determines the color for a given tile number.
 * Uses modulo to cycle through colors, ensuring even distribution.
 *
 * @param number Tile number (1-60)
 * @returns Color
 */
export function getColorForTileNumber(number: number): Color {
  const colors = [Color.GREEN, Color.PURPLE, Color.BLUE, Color.RED, Color.YELLOW];
  return colors[(number - 1) % colors.length];
}

/**
 * Determines the dot count for a given tile number.
 * Dot count is based on the number's board column. Every group of five
 * numbers is one column: columns repeat 1 dot, 2 dots, 3 dots.
 *
 * @param number Tile number (1-60)
 * @returns Dot count (1, 2, or 3)
 */
function getDotCountForNumber(number: number): 1 | 2 | 3 {
  return ((Math.floor((number - 1) / 5) % 3) + 1) as 1 | 2 | 3;
}

/**
 * Fisher-Yates shuffle: randomizes array in-place.
 * Creates a copy of the input array and shuffles it.
 *
 * @param tiles Array of tiles to shuffle
 * @returns New shuffled array
 */
export function shuffleTiles(tiles: Tile[]): Tile[] {
  const array = [...tiles];
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * Gets all tiles of a specific color from an array.
 *
 * @param tiles Array of tiles to filter
 * @param color Target color
 * @returns Tiles matching the color
 */
export function getTilesByColor(tiles: Tile[], color: Color): Tile[] {
  return tiles.filter((tile) => tile.color === color);
}

/**
 * Gets all tiles with a specific dot count from an array.
 *
 * @param tiles Array of tiles to filter
 * @param dotCount Target dot count (1, 2, or 3)
 * @returns Tiles matching the dot count
 */
export function getTilesByDotCount(tiles: Tile[], dotCount: 1 | 2 | 3): Tile[] {
  return tiles.filter((tile) => tile.dotCount === dotCount);
}

/**
 * Gets all tiles with numbers within a range.
 *
 * @param tiles Array of tiles to filter
 * @param minNumber Minimum number (inclusive)
 * @param maxNumber Maximum number (inclusive)
 * @returns Tiles within the range
 */
export function getTilesByNumberRange(tiles: Tile[], minNumber: number, maxNumber: number): Tile[] {
  return tiles.filter((tile) => tile.number >= minNumber && tile.number <= maxNumber);
}

/**
 * Finds a single tile by its number.
 *
 * @param tiles Array of tiles to search
 * @param number Tile number to find
 * @returns The tile, or undefined if not found
 */
export function getTileByNumber(tiles: Tile[], number: number): Tile | undefined {
  return tiles.find((tile) => tile.number === number);
}

/**
 * Checks if a tile exists in an array.
 *
 * @param tiles Array to search
 * @param tileToFind Tile to find
 * @returns true if found
 */
export function isTileInArray(tiles: Tile[], tileToFind: Tile): boolean {
  return tiles.some((tile) => tile.number === tileToFind.number && tile.color === tileToFind.color);
}

/**
 * Gets the median tile from an array for binary search purposes.
 * Useful for AI to pick a central tile that divides the search space.
 *
 * @param tiles Array of tiles
 * @returns The median tile by number
 */
export function getMedianTile(tiles: Tile[]): Tile | undefined {
  if (tiles.length === 0) return undefined;
  const sorted = [...tiles].sort((a, b) => a.number - b.number);
  const midIndex = Math.floor(sorted.length / 2);
  return sorted[midIndex];
}

/**
 * Counts tiles by a specific attribute.
 * Useful for statistics and AI reasoning.
 *
 * @param tiles Array of tiles
 * @param color Optional color to filter by
 * @param dotCount Optional dot count to filter by
 * @returns Count of matching tiles
 */
export function countTiles(tiles: Tile[], color?: Color, dotCount?: 1 | 2 | 3): number {
  return tiles.filter((tile) => (!color || tile.color === color) && (!dotCount || tile.dotCount === dotCount))
    .length;
}

/**
 * Validates that a deck has the correct structure.
 * Used for testing/debugging.
 *
 * @param deck Deck to validate
 * @returns Object with validation results
 */
export function validateDeck(deck: Tile[]): {
  isValid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  // Check total count
  if (deck.length !== 60) {
    errors.push(`Expected 60 tiles, got ${deck.length}`);
  }

  // Check for duplicates
  const numbersSeen = new Set<number>();
  deck.forEach((tile) => {
    if (numbersSeen.has(tile.number)) {
      errors.push(`Duplicate tile number: ${tile.number}`);
    }
    numbersSeen.add(tile.number);
  });

  // Check all numbers 1-60 present
  for (let i = 1; i <= 60; i++) {
    if (!numbersSeen.has(i)) {
      errors.push(`Missing tile number: ${i}`);
    }
  }

  // Check color distribution (12 per color)
  const colors = Object.values(Color);
  colors.forEach((color) => {
    const count = countTiles(deck, color);
    if (count !== 12) {
      errors.push(`Color ${color}: expected 12, got ${count}`);
    }
  });

  // Check dot count distribution (20 per dot count)
  [1, 2, 3].forEach((dotCount) => {
    const count = countTiles(deck, undefined, dotCount as 1 | 2 | 3);
    if (count !== 20) {
      errors.push(`Dot count ${dotCount}: expected 20, got ${count}`);
    }
  });

  return {
    isValid: errors.length === 0,
    errors,
  };
}
