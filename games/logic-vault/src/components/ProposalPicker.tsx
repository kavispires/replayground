import { Lock, LockOpen } from 'lucide-react';
import { DIGITS } from '../engine/codes';
import type { ColorIndex, GameState } from '../engine/types';
import { type GameAction, isProposalLocked, roundNumber } from '../state/gameReducer';
import { Button } from './Button';
import { COLOR_NAMES, Shape } from './Shape';

interface Props {
  game: GameState;
  dispatch: (action: GameAction) => void;
  onEndEmptyRound: () => void;
  onGuess: () => void;
}

export function ProposalPicker({ game, dispatch, onEndEmptyRound, onGuess }: Props) {
  const locked = isProposalLocked(game);
  const over = game.status !== 'playing';
  return (
    <section aria-label="Proposal" className="flex flex-col gap-3 rounded-2xl bg-paper p-4 shadow-lg">
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Round {roundNumber(game)} proposal</h2>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${locked ? 'bg-navy text-led' : 'bg-brand/15 text-brand-dark'}`}
          title={
            locked
              ? 'Proposal locked for this round. End round to change it.'
              : 'Pick a code, then ask verifiers'
          }
        >
          {locked ? (
            <Lock className="size-3.5" aria-hidden="true" />
          ) : (
            <LockOpen className="size-3.5" aria-hidden="true" />
          )}
          {locked ? 'Locked' : 'Open'}
        </span>
      </header>
      <div className="grid grid-cols-3 gap-2">
        {([0, 1, 2] as ColorIndex[]).map((color) => (
          <fieldset key={color} className="flex flex-col items-center gap-1.5" disabled={locked || over}>
            <legend className="mb-1 flex items-center gap-1 text-sm font-semibold">
              <Shape color={color} className="text-lg" />{' '}
              <span className="sr-only">{COLOR_NAMES[color]}</span>
            </legend>
            <div className="flex w-full flex-col-reverse gap-1">
              {DIGITS.map((digit) => {
                const selected = game.currentProposal[color] === digit;
                return (
                  <button
                    key={digit}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${COLOR_NAMES[color]} ${digit}`}
                    onClick={() => dispatch({ type: 'SET_PROPOSAL_DIGIT', color, digit })}
                    className={`h-9 rounded-md border font-mono text-lg font-bold transition ${
                      selected
                        ? 'border-navy bg-navy text-led shadow'
                        : 'border-navy/15 bg-white text-navy/70 hover:border-navy/40 disabled:hover:border-navy/15'
                    } disabled:opacity-60`}
                  >
                    {digit}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      {locked && !over && (
        <p className="text-xs text-navy/60">Proposal locked for this round. End round to change it.</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button
          disabled={over}
          onClick={() => (locked ? dispatch({ type: 'END_ROUND' }) : onEndEmptyRound())}
        >
          End round
        </Button>
        <Button variant="primary" disabled={over} onClick={onGuess}>
          Final guess
        </Button>
      </div>
    </section>
  );
}
