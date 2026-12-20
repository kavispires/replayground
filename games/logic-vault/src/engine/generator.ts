import { CARDS, criterionMask } from './cards';
import { codeBit, indexToCode, isUniqueAndMinimal } from './codes';
import { createRng } from './prng';
import type { ActiveVerifier, Difficulty, GameMode, Puzzle, VerifierCount, VerifierLabel } from './types';
import { openingCodeCount } from './worlds';

export const VERIFIER_LABELS: readonly VerifierLabel[] = ['A', 'B', 'C', 'D', 'E', 'F'];

interface DifficultyPreset {
  verifierCounts: readonly VerifierCount[];
  maxCardId: number;
  minAdvanced: number;
}

export const DIFFICULTY_PRESETS: Readonly<Record<Difficulty, DifficultyPreset>> = {
  easy: { verifierCounts: [4], maxCardId: 20, minAdvanced: 0 },
  standard: { verifierCounts: [4, 5], maxCardId: 25, minAdvanced: 0 },
  hard: { verifierCounts: [4, 5, 6], maxCardId: 48, minAdvanced: 2 },
};

export interface GenerateOptions {
  seed: string;
  difficulty: Difficulty;
  mode: GameMode;
  verifierCount?: VerifierCount;
  maxAttempts?: number;
}

/** Puzzles must need at least one question: rule-aware players start with this many candidate codes. */
export const MIN_OPENING_CODES = 2;

export function generatePuzzle({
  seed,
  difficulty,
  mode,
  verifierCount,
  maxAttempts = 20_000,
}: GenerateOptions): Puzzle {
  const rng = createRng(`${seed}|${difficulty}|${mode}|${verifierCount ?? ''}`);
  const preset = DIFFICULTY_PRESETS[difficulty];
  const k = verifierCount ?? rng.pick(preset.verifierCounts);
  const pool = CARDS.filter((card) => card.id <= preset.maxCardId);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solutionIndex = rng.int(125);
    const solBit = codeBit(indexToCode(solutionIndex));
    const eligible = pool.filter((card) =>
      card.criteria.some((criterion) => (criterionMask(criterion.id) & solBit) !== 0n),
    );
    if (eligible.length < k) continue;

    const chosen = rng.sample(eligible, k);
    if (chosen.filter((card) => card.tier === 'advanced').length < preset.minAdvanced) continue;

    const criteria = chosen.map((card) =>
      rng.pick(card.criteria.filter((criterion) => (criterionMask(criterion.id) & solBit) !== 0n)),
    );
    if (!isUniqueAndMinimal(criteria.map((criterion) => criterionMask(criterion.id)))) continue;

    const unused = rng.shuffle(pool.filter((card) => !chosen.includes(card)));
    if (mode === 'extreme' && unused.length < k) continue;

    const verifiers: ActiveVerifier[] = chosen.map((card, index) => ({
      label: VERIFIER_LABELS[index],
      cardIds: mode === 'extreme' ? rng.shuffle([card.id, unused[index].id]) : [card.id],
      activeCriterionId: criteria[index].id,
    }));

    const puzzle: Puzzle = {
      seed,
      mode,
      difficulty,
      verifierCount: k,
      solution: indexToCode(solutionIndex),
      verifiers,
      shuffledCardIds: mode === 'nightmare' ? rng.shuffle(chosen.map((card) => card.id)) : undefined,
    };
    if (openingCodeCount(puzzle) < MIN_OPENING_CODES) continue;
    return puzzle;
  }

  throw new Error(
    `Could not generate a ${difficulty} ${mode} puzzle with ${k} verifiers for seed "${seed}" after ${maxAttempts} attempts.`,
  );
}
