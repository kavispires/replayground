import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { validateCatalog } from '../data/cards';
import type { WorkerRequest, WorkerResponse } from '../simulation/protocol';
import { emptyStats } from '../simulation/runner';
import { testCatalog } from '../test/fixtures';

class TestWorker {
  static instances: TestWorker[] = [];
  onmessage: ((event: { data: WorkerResponse }) => void) | null = null;
  onerror: ((event: { message: string; preventDefault: () => void }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  sent: WorkerRequest[] = [];
  terminated = false;
  constructor() {
    TestWorker.instances.push(this);
  }
  postMessage(request: WorkerRequest) {
    this.sent.push(request);
  }
  terminate() {
    this.terminated = true;
  }
  emit(message: WorkerResponse) {
    this.onmessage?.({ data: message });
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  TestWorker.instances = [];
});

async function startSimulation() {
  vi.stubGlobal('Worker', TestWorker);
  const user = userEvent.setup();
  render(<App result={validateCatalog(testCatalog())} />);
  await user.click(screen.getByRole('tab', { name: 'Bot laboratory' }));
  await user.click(screen.getByRole('button', { name: 'Run batch' }));
  const worker = TestWorker.instances.at(-1);
  const request = worker?.sent[0];
  if (!worker || request?.type !== 'start') throw new Error('Worker was not started.');
  return { user, worker, runId: request.runId };
}

describe('simulation worker lifecycle', () => {
  it('ignores stale messages and retains cancelled partial results', async () => {
    const { user, worker, runId } = await startSimulation();
    const stats = { ...emptyStats(), completed: 3, inconclusive: 3, totalTurns: 3000 };
    act(() => {
      worker.emit({ type: 'progress', runId: 'old-run', stats });
    });
    expect(screen.getByText('0 / 100 games completed')).toBeInTheDocument();
    act(() => {
      worker.emit({ type: 'progress', runId, stats });
    });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(worker.sent.at(-1)).toEqual({ type: 'cancel', runId });
    act(() => {
      worker.emit({ type: 'cancelled', runId, stats });
    });
    expect(screen.getByText('3 / 100 games completed — partial results')).toBeVisible();
    expect(worker.terminated).toBe(true);
    act(() => {
      worker.emit({ type: 'progress', runId, stats: { ...stats, completed: 99 } });
    });
    expect(screen.getByText('3 / 100 games completed — partial results')).toBeVisible();
  });
  it('surfaces worker failure and stops the worker on navigation', async () => {
    const { user, worker, runId } = await startSimulation();
    act(() => {
      worker.emit({ type: 'error', runId, message: 'Invalid observation' });
    });
    expect(screen.getByText('Invalid observation')).toBeVisible();
    expect(worker.terminated).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Run batch' }));
    const replacement = TestWorker.instances.at(-1);
    await user.click(screen.getByRole('tab', { name: 'Play a mission' }));
    expect(replacement?.terminated).toBe(true);
  });
});
