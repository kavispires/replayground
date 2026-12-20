import { describe, expect, it } from 'vitest';
import { criterionMask, getCard, getCriterion } from './cards';
import { isUniqueAndMinimal } from './codes';
import { DIFFICULTY_PRESETS, generatePuzzle, MIN_OPENING_CODES } from './generator';
import { createRng, dailySeed } from './prng';
import type { Difficulty, GameMode } from './types';
import { openingCodeCount } from './worlds';

const difficulties: Difficulty[] = ['easy', 'standard', 'hard'];
const modes: GameMode[] = ['classic', 'extreme', 'nightmare'];

describe('seeded PRNG', () => {
  it('repeats sequences for the same seed and differs across seeds', () => {
    const a = createRng('vault');
    const b = createRng('vault');
    const c = createRng('other');
    const seqA = Array.from({ length: 5 }, a.next);
    expect(Array.from({ length: 5 }, b.next)).toEqual(seqA);
    expect(Array.from({ length: 5 }, c.next)).not.toEqual(seqA);
    for (const value of seqA) expect(value).toBeGreaterThanOrEqual(0);
  });

  it('builds the daily seed from the local date', () => {
    expect(dailySeed(new Date(2026, 11, 21))).toBe('daily-2026-12-21');
  });
});

describe('puzzle generator', () => {
  for (const difficulty of difficulties) {
    for (const mode of modes) {
      it(`always produces unique, minimal ${difficulty} ${mode} puzzles`, () => {
        const preset = DIFFICULTY_PRESETS[difficulty];
        for (let i = 0; i < 200; i++) {
          const puzzle = generatePuzzle({ seed: `test-${i}`, difficulty, mode });
          const masks = puzzle.verifiers.map((v) => criterionMask(v.activeCriterionId));
          expect(isUniqueAndMinimal(masks)).toBe(true);
          expect(openingCodeCount(puzzle)).toBeGreaterThanOrEqual(MIN_OPENING_CODES);
          expect(preset.verifierCounts).toContain(puzzle.verifierCount);
          expect(puzzle.verifiers).toHaveLength(puzzle.verifierCount);

          const allCardIds = puzzle.verifiers.flatMap((v) => v.cardIds);
          expect(new Set(allCardIds).size).toBe(allCardIds.length);
          for (const id of allCardIds) expect(id).toBeLessThanOrEqual(preset.maxCardId);

          const trueCards = puzzle.verifiers.map((v) => {
            const criterion = getCriterion(v.activeCriterionId);
            expect(criterion.test(puzzle.solution)).toBe(true);
            const card = v.cardIds.map(getCard).find((c) => c.criteria.includes(criterion));
            expect(card).toBeDefined();
            return card?.id ?? 0;
          });
          expect(trueCards.filter((id) => id > 25).length).toBeGreaterThanOrEqual(preset.minAdvanced);

          expect(puzzle.verifiers.every((v) => v.cardIds.length === (mode === 'extreme' ? 2 : 1))).toBe(true);
          if (mode === 'nightmare')
            expect([...(puzzle.shuffledCardIds ?? [])].sort()).toEqual([...trueCards].sort());
          else expect(puzzle.shuffledCardIds).toBeUndefined();
        }
      });
    }
  }

  it('is deterministic for a seed and honours an explicit verifier count', () => {
    const options = {
      seed: 'daily-2026-12-21',
      difficulty: 'hard',
      mode: 'extreme',
      verifierCount: 6,
    } as const;
    const first = generatePuzzle(options);
    const second = generatePuzzle(options);
    expect(second).toEqual(first);
    expect(first.verifierCount).toBe(6);
    expect(generatePuzzle({ ...options, seed: 'another' })).not.toEqual(first);
  });

  it('rejects redundant verifier sets', () => {
    const blue = criterionMask('c02_eq');
    expect(isUniqueAndMinimal([blue, blue])).toBe(false);
  });

  it('throws a descriptive error when generation is impossible', () => {
    expect(() => generatePuzzle({ seed: 'x', difficulty: 'easy', mode: 'classic', maxAttempts: 0 })).toThrow(
      /Could not generate an? easy classic puzzle/,
    );
  });
});
