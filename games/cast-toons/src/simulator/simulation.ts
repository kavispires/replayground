import { startGame } from '../engine/deckBuilder';
import { isAutomatic } from '../engine/gameReducer';
import { Bot } from './bots';
import { type RunConfig, type Scenario, seedFor } from './config';
import { type CellResult, emptyCell, mergeCell, Telemetry } from './telemetry';
import { type Action, apply, conservation, owned } from './world';

export class SimulationFailure extends Error {
  constructor(
    message: string,
    public readonly cell: CellResult,
  ) {
    super(message);
  }
}
export interface CellProgress {
  games: number;
  seed: number;
  elapsedMs: number;
}
export function runCell(
  scenario: Scenario,
  config: RunConfig,
  onProgress?: (progress: CellProgress) => void,
) {
  const cell = emptyCell(scenario);
  const started = performance.now();
  const progress = (seed: number) =>
    onProgress?.({ games: cell.games, seed, elapsedMs: performance.now() - started });
  for (let game = 0; game < config.games; game++) {
    const seed = seedFor(config.seed, 'game', game);
    progress(seed);
    const state = startGame({ ...scenario.setup, seed });
    state.events = [];
    const gameCell = emptyCell(scenario);
    const telemetry = new Telemetry(gameCell, state);
    const expected =
      owned(state).length +
      state.toonDeck.length +
      state.toonDiscardPile.length +
      state.market.filter((card) => card !== null).length;
    const bot = new Bot(scenario.bot, config, game);
    const trace: string[] = [];
    try {
      for (let step = 0; state.phase !== 'GAME_OVER'; step++) {
        if (step >= 20000) throw new Error('Game exceeded 20,000 transitions.');
        const action: Action = isAutomatic(state) ? { type: 'STEP' } : bot.decide(state);
        trace.push(`R${state.round} ${state.phase} ${JSON.stringify(action)}`);
        if (trace.length > 20) trace.shift();
        const before = telemetry.before(state);
        apply(state, action);
        conservation(state, expected);
        telemetry.after(state, before);
      }
      if (!state.result) throw new Error('Game ended without a result.');
      telemetry.finish(state);
      mergeCell(cell, gameCell);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      throw new SimulationFailure(
        `${scenario.id}; game ${game}; seed ${seed}; master seed ${config.seed}\n${error.stack ?? error.message}\n${trace.join('\n')}`,
        cell,
      );
    }
  }
  progress(seedFor(config.seed, 'game', config.games - 1));
  return cell;
}
