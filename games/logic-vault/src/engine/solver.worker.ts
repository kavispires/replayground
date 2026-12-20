import { solvePuzzle } from './solver';
import type { ParScore, Puzzle } from './types';

export interface ParRequest {
  puzzle: Puzzle;
}

export type ParResponse = { seed: string; par: ParScore } | { seed: string; error: string };

self.onmessage = (event: MessageEvent<ParRequest>) => {
  const { puzzle } = event.data;
  try {
    const { rounds, questions } = solvePuzzle(puzzle);
    self.postMessage({ seed: puzzle.seed, par: { rounds, questions } } satisfies ParResponse);
  } catch (error) {
    self.postMessage({
      seed: puzzle.seed,
      error: error instanceof Error ? error.message : 'Could not compute par.',
    } satisfies ParResponse);
  }
};
