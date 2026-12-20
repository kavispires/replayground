import type { Difficulty } from '../engine/types';
import { dailyStreak, type Stats } from '../state/stats';
import { Modal } from './Modal';

const DIFFICULTIES: Difficulty[] = ['easy', 'standard', 'hard'];

export function StatsModal({
  open,
  stats,
  today,
  onClose,
}: {
  open: boolean;
  stats: Stats;
  today: string;
  onClose: () => void;
}) {
  const winRate = stats.played ? Math.round((stats.won / stats.played) * 100) : 0;
  const daily = stats.daily[today];
  return (
    <Modal open={open} title="Your stats" onClose={onClose}>
      <dl className="grid grid-cols-2 gap-3">
        {[
          ['Games played', stats.played],
          ['Win rate', `${winRate}%`],
          ['Beat the Machine', stats.beatMachine],
          ['Daily streak', dailyStreak(stats, today)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-navy p-3 text-center">
            <dt className="text-[11px] tracking-wider text-white/60 uppercase">{label}</dt>
            <dd className="font-mono text-2xl font-bold text-led">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-4 mb-2 text-sm font-semibold">Best scores</h3>
      <ul className="flex flex-col gap-1 text-sm">
        {DIFFICULTIES.map((difficulty) => {
          const best = stats.best[difficulty];
          return (
            <li key={difficulty} className="flex justify-between border-b border-navy/10 py-1 capitalize">
              <span>{difficulty}</span>
              <span className="font-mono">
                {best ? `${best.rounds} rounds · ${best.questions} questions` : '—'}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-navy/70">
        Today's daily:{' '}
        {daily ? (daily.won ? `won in ${daily.rounds}R · ${daily.questions}Q` : 'lost') : 'not played yet'}
      </p>
    </Modal>
  );
}
