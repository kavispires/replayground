import { BarChart3, Bot, CircleHelp, Plus, Wand2 } from 'lucide-react';
import type { GameState } from '../engine/types';
import { roundNumber, totalQuestions } from '../state/gameReducer';
import { isDailySeed } from '../state/useGameStore';

interface Props {
  game: GameState;
  parError: string | null;
  onToggleAssist: () => void;
  onNewGame: () => void;
  onStats: () => void;
  onHelp: () => void;
}

const MODE_LABEL = { classic: 'Classic', extreme: 'Extreme', nightmare: 'Nightmare' } as const;
const DIFFICULTY_LABEL = { easy: 'Easy', standard: 'Standard', hard: 'Hard' } as const;

export function HeaderBar({ game, parError, onToggleAssist, onNewGame, onStats, onHelp }: Props) {
  const { puzzle } = game;
  const daily = isDailySeed(puzzle.seed);
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-navy px-4 py-3 text-white shadow-xl sm:px-6">
      <div className="flex items-center gap-3">
        <span
          className="grid size-11 place-items-center rounded-xl bg-paper font-mono text-lg font-black text-brand-dark shadow"
          aria-hidden="true"
        >
          LV
        </span>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Logic Vault</h1>
          <p className="text-xs text-white/60">
            {daily ? `Daily ${puzzle.seed.slice(6)}` : `Seed ${puzzle.seed}`} ·{' '}
            {DIFFICULTY_LABEL[puzzle.difficulty]} · {MODE_LABEL[puzzle.mode]}
            {game.handicap > 0 && ` · Handicap ${game.handicap}`}
          </p>
        </div>
      </div>
      <dl className="flex flex-wrap gap-4 font-mono text-sm">
        <div>
          <dt className="text-[10px] tracking-widest text-white/50 uppercase">Round</dt>
          <dd className="text-lg font-bold text-led">{roundNumber(game)}</dd>
        </div>
        <div>
          <dt className="text-[10px] tracking-widest text-white/50 uppercase">Questions</dt>
          <dd className="text-lg font-bold text-led">{totalQuestions(game)}</dd>
        </div>
        <div title="The Machine's score on this puzzle: rounds, then questions">
          <dt className="flex items-center gap-1 text-[10px] tracking-widest text-white/50 uppercase">
            <Bot className="size-3" aria-hidden="true" /> Par
          </dt>
          <dd className="text-lg font-bold text-led">
            {puzzle.par ? `${puzzle.par.rounds}R/${puzzle.par.questions}Q` : parError ? 'n/a' : '…'}
          </dd>
        </div>
      </dl>
      <div className="ml-auto flex flex-wrap items-center gap-1">
        <button
          type="button"
          role="switch"
          aria-checked={game.autoAssist}
          onClick={onToggleAssist}
          disabled={puzzle.mode === 'nightmare'}
          title={
            puzzle.mode === 'nightmare'
              ? 'Auto-assist is unavailable in Nightmare'
              : 'Cross out rules automatically from answers'
          }
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition disabled:opacity-40 ${game.autoAssist ? 'bg-brand text-white' : 'text-white/90 hover:bg-white/10'}`}
        >
          <Wand2 className="size-4" aria-hidden="true" /> Auto-assist {game.autoAssist ? 'on' : 'off'}
        </button>
        <IconButton label="How to play" onClick={onHelp}>
          <CircleHelp className="size-5" aria-hidden="true" />
        </IconButton>
        <IconButton label="Stats" onClick={onStats}>
          <BarChart3 className="size-5" aria-hidden="true" />
        </IconButton>
        <button
          type="button"
          onClick={onNewGame}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          <Plus className="size-4" aria-hidden="true" /> New game
        </button>
      </div>
    </header>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-10 place-items-center rounded-lg text-white/90 hover:bg-white/10"
    >
      {children}
    </button>
  );
}
