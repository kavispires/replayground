import type { Difficulty, GameMode, ParScore } from '../engine/types';

export interface Score {
  rounds: number;
  questions: number;
}

export interface GameResult {
  seed: string;
  difficulty: Difficulty;
  mode: GameMode;
  won: boolean;
  rounds: number;
  questions: number;
  par?: ParScore;
  daily?: string;
}

export interface Stats {
  played: number;
  won: number;
  beatMachine: number;
  best: Partial<Record<Difficulty, Score>>;
  /** Daily date (YYYY-MM-DD) → result, recorded once per day. */
  daily: Record<string, { won: boolean; rounds: number; questions: number }>;
  recordedSeeds: string[];
}

export const emptyStats = (): Stats => ({
  played: 0,
  won: 0,
  beatMachine: 0,
  best: {},
  daily: {},
  recordedSeeds: [],
});

export const isBetter = (a: Score, b: Score | undefined): boolean =>
  !b || a.rounds < b.rounds || (a.rounds === b.rounds && a.questions < b.questions);

/** Beat the Machine: fewer rounds than par, or equal rounds with no more questions. */
export const beatsPar = (score: Score, par: ParScore): boolean =>
  score.rounds < par.rounds || (score.rounds === par.rounds && score.questions <= par.questions);

const RECENT_SEEDS = 200;

export function recordResult(stats: Stats, result: GameResult): Stats {
  const key = `${result.seed}|${result.difficulty}|${result.mode}`;
  if (stats.recordedSeeds.includes(key)) return stats;
  const score = { rounds: result.rounds, questions: result.questions };
  const best =
    result.won && isBetter(score, stats.best[result.difficulty])
      ? { ...stats.best, [result.difficulty]: score }
      : stats.best;
  return {
    played: stats.played + 1,
    won: stats.won + (result.won ? 1 : 0),
    beatMachine: stats.beatMachine + (result.won && result.par && beatsPar(score, result.par) ? 1 : 0),
    best,
    daily:
      result.daily && !stats.daily[result.daily]
        ? { ...stats.daily, [result.daily]: { won: result.won, ...score } }
        : stats.daily,
    recordedSeeds: [...stats.recordedSeeds, key].slice(-RECENT_SEEDS),
  };
}

const previousDay = (key: string): string => {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/** Consecutive won dailies ending today (or yesterday, if today is not played yet). */
export function dailyStreak(stats: Stats, today: string): number {
  let day = stats.daily[today]?.won ? today : previousDay(today);
  let streak = 0;
  while (stats.daily[day]?.won) {
    streak++;
    day = previousDay(day);
  }
  return streak;
}
