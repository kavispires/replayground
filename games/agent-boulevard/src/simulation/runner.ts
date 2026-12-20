import { validateCatalog } from '../data/cards';
import { chooseAction } from '../game/bots';
import { createGame, transition } from '../game/engine';
import { observe } from '../game/observations';
import {
  type CardDefinition,
  DIFFICULTIES,
  type Difficulty,
  otherPlayer,
  type PlayerId,
} from '../game/types';

export interface SimulationConfig {
  games: number;
  seed: string;
  human: Difficulty;
  bot: Difficulty;
  maxTurns: number;
}
export interface SimulationStats {
  completed: number;
  wins: Record<PlayerId, number>;
  draws: { exhaustion: number; 'no-legal-offer': number };
  inconclusive: number;
  totalTurns: number;
}
export function emptyStats(): SimulationStats {
  return {
    completed: 0,
    wins: { HUMAN: 0, BOT: 0 },
    draws: { exhaustion: 0, 'no-legal-offer': 0 },
    inconclusive: 0,
    totalTurns: 0,
  };
}
export function validateSimulation(config: SimulationConfig, catalog: CardDefinition[]): void {
  if (!Number.isInteger(config.games) || config.games < 1 || config.games > 10000)
    throw new Error('Batch size must be an integer between 1 and 10,000.');
  if (!Number.isInteger(config.maxTurns) || config.maxTurns < 1 || config.maxTurns > 1000)
    throw new Error('Turn limit must be between 1 and 1,000.');
  if (typeof config.seed !== 'string' || !config.seed.trim()) throw new Error('Enter a simulation seed.');
  if (!DIFFICULTIES.includes(config.human) || !DIFFICULTIES.includes(config.bot))
    throw new Error('Choose a valid difficulty for both seats.');
  const result = validateCatalog(catalog);
  if (result.errors.length) throw new Error(result.errors.join('\n'));
}
export function simulateGame(
  catalog: CardDefinition[],
  config: SimulationConfig,
  index: number,
): { winner: PlayerId | null; reason: 'exhaustion' | 'no-legal-offer' | 'win' | 'cap'; turns: number } {
  let state = createGame(catalog, `${config.seed}:${index}`, index % 2 === 0 ? 'HUMAN' : 'BOT');
  while (!state.outcome && state.history.length < config.maxTurns) {
    const viewer = state.phase.kind === 'offer' ? state.activePlayer : otherPlayer(state.activePlayer);
    const decision = chooseAction(
      observe(state, catalog, viewer),
      viewer === 'HUMAN' ? config.human : config.bot,
      state.rng,
    );
    state = transition({ ...state, rng: decision.rng }, catalog, decision.action);
  }
  return {
    winner: state.outcome?.winner ?? null,
    reason: state.outcome
      ? state.outcome.winner
        ? 'win'
        : (state.outcome.reason as 'exhaustion' | 'no-legal-offer')
      : 'cap',
    turns: state.history.length,
  };
}

export function addResult(stats: SimulationStats, result: ReturnType<typeof simulateGame>): void {
  stats.completed++;
  stats.totalTurns += result.turns;
  if (result.winner) stats.wins[result.winner]++;
  else if (result.reason === 'cap') stats.inconclusive++;
  else if (result.reason === 'exhaustion' || result.reason === 'no-legal-offer') stats.draws[result.reason]++;
}

export async function runBatch(
  catalog: CardDefinition[],
  config: SimulationConfig,
  progress: (stats: SimulationStats) => void,
  cancelled: () => boolean,
): Promise<SimulationStats> {
  validateSimulation(config, catalog);
  const stats = emptyStats();
  for (let index = 0; index < config.games; index++) {
    if (cancelled()) break;
    addResult(stats, simulateGame(catalog, config, index));
    if (index % 5 === 0 || index + 1 === config.games) {
      progress(structuredClone(stats));
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return stats;
}
