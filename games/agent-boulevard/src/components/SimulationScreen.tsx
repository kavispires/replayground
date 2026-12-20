import { FlaskConical } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { CatalogResult } from '../data/cards';
import { DIFFICULTIES } from '../game/types';
import type { WorkerRequest, WorkerResponse } from '../simulation/protocol';
import {
  emptyStats,
  type SimulationConfig,
  type SimulationStats,
  validateSimulation,
} from '../simulation/runner';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { NumberInput, Select, TextInput } from '../ui/fields';
import { Progress } from '../ui/Progress';
import { Statistic } from '../ui/Statistic';
import { Tag } from '../ui/Tag';

export function SimulationScreen({ result }: { result: CatalogResult }) {
  const controlsId = useId();
  const [config, setConfig] = useState<SimulationConfig>({
    games: 100,
    seed: 'simulation-1',
    human: 'Medium',
    bot: 'Hard',
    maxTurns: 1000,
  });
  const [stats, setStats] = useState<SimulationStats>(emptyStats);
  const [runConfig, setRunConfig] = useState<SimulationConfig | null>(null);
  const [status, setStatus] = useState<
    'idle' | 'running' | 'cancelling' | 'complete' | 'cancelled' | 'error'
  >('idle');
  const [error, setError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef<string | null>(null);
  const busy = status === 'running' || status === 'cancelling';

  useEffect(
    () => () => {
      runIdRef.current = null;
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  const start = () => {
    try {
      validateSimulation(config, result.cards);
      workerRef.current?.terminate();
      const runId = crypto.randomUUID();
      runIdRef.current = runId;
      const worker = new Worker(new URL('../simulation/simulation.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;
      setRunConfig({ ...config });
      setStats(emptyStats());
      setError(null);
      setStatus('running');
      const fail = (message: string) => {
        if (runIdRef.current !== runId) return;
        setError(message);
        setStatus('error');
        worker.terminate();
        workerRef.current = null;
        runIdRef.current = null;
      };
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        if (message.runId !== runIdRef.current || runId !== runIdRef.current) return;
        if (message.type === 'error') {
          fail(message.message);
          return;
        }
        setStats(message.stats);
        if (message.type === 'complete' || message.type === 'cancelled') {
          setStatus(message.type);
          worker.terminate();
          workerRef.current = null;
          runIdRef.current = null;
        }
      };
      worker.onerror = (event) => {
        event.preventDefault();
        fail(event.message || 'Simulation worker failed.');
      };
      worker.onmessageerror = () => fail('Could not decode the simulation worker response.');
      const request: WorkerRequest = { type: 'start', runId, catalog: result.cards, config };
      worker.postMessage(request);
    } catch (failure) {
      workerRef.current?.terminate();
      workerRef.current = null;
      runIdRef.current = null;
      setStatus('error');
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  };
  const cancel = () => {
    if (!workerRef.current || !runIdRef.current) return;
    setStatus('cancelling');
    const request: WorkerRequest = { type: 'cancel', runId: runIdRef.current };
    workerRef.current.postMessage(request);
  };
  const rulesDraws = stats.draws.exhaustion + stats.draws['no-legal-offer'];
  return (
    <section className="grid gap-6">
      <div className="pt-6 pb-1">
        <span className="eyebrow">THE LABORATORY</span>
        <h2 className="mt-2 mb-3 font-serif text-[32px] font-normal">Put your agents to the test.</h2>
        <p className="leading-[1.7] text-mist">
          Seeded bot-versus-bot games, using the same rules as your mission. The starting seat alternates each
          game.
        </p>
      </div>
      <div className="simulation-controls panel grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-5 p-6">
        <label className="control-label" htmlFor={`${controlsId}-a`}>
          Seat A
          <Select
            id={`${controlsId}-a`}
            aria-label="Seat A difficulty"
            disabled={busy}
            value={config.human}
            options={DIFFICULTIES.map((value) => ({ value }))}
            onChange={(human) => setConfig({ ...config, human })}
          />
        </label>
        <label className="control-label" htmlFor={`${controlsId}-b`}>
          Seat B
          <Select
            id={`${controlsId}-b`}
            aria-label="Seat B difficulty"
            disabled={busy}
            value={config.bot}
            options={DIFFICULTIES.map((value) => ({ value }))}
            onChange={(bot) => setConfig({ ...config, bot })}
          />
        </label>
        <label className="control-label" htmlFor={`${controlsId}-games`}>
          Games
          <NumberInput
            id={`${controlsId}-games`}
            aria-label="Number of games"
            disabled={busy}
            min={1}
            max={10000}
            value={config.games}
            onChange={(games) => setConfig((current) => ({ ...current, games }))}
          />
        </label>
        <label className="control-label" htmlFor={`${controlsId}-cap`}>
          Turn cap
          <NumberInput
            id={`${controlsId}-cap`}
            aria-label="Turn cap"
            disabled={busy}
            min={1}
            max={1000}
            value={config.maxTurns}
            onChange={(maxTurns) => setConfig((current) => ({ ...current, maxTurns }))}
          />
        </label>
        <label className="control-label" htmlFor={`${controlsId}-seed`}>
          Seed
          <TextInput
            id={`${controlsId}-seed`}
            aria-label="Simulation seed"
            disabled={busy}
            value={config.seed}
            onChange={(event) => setConfig({ ...config, seed: event.target.value })}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          icon={<FlaskConical aria-hidden="true" className="size-3.5" />}
          disabled={busy || result.errors.length > 0}
          onClick={start}
        >
          Run batch
        </Button>
        <Button disabled={status !== 'running'} onClick={cancel}>
          Cancel
        </Button>
        <Tag>{status}</Tag>
      </div>
      {error && <Alert type="error" showIcon title="Simulation failed" description={error} />}
      {runConfig && (
        <div className="simulation-results panel p-6">
          <p className="muted">
            Seat A: {runConfig.human} · Seat B: {runConfig.bot} · Seed: {runConfig.seed} · Turn cap:{' '}
            {runConfig.maxTurns}
          </p>
          <Progress
            label="Simulation progress"
            percent={Math.round((stats.completed / runConfig.games) * 100)}
            status={status === 'error' ? 'exception' : busy ? 'active' : 'normal'}
          />
          <p className="mb-0" aria-live="polite">
            {stats.completed} / {runConfig.games} games completed
            {status === 'cancelled' ? ' — partial results' : ''}
          </p>
          <div className="my-6 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-6">
            <Statistic title={`Seat A wins (${runConfig.human})`} value={stats.wins.HUMAN} />
            <Statistic title={`Seat B wins (${runConfig.bot})`} value={stats.wins.BOT} />
            <Statistic title="Rules-based draws" value={rulesDraws} />
            <Statistic title="Inconclusive (turn cap)" value={stats.inconclusive} />
            <Statistic
              title="Average completed turns"
              value={stats.completed ? stats.totalTurns / stats.completed : 0}
              precision={1}
            />
          </div>
          <p className="muted">
            Draw reasons: {stats.draws.exhaustion} exhausted refills · {stats.draws['no-legal-offer']}{' '}
            impossible offers.
          </p>
        </div>
      )}
      <div className="max-w-[800px] border-t border-panel-line pt-6 [&_p]:leading-[1.7] [&_p]:text-mist">
        <h3 className="text-[1.17em]">Fair information. Reproducible decisions.</h3>
        <p>
          All bots rank up to five offer scenarios. Easy favors weaker options, Medium favors the middle, and
          Hard favors stronger options. Only Hard counts remaining unseen cards. When drafting, each evaluates
          five possible hidden cards; better-choice chances are 30%, 65%, and 85%. No difficulty reads the
          opposing hand or actual hidden offer.
        </p>
        <p>
          Runs are limited to 10,000 games and 1,000 turns per game. A turn cap is inconclusive, not a draw.
          Cancellation stops between games and keeps partial results; navigating away stops the worker.
        </p>
      </div>
    </section>
  );
}
