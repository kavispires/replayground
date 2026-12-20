import type { WorkerRequest, WorkerResponse } from './protocol';
import { runBatch } from './runner';

let activeRun: string | null = null;
const cancelled = new Set<string>();
const send = (message: WorkerResponse) => self.postMessage(message);

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (request.type === 'cancel') {
    if (activeRun === request.runId) cancelled.add(request.runId);
    return;
  }
  if (activeRun !== null) {
    send({ type: 'error', runId: request.runId, message: 'A simulation is already running in this worker.' });
    return;
  }
  activeRun = request.runId;
  try {
    const stats = await runBatch(
      request.catalog,
      request.config,
      (stats) => send({ type: 'progress', runId: request.runId, stats }),
      () => cancelled.has(request.runId),
    );
    send({ type: cancelled.has(request.runId) ? 'cancelled' : 'complete', runId: request.runId, stats });
  } catch (error) {
    send({
      type: 'error',
      runId: request.runId,
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    activeRun = null;
    cancelled.delete(request.runId);
  }
};
