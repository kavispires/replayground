import { describe, expect, it } from 'vitest';
import { createDeck } from '../core/deck';
import type { DeductionMatrix, Tile } from '../types';
import {
  checkIfSolved,
  constrainMatrixToRackColors,
  copyMatrix,
  eliminateTileFromAll,
  getDotCountForTileNumber,
  getSlotCertainty,
  getSolvedTiles,
  handleCompareAnswer,
  handleSortAnswer,
  initDeductionMatrix,
} from './deduction';

const slot = (matrix: DeductionMatrix, index: number) => [...(matrix.get(index) ?? [])];

const tilesByNumber = (numbers: number[]): Tile[] => {
  const deck = createDeck();
  return numbers.map((n) => deck.find((tile) => tile.number === n) as Tile);
};

describe('handleSortAnswer', () => {
  it('splits possibilities around the sorted tile', () => {
    const matrix = initDeductionMatrix();
    handleSortAnswer(matrix, 30, 2);
    for (const index of [0, 1]) expect(Math.max(...slot(matrix, index))).toBe(29);
    for (const index of [2, 3, 4]) expect(Math.min(...slot(matrix, index))).toBe(31);
  });
});

describe('handleCompareAnswer', () => {
  it('keeps only matching dot counts on "same"', () => {
    const matrix = initDeductionMatrix();
    handleCompareAnswer(matrix, 1, 2, true);
    expect(slot(matrix, 1).every((n) => getDotCountForTileNumber(n) === 2)).toBe(true);
    expect(slot(matrix, 1)).toHaveLength(20);
    expect(slot(matrix, 0)).toHaveLength(60);
  });

  it('removes matching dot counts on "different"', () => {
    const matrix = initDeductionMatrix();
    handleCompareAnswer(matrix, 3, 1, false);
    expect(slot(matrix, 3).some((n) => getDotCountForTileNumber(n) === 1)).toBe(false);
    expect(slot(matrix, 3)).toHaveLength(40);
  });
});

describe('constrainMatrixToRackColors', () => {
  it('limits each slot to its rack color and adjusts certainty to that pool', () => {
    const matrix = initDeductionMatrix();
    constrainMatrixToRackColors(matrix, tilesByNumber([1, 2, 3, 4, 5]));
    expect(slot(matrix, 0)).toHaveLength(12);
    expect(slot(matrix, 3).every((n) => n % 5 === 4)).toBe(true);
    expect(getSlotCertainty(matrix, 0)).toBe(0);

    eliminateTileFromAll(matrix, 1);
    eliminateTileFromAll(matrix, 6);
    expect(getSlotCertainty(matrix, 0)).toBeCloseTo(2 / 12);
  });
});

describe('checkIfSolved / getSolvedTiles', () => {
  it('returns the solution only when every slot has a single possibility', () => {
    const matrix = initDeductionMatrix();
    const solution = [3, 14, 27, 40, 58];
    solution.forEach((n, index) => {
      matrix.set(index, new Set(index === 4 ? [58, 59] : [n]));
    });
    expect(checkIfSolved(matrix)).toBe(false);
    expect(getSolvedTiles(matrix)).toBeNull();

    matrix.get(4)?.delete(59);
    expect(checkIfSolved(matrix)).toBe(true);
    expect(getSolvedTiles(matrix)).toEqual(solution);
    expect(getSlotCertainty(matrix, 4)).toBe(1);
  });
});

describe('copyMatrix', () => {
  it('creates an independent deep copy', () => {
    const matrix = initDeductionMatrix();
    const copy = copyMatrix(matrix);
    copy.get(0)?.delete(1);
    expect(matrix.get(0)?.has(1)).toBe(true);
    expect(copy.get(0)?.has(1)).toBe(false);
  });
});

describe('getDotCountForTileNumber', () => {
  it('repeats 1-2-3 dots every five numbers', () => {
    expect([1, 5, 6, 10, 11, 15, 16, 60].map(getDotCountForTileNumber)).toEqual([1, 1, 2, 2, 3, 3, 1, 3]);
  });
});
