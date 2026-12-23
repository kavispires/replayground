import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { POLICY_VERSION, type RunConfig, type Scenario, scenarios } from './config';
import { type Metadata, renderReport } from './report';
import type { CellProgress } from './simulation';
import type { CellResult } from './telemetry';

interface Response {
  ok: boolean;
  cell?: CellResult;
  error?: string;
}
function execute(
  worker: Worker,
  scenario: Scenario,
  config: RunConfig,
  onProgress: (progress: CellProgress) => void,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.off('error', failed);
      worker.off('exit', exited);
      worker.off('message', done);
    };
    const failed = (error: Error) => {
      cleanup();
      reject(error);
    };
    const exited = (code: number) => failed(new Error(`Worker exited unexpectedly (${code}).`));
    const done = (response: Response | { progress: CellProgress }) => {
      if ('progress' in response) {
        onProgress(response.progress);
        return;
      }
      cleanup();
      resolve(response);
    };
    worker.once('error', failed);
    worker.once('exit', exited);
    worker.on('message', done);
    worker.postMessage({ scenario, config });
  });
}
async function metadata(): Promise<Metadata> {
  const hash = async (path: URL) =>
    createHash('sha256')
      .update(await readFile(path))
      .digest('hex');
  return {
    revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    dirty: !!execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim(),
    catalogHash: await hash(new URL('../data/cards.json', import.meta.url)),
    specHash: await hash(new URL('../../solo_simulator_benchmarks_bot_spec.md', import.meta.url)),
    policyVersion: POLICY_VERSION,
    node: process.version,
  };
}
export async function runBenchmark(config: RunConfig) {
  const matrix = scenarios(config);
  if (!matrix.length) throw new Error('No scenarios selected.');
  if (!Number.isSafeInteger(matrix.length * config.games))
    throw new Error('Requested game count is too large.');
  const meta = await metadata();
  const output = resolve(config.output ?? `reports/solo-benchmarks/${config.profile}-${randomUUID()}.md`);
  await mkdir(dirname(output), { recursive: true });
  const handle = await open(output, 'wx');
  await handle.close();
  const results: CellResult[] = [];
  let writing = Promise.resolve();
  const save = (error?: string) => {
    writing = writing.then(async () => {
      const temporary = `${output}.${randomUUID()}.tmp`;
      const file = await open(temporary, 'wx');
      try {
        await file.writeFile(renderReport(config, meta, results, matrix.length, error));
        await file.close();
        await rename(temporary, output);
      } catch (failure) {
        try {
          await file.close();
          await unlink(temporary);
        } catch (cleanupFailure) {
          throw new AggregateError(
            [failure, cleanupFailure],
            'Report write and temporary-file cleanup failed.',
          );
        }
        throw failure;
      }
    });
    return writing;
  };
  await save();
  process.stdout.write(
    `${config.profile.toUpperCase()}: ${matrix.length} cells × ${config.games} games = ${matrix.length * config.games} games; ${config.rollouts} forecasts/plan; ${config.workers} worker(s).\n`,
  );
  process.stdout.write(
    `Matrix: seasons ${config.seasons}; packs ${config.packs}; difficulties ${config.difficulties}; bots ${config.bots}; expansions ${config.expansions}; Solo Rules ${config.soloRules}.\n`,
  );
  process.stdout.write(`Markdown: ${output}\n`);
  if (config.profile === 'full' && matrix.length * config.games >= 1000000)
    process.stdout.write(
      'WARNING: this is a massive reference workload, not a quick validation. Rollout cells can take hours; unfinished cells are not checkpointed. Start smaller with: yarn benchmark --expansions core --games 10 --rollouts 3\n',
    );
  if (config.profile === 'smoke' || config.games < 5000 || config.rollouts < 30)
    process.stdout.write(
      'SMOKE / EXPLORATORY: do not use this sample to conclude that decks are balanced.\n',
    );
  const workers = Array.from(
    { length: Math.min(config.workers, matrix.length) },
    () => new Worker(new URL('./worker.ts', import.meta.url), { execArgv: ['--import', 'tsx'] }),
  );
  let cursor = 0;
  let failure: string | undefined;
  try {
    await Promise.all(
      workers.map(async (worker) => {
        while (cursor < matrix.length && !failure) {
          const scenario = matrix[cursor++];
          const response = await execute(worker, scenario, config, (progress) => {
            const rate =
              progress.games && progress.elapsedMs
                ? `; ${(progress.games / (progress.elapsedMs / 1000)).toFixed(2)} games/s; estimated cell remaining ${(((config.games - progress.games) * progress.elapsedMs) / progress.games / 60000).toFixed(1)} min`
                : '';
            process.stdout.write(
              `[progress] ${scenario.id}: ${progress.games}/${config.games} games completed; elapsed ${(progress.elapsedMs / 1000).toFixed(1)}s; seed ${progress.seed}${rate}\n`,
            );
          });
          if (response.cell) results.push(response.cell);
          if (!response.ok) {
            failure = response.error ?? 'Worker failed without diagnostic details.';
            throw new Error(failure);
          }
          process.stdout.write(
            `[${results.length}/${matrix.length}] ${scenario.id}: ${response.cell?.wins}/${response.cell?.games} wins\n`,
          );
          await save();
        }
      }),
    );
    await save();
    return { output, results, metadata: meta };
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    failure = error.stack ?? error.message;
    await Promise.all(workers.map((worker) => worker.terminate()));
    await writing;
    await save(failure);
    throw new Error(`Benchmark failed. Partial Markdown report: ${output}\n${failure}`, { cause: error });
  } finally {
    await Promise.all(workers.map((worker) => worker.terminate()));
  }
}
