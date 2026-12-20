import type { Code, GameState, QuestionRecord } from '../engine/types';
import { Shape } from './Shape';

const Cell = ({ question }: { question?: QuestionRecord }) =>
  question ? (
    <span
      className={question.passed ? 'text-brand-dark' : 'text-orange-600'}
      role="img"
      aria-label={question.passed ? 'pass' : 'fail'}
    >
      {question.passed ? '✓' : '✗'}
    </span>
  ) : null;

const CodeCells = ({ code }: { code: Code }) => (
  <span className="inline-flex gap-2 font-mono font-bold">
    {code.map((digit, color) => (
      <span key={color} className="inline-flex items-center gap-0.5">
        <Shape color={color as 0 | 1 | 2} className="text-xs" />
        {digit}
      </span>
    ))}
  </span>
);

export function HistoryTable({ game }: { game: GameState }) {
  const labels = game.puzzle.verifiers.map((v) => v.label);
  const rows = [
    ...game.rounds.map((round) => ({ ...round, current: false })),
    ...(game.status === 'playing' && game.currentRoundQuestions.length > 0
      ? [
          {
            roundNumber: game.rounds.length + 1,
            proposal: game.currentProposal,
            questions: game.currentRoundQuestions,
            handicapSlots: 0,
            current: true,
          },
        ]
      : []),
  ];
  return (
    <section aria-label="History" className="rounded-2xl bg-paper p-4 shadow-lg">
      <h2 className="mb-2 font-semibold">History</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-navy/60">No questions yet. Pick a proposal and ask a verifier.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-center text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-xs text-navy/60">
                <th scope="col" className="py-1 text-left">
                  Round
                </th>
                <th scope="col" className="py-1 text-left">
                  Code
                </th>
                {labels.map((label) => (
                  <th scope="col" key={label} className="px-1 py-1 font-mono">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((round) => (
                <tr
                  key={round.roundNumber}
                  className={`border-b border-navy/5 ${round.current ? 'bg-led/10' : ''}`}
                >
                  <td className="py-1.5 text-left">
                    {round.roundNumber}
                    {round.handicapSlots > 0 && (
                      <span className="ml-1 text-xs text-navy/50">(−{round.handicapSlots})</span>
                    )}
                  </td>
                  <td className="py-1.5 text-left">
                    <CodeCells code={round.proposal} />
                  </td>
                  {labels.map((label) => (
                    <td key={label} className="px-1 py-1.5 text-base font-bold">
                      <Cell question={round.questions.find((q) => q.verifier === label)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
