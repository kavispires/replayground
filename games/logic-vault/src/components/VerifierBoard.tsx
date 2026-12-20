import { Lock, MessageCircleQuestion } from 'lucide-react';
import type { GameState } from '../engine/types';
import { criterionMarkKey, type GameAction, nightmareMarkKey, questionsLeft } from '../state/gameReducer';
import { CriteriaCardView } from './CriteriaCardView';

interface Props {
  game: GameState;
  dispatch: (action: GameAction) => void;
}

export function VerifierBoard({ game, dispatch }: Props) {
  const { puzzle, notes, status } = game;
  const over = status !== 'playing';
  const nightmare = puzzle.mode === 'nightmare';
  const left = questionsLeft(game);
  const cycle = (key: string) => dispatch({ type: 'CYCLE_CRITERION_MARK', key });

  return (
    <section aria-label="Verifiers" className="flex flex-col gap-4">
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {puzzle.verifiers.map((verifier) => {
          const answer = game.currentRoundQuestions.find((q) => q.verifier === verifier.label);
          const disabled = over || !!answer || left <= 0;
          const showCards = !nightmare || over;
          return (
            <li
              key={verifier.label}
              className="flex flex-col gap-3 rounded-2xl border-b-4 border-black/10 bg-paper p-3 shadow-lg"
            >
              <div className="flex items-center gap-3">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand font-mono text-xl font-bold text-white shadow"
                  aria-hidden="true"
                >
                  {verifier.label}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Verifier {verifier.label}</p>
                  <p className="text-xs text-navy/60">
                    {answer
                      ? answer.passed
                        ? 'Passed this round ✓'
                        : 'Failed this round ✗'
                      : nightmare && !over
                        ? 'Card unknown — Nightmare'
                        : 'Checks one hidden rule'}
                  </p>
                </div>
                {answer ? (
                  <span
                    className={`grid size-10 place-items-center rounded-full text-xl font-bold text-white ${answer.passed ? 'bg-brand' : 'bg-orange-600'}`}
                    role="img"
                    aria-label={answer.passed ? 'Pass' : 'Fail'}
                  >
                    {answer.passed ? '✓' : '✗'}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => dispatch({ type: 'ASK_VERIFIER', label: verifier.label })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-2 text-sm font-semibold text-led shadow transition hover:bg-navy-soft disabled:bg-navy/30 disabled:text-white/70"
                    title={
                      left <= 0
                        ? 'No questions left this round'
                        : `Test your proposal against verifier ${verifier.label}`
                    }
                  >
                    <MessageCircleQuestion className="size-4" aria-hidden="true" />
                    Ask {verifier.label}
                  </button>
                )}
              </div>
              {showCards && (
                <div className={`flex gap-2 ${verifier.cardIds.length > 1 ? 'flex-col 2xl:flex-row' : ''}`}>
                  {verifier.cardIds.map((cardId) => (
                    <CriteriaCardView
                      key={cardId}
                      cardId={cardId}
                      marks={notes.criterionMarks}
                      markKey={(criterionId) =>
                        nightmare
                          ? nightmareMarkKey(cardId, criterionId)
                          : criterionMarkKey(verifier.label, criterionId)
                      }
                      onCycle={cycle}
                      activeCriterionId={over ? verifier.activeCriterionId : undefined}
                    />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {nightmare && !over && (
        <section aria-label="Unassigned criteria cards" className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-white">
            <Lock className="size-4" aria-hidden="true" /> Criteria cards — each belongs to one verifier,
            order hidden
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {(puzzle.shuffledCardIds ?? []).map((cardId) => (
              <CriteriaCardView
                key={cardId}
                cardId={cardId}
                marks={notes.criterionMarks}
                markKey={(criterionId) => nightmareMarkKey(cardId, criterionId)}
                onCycle={cycle}
              />
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
