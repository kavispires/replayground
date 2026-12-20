import { parentPort } from 'node:worker_threads';
import type { RunConfig, Scenario } from './config';
import { runCell, SimulationFailure } from './simulation';

if (!parentPort) throw new Error('Benchmark worker needs a parent port.');
parentPort.on('message', ({ scenario, config }: { scenario: Scenario; config: RunConfig }) => {
  try {
    let lastProgress = 0;
    const cell = runCell(scenario, config, (progress) => {
      if (
        progress.games <= 1 ||
        progress.games === config.games ||
        progress.elapsedMs - lastProgress >= 10000
      ) {
        parentPort?.postMessage({ progress });
        lastProgress = progress.elapsedMs;
      }
    });
    parentPort?.postMessage({ ok: true, cell });
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    parentPort?.postMessage({
      ok: false,
      error: error.stack ?? error.message,
      cell: error instanceof SimulationFailure ? error.cell : undefined,
    });
  }
});
