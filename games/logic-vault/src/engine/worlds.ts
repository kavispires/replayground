import { criterionMask, getCard, getCriterion } from './cards';
import { ALL_CODES, isUniqueAndMinimal, popcount } from './codes';
import type { Puzzle } from './types';

export interface Observation {
  proposal: number;
  passed: boolean;
}

/** A combination of one criterion per verifier that is consistent with every answer so far. */
export interface World {
  criteria: readonly string[];
  code: number;
}

const passTable = new Map<string, Uint8Array>();
export function passes(criterionId: string): Uint8Array {
  let table = passTable.get(criterionId);
  if (!table) {
    const criterion = getCriterion(criterionId);
    table = Uint8Array.from(ALL_CODES, (code) => (criterion.test(code) ? 1 : 0));
    passTable.set(criterionId, table);
  }
  return table;
}

const lowestBit = (mask: bigint): number => popcount((mask & -mask) - 1n);

/** Every unique & minimal combination of criteria the player still has to consider. */
export function enumerateWorlds(puzzle: Puzzle, observations: readonly (readonly Observation[])[]): World[] {
  const k = puzzle.verifiers.length;
  const nightmareCards = puzzle.mode === 'nightmare' ? (puzzle.shuffledCardIds ?? []) : null;
  const consistent = (verifier: number, criterionId: string) =>
    observations[verifier].every(({ proposal, passed }) => (passes(criterionId)[proposal] === 1) === passed);
  const options = (verifier: number, usedCards: ReadonlySet<number>) => {
    const cardIds = nightmareCards
      ? nightmareCards.filter((id) => !usedCards.has(id))
      : puzzle.verifiers[verifier].cardIds;
    return cardIds.flatMap((cardId) =>
      getCard(cardId)
        .criteria.filter((criterion) => consistent(verifier, criterion.id))
        .map((criterion) => ({ cardId, id: criterion.id, mask: criterionMask(criterion.id) })),
    );
  };

  const worlds: World[] = [];
  const chosen: string[] = [];
  const masks: bigint[] = [];
  const usedCards = new Set<number>();
  const visit = (verifier: number, intersection: bigint) => {
    if (verifier === k) {
      if (isUniqueAndMinimal(masks)) worlds.push({ criteria: [...chosen], code: lowestBit(intersection) });
      return;
    }
    for (const option of options(verifier, usedCards)) {
      const next = intersection & option.mask;
      // An empty intersection has no solution; a single code before the last verifier makes the rest redundant.
      if (next === 0n || (verifier < k - 1 && (next & (next - 1n)) === 0n)) continue;
      chosen.push(option.id);
      masks.push(option.mask);
      if (nightmareCards) usedCards.add(option.cardId);
      visit(verifier + 1, next);
      if (nightmareCards) usedCards.delete(option.cardId);
      masks.pop();
      chosen.pop();
    }
  };
  visit(0, (1n << 125n) - 1n);
  return worlds;
}

export const distinctCodes = (worlds: readonly World[]): number =>
  new Set(worlds.map((world) => world.code)).size;

/**
 * Candidate codes a rule-aware player has before asking anything. The set ignores which verifier owns which
 * card, so Nightmare uses the true card per verifier instead of enumerating every card permutation.
 */
export function openingCodeCount(puzzle: Puzzle): number {
  const view: Puzzle = puzzle.mode === 'nightmare' ? { ...puzzle, mode: 'classic' } : puzzle;
  return distinctCodes(
    enumerateWorlds(
      view,
      puzzle.verifiers.map(() => []),
    ),
  );
}
