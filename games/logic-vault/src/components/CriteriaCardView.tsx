import { Check } from 'lucide-react';
import { getCard } from '../engine/cards';
import type { NoteMark } from '../engine/types';
import { ShapeText } from './Shape';

interface Props {
  cardId: number;
  marks: Readonly<Record<string, NoteMark>>;
  markKey: (criterionId: string) => string;
  onCycle: (key: string) => void;
  /** Revealed at game end: highlights the verifier's hidden criterion. */
  activeCriterionId?: string;
  compact?: boolean;
}

const MARK_STYLES: Record<NoteMark, string> = {
  neutral: 'border-white/25 bg-white/5 text-white hover:bg-white/15',
  eliminated: 'border-white/10 bg-transparent text-white/35 line-through hover:bg-white/10',
  confirmed: 'border-brand bg-brand/25 text-white ring-1 ring-brand hover:bg-brand/35',
};

const MARK_NAMES: Record<NoteMark, string> = {
  neutral: 'unmarked',
  eliminated: 'crossed out',
  confirmed: 'marked as likely',
};

export function CriteriaCardView({ cardId, marks, markKey, onCycle, activeCriterionId, compact }: Props) {
  const card = getCard(cardId);
  return (
    <section
      aria-label={`Card ${card.id}: ${card.title}`}
      className="flex min-w-0 flex-1 flex-col gap-2 rounded-xl bg-navy p-3 text-white shadow-inner"
    >
      <header className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-led">
          <ShapeText text={card.title} named />
        </h3>
        <span className="shrink-0 font-mono text-[10px] tracking-widest text-white/45">
          #{String(card.id).padStart(2, '0')}
          {!card.mutuallyExclusive && ' · overlaps'}
        </span>
      </header>
      <ul className={`grid gap-1.5 ${compact || card.criteria.length > 4 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {card.criteria.map((criterion) => {
          const key = markKey(criterion.id);
          const mark = marks[key] ?? 'neutral';
          const revealed = activeCriterionId === criterion.id;
          return (
            <li key={criterion.id}>
              <button
                type="button"
                onClick={() => onCycle(key)}
                title={`${criterion.description} (${MARK_NAMES[mark]}; click to change)`}
                aria-label={`${criterion.description}, ${MARK_NAMES[mark]}`}
                className={`flex w-full items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-left text-sm transition ${MARK_STYLES[mark]} ${revealed ? 'outline-2 outline-offset-1 outline-led' : ''}`}
              >
                <span className="truncate">
                  <ShapeText text={criterion.shortLabel} />
                </span>
                {mark === 'confirmed' && (
                  <Check className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
