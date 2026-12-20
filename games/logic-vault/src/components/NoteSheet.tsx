import { DIGITS } from '../engine/codes';
import type { ColorIndex, GameState } from '../engine/types';
import type { GameAction } from '../state/gameReducer';
import { COLOR_NAMES, Shape } from './Shape';

export function NoteSheet({ game, dispatch }: { game: GameState; dispatch: (action: GameAction) => void }) {
  const { notes } = game;
  return (
    <section aria-label="Note sheet" className="flex flex-col gap-3 rounded-2xl bg-paper p-4 shadow-lg">
      <h2 className="font-semibold">Note sheet</h2>
      <p className="text-xs text-navy/60">
        Cross out digits that can't be in the code. Click a criterion on a card to cross it out or mark it.
      </p>
      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="sr-only">Digit eliminations</legend>
        {([0, 1, 2] as ColorIndex[]).map((color) => (
          <div key={color} className="flex flex-col items-center gap-1">
            <Shape color={color} className="text-lg" />
            <div className="flex w-full flex-col-reverse gap-1">
              {DIGITS.map((digit) => {
                const eliminated = notes.digitEliminated[color][digit - 1];
                return (
                  <button
                    key={digit}
                    type="button"
                    aria-pressed={eliminated}
                    aria-label={`${COLOR_NAMES[color]} ${digit} ${eliminated ? 'crossed out' : 'possible'}`}
                    onClick={() => dispatch({ type: 'TOGGLE_DIGIT_ELIMINATED', color, digit })}
                    className={`relative h-8 rounded-md border font-mono font-bold transition ${
                      eliminated
                        ? 'border-navy/10 bg-navy/5 text-navy/30'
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
          </div>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Notes
        <textarea
          value={notes.freeformNotes}
          onChange={(event) => dispatch({ type: 'SET_FREEFORM_NOTES', text: event.target.value })}
          rows={4}
          className="rounded-lg border border-navy/15 bg-white p-2 text-sm font-normal outline-none focus:border-brand"
          placeholder="Hypotheses, card ↔ verifier guesses…"
        />
      </label>
    </section>
  );
}
