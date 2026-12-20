import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { DIGITS } from '../engine/codes';
import type { Code, ColorIndex, Digit } from '../engine/types';
import { Button } from './Button';
import { Modal } from './Modal';
import { COLOR_NAMES, Shape } from './Shape';

type Selection = [Digit | null, Digit | null, Digit | null];

interface Props {
  open: boolean;
  initial: Code;
  /** Note-sheet eliminations per color; crossed-out digits are locked here. */
  digitEliminated: readonly (readonly boolean[])[];
  onCancel: () => void;
  onSubmit: (guess: Code) => void;
}

/** Preselects a color's only remaining digit, else the proposal digit when it's still possible. */
export function initialSelection(initial: Code, digitEliminated: Props['digitEliminated']): Selection {
  return initial.map((digit, color) => {
    const open = DIGITS.filter((d) => !digitEliminated[color][d - 1]);
    if (open.length === 1) return open[0];
    return open.includes(digit) ? digit : null;
  }) as Selection;
}

export function FinalGuessModal({ open, initial, digitEliminated, onCancel, onSubmit }: Props) {
  const [guess, setGuess] = useState<Selection>(() => initialSelection(initial, digitEliminated));
  const complete = guess.every((digit) => digit !== null);
  return (
    <Modal
      open={open}
      title="Submit your final code"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Keep deducing</Button>
          <Button variant="danger" disabled={!complete} onClick={() => complete && onSubmit(guess as Code)}>
            {complete ? `Lock in ${guess.join('')}` : 'Pick a digit per color'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-navy/70">
          Digits crossed out on your note sheet are locked. Pick one digit for each color.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {([0, 1, 2] as ColorIndex[]).map((color) => (
            <fieldset key={color} className="flex flex-col items-center gap-1">
              <legend className="sr-only">{COLOR_NAMES[color]} digit</legend>
              <Shape color={color} className="text-lg" />
              <div className="flex w-full flex-col-reverse gap-1">
                {DIGITS.map((digit) => {
                  const eliminated = digitEliminated[color][digit - 1];
                  const selected = guess[color] === digit;
                  return (
                    <button
                      key={digit}
                      type="button"
                      disabled={eliminated}
                      aria-pressed={selected}
                      aria-label={`${COLOR_NAMES[color]} ${digit}${eliminated ? ', crossed out' : ''}`}
                      onClick={() => {
                        const next = [...guess] as Selection;
                        next[color] = digit;
                        setGuess(next);
                      }}
                      className={`relative h-9 rounded-md border font-mono font-bold transition ${
                        eliminated
                          ? 'cursor-not-allowed border-navy/10 bg-navy/5 text-navy/30'
                          : selected
                            ? 'border-navy bg-navy text-led'
                            : 'border-navy/15 bg-white text-navy hover:border-navy/40'
                      }`}
                    >
                      {digit}
                      {eliminated && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 grid place-items-center text-xl text-orange-600"
                        >
                          ✗
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <p className="flex items-start gap-2 rounded-lg bg-orange-100 p-3 text-sm text-orange-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          You get one guess. A wrong code ends the game and reveals the solution.
        </p>
      </div>
    </Modal>
  );
}
