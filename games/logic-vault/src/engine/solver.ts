import { ALL_CODES, codeToIndex } from './codes';
import type { Code, ParScore, Puzzle } from './types';
import { distinctCodes, enumerateWorlds, type Observation, passes, type World } from './worlds';

/** Information from asking `verifier` about `proposal`: how many worlds the worst answer removes. */
function questionValue(worlds: readonly World[], verifier: number, proposal: number): number {
  let pass = 0;
  for (const world of worlds) pass += passes(world.criteria[verifier])[proposal];
  return worlds.length - Math.max(pass, worlds.length - pass);
}

function bestProposal(worlds: readonly World[], k: number): number {
  let best = 0;
  let bestScore = -1;
  for (let proposal = 0; proposal < 125; proposal++) {
    const values = Array.from({ length: k }, (_, verifier) => questionValue(worlds, verifier, proposal))
      .sort((a, b) => b - a)
      .slice(0, 3);
    const score = values.reduce((sum, value) => sum + value, 0);
    if (score > bestScore) {
      bestScore = score;
      best = proposal;
    }
  }
  return best;
}

export interface SolveResult extends ParScore {
  solution: Code;
}

/** Plays the puzzle greedily with full knowledge of the rules but not of the hidden criteria. */
export function solvePuzzle(puzzle: Puzzle, maxRounds = 15): SolveResult {
  const k = puzzle.verifiers.length;
  const observations: Observation[][] = puzzle.verifiers.map(() => []);
  let worlds = enumerateWorlds(puzzle, observations);
  let rounds = 0;
  let questions = 0;

  while (distinctCodes(worlds) > 1 && rounds < maxRounds) {
    rounds++;
    const proposal = bestProposal(worlds, k);
    const asked = new Set<number>();
    while (asked.size < 3 && distinctCodes(worlds) > 1) {
      let verifier = -1;
      let value = 0;
      for (let i = 0; i < k; i++) {
        if (asked.has(i)) continue;
        const v = questionValue(worlds, i, proposal);
        if (v > value) {
          value = v;
          verifier = i;
        }
      }
      if (verifier < 0) break;
      asked.add(verifier);
      questions++;
      const passed = passes(puzzle.verifiers[verifier].activeCriterionId)[proposal] === 1;
      observations[verifier].push({ proposal, passed });
      worlds = worlds.filter((world) => (passes(world.criteria[verifier])[proposal] === 1) === passed);
    }
  }

  const solution = worlds[0]?.code ?? codeToIndex(puzzle.solution);
  return { rounds, questions, solution: ALL_CODES[solution] };
}
