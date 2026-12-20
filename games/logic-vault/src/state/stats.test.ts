import { describe, expect, it } from 'vitest';
import { beatsPar, dailyStreak, emptyStats, recordResult } from './stats';

const result = {
  seed: 's',
  difficulty: 'standard',
  mode: 'classic',
  won: true,
  rounds: 3,
  questions: 7,
} as const;

describe('stats', () => {
  it('records each game once and keeps the best score per difficulty', () => {
    let stats = recordResult(emptyStats(), result);
    stats = recordResult(stats, result);
    expect(stats.played).toBe(1);
    stats = recordResult(stats, { ...result, seed: 't', rounds: 2, questions: 9 });
    stats = recordResult(stats, { ...result, seed: 'u', won: false, rounds: 1, questions: 1 });
    expect(stats).toMatchObject({ played: 3, won: 2, best: { standard: { rounds: 2, questions: 9 } } });
  });

  it('beats the machine with fewer rounds, or equal rounds and no more questions', () => {
    expect(beatsPar({ rounds: 2, questions: 9 }, { rounds: 3, questions: 4 })).toBe(true);
    expect(beatsPar({ rounds: 3, questions: 4 }, { rounds: 3, questions: 4 })).toBe(true);
    expect(beatsPar({ rounds: 3, questions: 5 }, { rounds: 3, questions: 4 })).toBe(false);
  });

  it('counts consecutive won dailies across month boundaries', () => {
    let stats = emptyStats();
    for (const day of ['2026-11-29', '2026-11-30', '2026-12-01'])
      stats = recordResult(stats, { ...result, seed: day, daily: day });
    expect(dailyStreak(stats, '2026-12-01')).toBe(3);
    expect(dailyStreak(stats, '2026-12-02')).toBe(3);
    expect(dailyStreak(stats, '2026-12-03')).toBe(0);
  });
});
