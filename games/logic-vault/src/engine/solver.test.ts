import { describe, expect, it } from 'vitest';
import { codesEqual } from './codes';
import { generatePuzzle } from './generator';
import { solvePuzzle } from './solver';
import type { Difficulty, GameMode } from './types';
import { enumerateWorlds } from './worlds';

const cases: [Difficulty, GameMode][] = [
  ['easy', 'classic'],
  ['standard', 'classic'],
  ['hard', 'classic'],
  ['standard', 'extreme'],
  ['hard', 'extreme'],
  ['standard', 'nightmare'],
  ['hard', 'nightmare'],
];

describe('par solver', () => {
  for (const [difficulty, mode] of cases) {
    it(`finds the solution of ${difficulty} ${mode} puzzles`, () => {
      for (let i = 0; i < 12; i++) {
        const puzzle = generatePuzzle({ seed: `solver-${i}`, difficulty, mode });
        const result = solvePuzzle(puzzle);
        expect(codesEqual(result.solution, puzzle.solution)).toBe(true);
        expect(result.rounds).toBeGreaterThanOrEqual(1);
        expect(result.rounds).toBeLessThanOrEqual(10);
        expect(result.questions).toBeLessThanOrEqual(result.rounds * 3);
      }
    });
  }

  it('always keeps the true criteria among the possible worlds', () => {
    const puzzle = generatePuzzle({ seed: 'worlds', difficulty: 'hard', mode: 'classic', verifierCount: 6 });
    const truth = puzzle.verifiers.map((v) => v.activeCriterionId);
    const worlds = enumerateWorlds(
      puzzle,
      puzzle.verifiers.map(() => []),
    );
    expect(worlds.some((world) => world.criteria.every((id, i) => id === truth[i]))).toBe(true);
  });
});
