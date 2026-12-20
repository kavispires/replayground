import { useEffect, useState } from 'react';
import type { ParRequest, ParResponse } from '../engine/solver.worker';
import type { Puzzle } from '../engine/types';
import type { GameAction } from './gameReducer';

/** Computes the Machine's par off the main thread and stores it on the puzzle. */
export function useParScore(puzzle: Puzzle, dispatch: (action: GameAction) => void): string | null {
  const [error, setError] = useState<{ seed: string; message: string } | null>(null);
  const needsPar = !puzzle.par;
  useEffect(() => {
    if (!needsPar) return;
    const worker = new Worker(new URL('../engine/solver.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<ParResponse>) => {
      const response = event.data;
      if ('par' in response) dispatch({ type: 'SET_PAR', seed: response.seed, par: response.par });
      else setError({ seed: response.seed, message: response.error });
      worker.terminate();
    };
    worker.postMessage({ puzzle } satisfies ParRequest);
    return () => worker.terminate();
  }, [puzzle, needsPar, dispatch]);
  return error?.seed === puzzle.seed ? error.message : null;
}
