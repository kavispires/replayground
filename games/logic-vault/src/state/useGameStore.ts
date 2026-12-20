import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { generatePuzzle } from '../engine/generator';
import { dailySeed, dateKey } from '../engine/prng';
import type { Difficulty, GameMode, GameState, Handicap } from '../engine/types';
import { createGame, type GameAction, gameReducer, scoredRounds } from './gameReducer';
import { emptyStats, recordResult, type Stats } from './stats';

export interface NewGameOptions {
  difficulty: Difficulty;
  mode: GameMode;
  handicap: Handicap;
  seed?: string;
  daily?: boolean;
}

export const DAILY_OPTIONS = { difficulty: 'standard', mode: 'classic', handicap: 0 } as const;

export const isDailySeed = (seed: string): boolean => seed.startsWith('daily-');

const randomSeed = () => Math.random().toString(36).slice(2, 8);

export function buildGame(options: NewGameOptions, now = new Date()): GameState {
  const settings = options.daily ? { ...options, ...DAILY_OPTIONS } : options;
  const seed = options.daily ? dailySeed(now) : options.seed?.trim() || randomSeed();
  const puzzle = generatePuzzle({ seed, difficulty: settings.difficulty, mode: settings.mode });
  return createGame(puzzle, settings.handicap);
}

interface GameStore {
  game: GameState;
  stats: Stats;
  dispatch: (action: GameAction) => void;
  newGame: (options: NewGameOptions) => void;
}

export const STORAGE_KEY = 'logic-vault:v1';

export const useGameStore = create<GameStore>()(
  persist(
    (set) => ({
      game: buildGame({ ...DAILY_OPTIONS, daily: true }),
      stats: emptyStats(),
      dispatch: (action) =>
        set(({ game, stats }) => {
          const next = gameReducer(game, action);
          if (game.status !== 'playing' || next.status === 'playing') return { game: next };
          const { puzzle } = next;
          return {
            game: next,
            stats: recordResult(stats, {
              seed: puzzle.seed,
              difficulty: puzzle.difficulty,
              mode: puzzle.mode,
              won: next.status === 'won',
              rounds: scoredRounds(next),
              questions: next.rounds.reduce((sum, round) => sum + round.questions.length, 0),
              par: puzzle.par,
              daily: isDailySeed(puzzle.seed) ? puzzle.seed.slice('daily-'.length) : undefined,
            }),
          };
        }),
      newGame: (options) =>
        set(({ game }) => ({
          game: gameReducer(game, {
            type: 'START_NEW_GAME',
            puzzle: buildGame(options).puzzle,
            handicap: options.daily ? DAILY_OPTIONS.handicap : options.handicap,
          }),
        })),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ game, stats }) => ({ game, stats }),
    },
  ),
);

export const todayKey = (): string => dateKey(new Date());
