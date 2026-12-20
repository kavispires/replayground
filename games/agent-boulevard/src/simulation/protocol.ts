import type { CardDefinition } from '../game/types';
import type { SimulationConfig, SimulationStats } from './runner';

export type WorkerRequest =
  | { type: 'start'; runId: string; catalog: CardDefinition[]; config: SimulationConfig }
  | { type: 'cancel'; runId: string };
export type WorkerResponse =
  | { type: 'progress' | 'complete' | 'cancelled'; runId: string; stats: SimulationStats }
  | { type: 'error'; runId: string; message: string };
