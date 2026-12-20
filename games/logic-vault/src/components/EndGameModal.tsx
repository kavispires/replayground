import { Bot, PartyPopper, Skull } from 'lucide-react';
import { getCard, getCriterion } from '../engine/cards';
import type { GameState } from '../engine/types';
import { scoredRounds, totalQuestions } from '../state/gameReducer';
import { beatsPar } from '../state/stats';
import { Button } from './Button';
import { Modal } from './Modal';
import { ShapeText } from './Shape';

interface Props {
  game: GameState;
  open: boolean;
  onClose: () => void;
  onNewGame: () => void;
}

export function EndGameModal({ game, open, onClose, onNewGame }: Props) {
  const { puzzle, finalGuess, status } = game;
  const won = status === 'won';
  const score = { rounds: scoredRounds(game), questions: totalQuestions(game) };
  const solution = puzzle.solution.join('');
  return (
    <Modal
      open={open}
      wide
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          {won ? (
            <PartyPopper className="size-5" aria-hidden="true" />
          ) : (
            <Skull className="size-5" aria-hidden="true" />
          )}
          {won ? 'Vault cracked!' : 'The vault stays shut'}
        </span>
      }
      footer={
        <>
          <Button onClick={onClose}>Review board</Button>
          <Button variant="primary" onClick={onNewGame}>
            New game
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Your guess" value={finalGuess?.join('') ?? '—'} />
          <Stat label="Secret code" value={solution} />
          <Stat label="Your score" value={`${score.rounds}R · ${score.questions}Q`} />
          <Stat
            label="Machine par"
            value={puzzle.par ? `${puzzle.par.rounds}R · ${puzzle.par.questions}Q` : '…'}
          />
        </dl>
        {won && puzzle.par && (
          <p className="flex items-center gap-2 rounded-lg bg-navy p-3 text-sm text-white">
            <Bot className="size-5 text-led" aria-hidden="true" />
            {beatsPar(score, puzzle.par)
              ? 'You beat the Machine — fewer rounds, or as many rounds with no more questions.'
              : 'The Machine was faster this time.'}
          </p>
        )}
        <section>
          <h3 className="mb-2 font-semibold">Every verifier's hidden rule</h3>
          <ul className="flex flex-col gap-2">
            {puzzle.verifiers.map((verifier) => {
              const criterion = getCriterion(verifier.activeCriterionId);
              const card = verifier.cardIds.map(getCard).find((c) => c.criteria.includes(criterion));
              return (
                <li
                  key={verifier.label}
                  className="flex items-start gap-3 rounded-lg border border-navy/10 bg-white p-2.5"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand font-mono font-bold text-white">
                    {verifier.label}
                  </span>
                  <div className="text-sm">
                    <p className="font-semibold">
                      <ShapeText text={criterion.shortLabel} />{' '}
                      <span className="font-normal text-navy/60">— {criterion.description}</span>
                    </p>
                    <p className="text-xs text-navy/60">
                      Card #{card?.id} <ShapeText text={card?.title ?? ''} named /> · {solution} passes ✓
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </Modal>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-navy p-3 text-center">
      <dt className="text-[11px] tracking-wider text-white/60 uppercase">{label}</dt>
      <dd className="font-mono text-xl font-bold text-led">{value}</dd>
    </div>
  );
}
