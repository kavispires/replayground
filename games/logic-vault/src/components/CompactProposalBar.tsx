import { Lock } from 'lucide-react';
import type { ColorIndex, Digit, GameState } from '../engine/types';
import { type GameAction, isProposalLocked, questionsLeft } from '../state/gameReducer';
import { COLOR_NAMES, Shape } from './Shape';

interface Props {
  game: GameState;
  dispatch: (action: GameAction) => void;
  onEndEmptyRound: () => void;
  onGuess: () => void;
}

/** Small-screen proposal controls pinned above the bottom edge, so verifiers can be asked while scrolling. */
export function CompactProposalBar({ game, dispatch, onEndEmptyRound, onGuess }: Props) {
  const locked = isProposalLocked(game);
  if (game.status !== 'playing') return null;
  return (
    <section
      aria-label="Proposal controls"
      className="fixed inset-x-2 bottom-14 z-30 flex items-center gap-2 rounded-2xl bg-navy/95 p-2 text-white shadow-2xl backdrop-blur lg:hidden"
    >
      <div className="flex gap-1">
        {([0, 1, 2] as ColorIndex[]).map((color) => {
          const digit = game.currentProposal[color];
          return (
            <button
              key={color}
              type="button"
              disabled={locked}
              onClick={() =>
                dispatch({ type: 'SET_PROPOSAL_DIGIT', color, digit: ((digit % 5) + 1) as Digit })
              }
              aria-label={`${COLOR_NAMES[color]} ${digit}, tap to change`}
              className="flex h-11 w-12 items-center justify-center gap-1 rounded-lg bg-paper font-mono text-lg font-bold text-navy disabled:opacity-70"
            >
              <Shape color={color} className="text-xs" />
              {digit}
            </button>
          );
        })}
      </div>
      <span className="flex items-center gap-1 text-xs text-white/70">
        {locked && <Lock className="size-3.5 text-led" aria-label="Locked" />}
        {Math.max(0, questionsLeft(game))} left
      </span>
      <div className="ml-auto flex gap-1">
        <button
          type="button"
          onClick={() => (locked ? dispatch({ type: 'END_ROUND' }) : onEndEmptyRound())}
          className="h-11 rounded-lg bg-white/10 px-3 text-sm font-semibold"
        >
          End
        </button>
        <button
          type="button"
          onClick={onGuess}
          className="h-11 rounded-lg bg-brand px-3 text-sm font-semibold"
        >
          Guess
        </button>
      </div>
    </section>
  );
}
