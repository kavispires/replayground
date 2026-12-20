/**
 * Core deduction logic for Got Five! game.
 * This engine is used by all players (human and AI) to eliminate impossible tiles.
 */

import { getColorForTileNumber } from '../core/deck';
import type { DeductionMatrix, Tile } from '../types';

/**
 * Initializes a fresh deduction matrix for a player.
 * Each of 5 slots can contain any of 60 tile numbers.
 *
 * @returns A new DeductionMatrix
 */
export function initDeductionMatrix(): DeductionMatrix {
  const matrix = new Map<number, Set<number>>();

  // Initialize each slot with all possible tile numbers
  for (let slot = 0; slot < 5; slot++) {
    matrix.set(slot, new Set<number>(Array.from({ length: 60 }, (_, i) => i + 1)));
  }

  return matrix;
}

/** Restricts each ordered slot to the color already known for that rack slot. */
export function constrainMatrixToRackColors(matrix: DeductionMatrix, rack: Tile[]): void {
  for (let slot = 0; slot < rack.length; slot += 1) {
    const possibilities = matrix.get(slot);
    if (!possibilities) continue;

    for (const number of possibilities) {
      if (getColorForTileNumber(number) !== rack[slot].color) {
        possibilities.delete(number);
      }
    }
  }
}

/**
 * Eliminates a specific tile number from a specific slot.
 * Used when we learn that a tile cannot be in that slot.
 *
 * @param matrix The deduction matrix to modify
 * @param slot Slot number (0-4)
 * @param tileNumber Tile number (1-60)
 */
export function eliminateTile(matrix: DeductionMatrix, slot: number, tileNumber: number): void {
  const possibilities = matrix.get(slot);
  if (possibilities) {
    possibilities.delete(tileNumber);
  }
}

/**
 * Eliminates a set of tile numbers from a specific slot.
 *
 * @param matrix The deduction matrix to modify
 * @param slot Slot number (0-4)
 * @param tileNumbers Set of tile numbers to eliminate
 */
export function eliminateTiles(matrix: DeductionMatrix, slot: number, tileNumbers: Set<number>): void {
  const possibilities = matrix.get(slot);
  if (possibilities) {
    for (const num of tileNumbers) possibilities.delete(num);
  }
}

/**
 * Eliminates a tile from all slots.
 * Used when a tile is visible on the board (center pool or other racks).
 *
 * @param matrix The deduction matrix to modify
 * @param tileNumber Tile number to eliminate from all slots
 */
export function eliminateTileFromAll(matrix: DeductionMatrix, tileNumber: number): void {
  for (let slot = 0; slot < 5; slot++) {
    eliminateTile(matrix, slot, tileNumber);
  }
}

/**
 * Processes a SORT answer.
 * When asked "Where does tile X sort into my rack?", the respondent says position P (0-5).
 * Position 0 = before all, Position 5 = after all.
 * This tells us:
 * - Tiles with numbers > X cannot be in slots < P
 * - Tiles with numbers < X cannot be in slots > P-1
 *
 * @param matrix The deduction matrix to modify
 * @param sortedTileNumber The tile being asked about
 * @param sortPosition Where it would slot (0-5)
 */
export function handleSortAnswer(
  matrix: DeductionMatrix,
  sortedTileNumber: number,
  sortPosition: number,
): void {
  // sortPosition indicates where the tile would go
  // 0 = before position 0 (the tile is smaller than position 0)
  // 1 = between position 0 and 1 (tile is smaller than position 1)
  // ...
  // 5 = after position 4 (tile is larger than position 4)

  // Tiles larger than or equal to sortedTileNumber cannot be in slots before sortPosition
  for (let slot = 0; slot < sortPosition; slot++) {
    const possibilities = matrix.get(slot);
    if (possibilities) {
      // Remove all numbers >= sortedTileNumber from this slot
      const toRemove = Array.from(possibilities).filter((num) => num >= sortedTileNumber);
      for (const num of toRemove) possibilities.delete(num);
    }
  }

  // Tiles smaller than or equal to sortedTileNumber cannot be in slots after sortPosition-1
  for (let slot = sortPosition; slot < 5; slot++) {
    const possibilities = matrix.get(slot);
    if (possibilities) {
      // Remove all numbers <= sortedTileNumber from this slot
      const toRemove = Array.from(possibilities).filter((num) => num <= sortedTileNumber);
      for (const num of toRemove) possibilities.delete(num);
    }
  }
}

/**
 * Processes a COMPARE answer.
 * When asked "Does your tile in slot X have the same dot count as tile Y?",
 * the respondent answers yes or no.
 *
 * @param matrix The deduction matrix to modify
 * @param slot Which slot was compared against
 * @param targetTileDotCount Dot count of the tile being compared
 * @param isSameDotCount Whether the answer was "yes" (same) or "no" (different)
 */
export function handleCompareAnswer(
  matrix: DeductionMatrix,
  slot: number,
  targetTileDotCount: 1 | 2 | 3,
  isSameDotCount: boolean,
): void {
  const possibilities = matrix.get(slot);
  if (!possibilities) return;

  if (isSameDotCount) {
    // Answer is YES: slot must have same dot count as target
    const toRemove = Array.from(possibilities).filter((num) => {
      const dotCount = getDotCountForTileNumber(num);
      return dotCount !== targetTileDotCount;
    });
    for (const num of toRemove) possibilities.delete(num);
  } else {
    // Answer is NO: slot must have different dot count from target
    const toRemove = Array.from(possibilities).filter((num) => {
      const dotCount = getDotCountForTileNumber(num);
      return dotCount === targetTileDotCount;
    });
    for (const num of toRemove) possibilities.delete(num);
  }
}

/**
 * Determines dot count for a given tile number.
 * Uses the board column pattern: groups of five numbers repeat 1, 2, 3 dots.
 *
 * @param tileNumber Tile number (1-60)
 * @returns Dot count (1, 2, or 3)
 */
export function getDotCountForTileNumber(tileNumber: number): 1 | 2 | 3 {
  return ((Math.floor((tileNumber - 1) / 5) % 3) + 1) as 1 | 2 | 3;
}

/**
 * Gets the certainty percentage for a specific slot.
 *
 * Once a slot is constrained to a rack color, the valid pool is only the 12
 * numbers of that color. If the remaining possibilities all map to one color,
 * we calculate certainty against that 12-number pool rather than against all 60.
 *
 * @param matrix The deduction matrix
 * @param slot Slot number (0-4)
 * @returns Certainty as a number from 0 to 1
 */
export function getSlotCertainty(matrix: DeductionMatrix, slot: number): number {
  const possibilities = matrix.get(slot);
  if (!possibilities || possibilities.size === 0) return 0; // Should not happen

  const colors = new Set(Array.from(possibilities, (num) => getColorForTileNumber(num)));
  const totalPossible = colors.size === 1 ? 12 : 60;

  if (possibilities.size === 1) {
    return 1;
  }

  return 1 - possibilities.size / totalPossible;
}

/**
 * Gets certainty for all slots.
 *
 * @param matrix The deduction matrix
 * @returns Array of certainties (0-1) for each slot
 */
export function getSlotCertainties(matrix: DeductionMatrix): number[] {
  const certainties: number[] = [];
  for (let slot = 0; slot < 5; slot++) {
    certainties.push(getSlotCertainty(matrix, slot));
  }
  return certainties;
}

/**
 * Gets the average certainty across all slots.
 *
 * @param matrix The deduction matrix
 * @returns Certainty as a number from 0 to 1
 */
export function getOverallCertainty(matrix: DeductionMatrix): number {
  const certainties = getSlotCertainties(matrix);
  return certainties.reduce((a, b) => a + b, 0) / certainties.length;
}

/**
 * Gets the count of remaining possibilities for a specific slot.
 *
 * @param matrix The deduction matrix
 * @param slot Slot number (0-4)
 * @returns Count of possible tile numbers
 */
export function getRemainingPossibilities(matrix: DeductionMatrix, slot: number): number {
  return matrix.get(slot)?.size ?? 0;
}

/**
 * Gets all remaining possibilities for a specific slot.
 *
 * @param matrix The deduction matrix
 * @param slot Slot number (0-4)
 * @returns Set of possible tile numbers
 */
export function getPossibilitiesForSlot(matrix: DeductionMatrix, slot: number): Set<number> {
  return new Set(matrix.get(slot));
}

/**
 * Checks if the deduction matrix is fully solved.
 * Returns true if each slot has exactly 1 possibility.
 *
 * @param matrix The deduction matrix
 * @returns true if solved
 */
export function checkIfSolved(matrix: DeductionMatrix): boolean {
  for (let slot = 0; slot < 5; slot++) {
    const possibilities = matrix.get(slot);
    if (possibilities?.size !== 1) {
      return false;
    }
  }
  return true;
}

/**
 * Gets the solved tiles from a matrix (if solved).
 * Returns the single possibility for each slot.
 *
 * @param matrix The deduction matrix
 * @returns Array of 5 tile numbers, or null if not fully solved
 */
export function getSolvedTiles(matrix: DeductionMatrix): number[] | null {
  const tiles: number[] = [];
  for (let slot = 0; slot < 5; slot++) {
    const possibilities = matrix.get(slot);
    if (possibilities?.size !== 1) {
      return null; // Not solved
    }
    tiles.push(Array.from(possibilities)[0]);
  }
  return tiles;
}

/**
 * Creates a deep copy of a deduction matrix.
 * Useful for simulations or AI planning.
 *
 * @param matrix The matrix to copy
 * @returns A new independent matrix
 */
export function copyMatrix(matrix: DeductionMatrix): DeductionMatrix {
  const copy = new Map<number, Set<number>>();
  for (let slot = 0; slot < 5; slot++) {
    const possibilities = matrix.get(slot);
    if (possibilities) {
      copy.set(slot, new Set(possibilities));
    }
  }
  return copy;
}

/**
 * Applies passive deduction: removes all visible tiles from the matrix.
 * Called when initializing a player's matrix, or when new tiles are revealed.
 *
 * @param matrix The deduction matrix to modify
 * @param visibleTiles Array of tiles visible on the board
 */
export function applyPassiveDeduction(matrix: DeductionMatrix, visibleTiles: Tile[]): void {
  visibleTiles.forEach((tile) => {
    eliminateTileFromAll(matrix, tile.number);
  });
}

/**
 * Debugging helper: prints the current state of a matrix to console.
 *
 * @param matrix The matrix to print
 * @param label Optional label for the output
 */
export function printMatrix(matrix: DeductionMatrix, label: string = 'Deduction Matrix'): void {
  console.log(`\n=== ${label} ===`);
  for (let slot = 0; slot < 5; slot++) {
    const possibilities = matrix.get(slot);
    const count = possibilities?.size ?? 0;
    const tiles = possibilities ? Array.from(possibilities).sort((a, b) => a - b) : [];
    console.log(`Slot ${slot}: ${count} possibilities [${tiles.join(', ')}]`);
  }
}

/**
 * Gets stats about a matrix for debugging.
 *
 * @param matrix The matrix to analyze
 * @returns Statistics object
 */
export function getMatrixStats(matrix: DeductionMatrix): {
  totalPossibilities: number;
  certainties: number[];
  isSolved: boolean;
  mostCertainSlot: number;
  leastCertainSlot: number;
} {
  const certainties = getSlotCertainties(matrix);
  const totalPossibilities = Array.from({ length: 5 }, (_, slot) =>
    getRemainingPossibilities(matrix, slot),
  ).reduce((a, b) => a + b, 0);

  const mostCertainSlot = certainties.indexOf(Math.max(...certainties));
  const leastCertainSlot = certainties.indexOf(Math.min(...certainties));

  return {
    totalPossibilities,
    certainties,
    isSolved: checkIfSolved(matrix),
    mostCertainSlot,
    leastCertainSlot,
  };
}
