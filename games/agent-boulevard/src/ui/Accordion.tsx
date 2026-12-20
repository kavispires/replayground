import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

export interface AccordionItem {
  key: string;
  label: ReactNode;
  children: ReactNode;
}

/** Independently expandable panels; collapsed content is not rendered. */
export function Accordion({ items, className }: { items: AccordionItem[]; className?: string }) {
  const id = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return (
    <div
      className={clsx('overflow-hidden rounded-xl border border-line bg-ink/4 text-sm/[1.5715]', className)}
    >
      {items.map((item, index) => {
        const expanded = open.has(item.key);
        return (
          <div key={item.key} className={clsx('accordion-item', index > 0 && 'border-t border-line')}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={`${id}-${item.key}`}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left text-ink-soft focus-visible:outline-offset-[-3px]"
              onClick={() => toggle(item.key)}
            >
              <ChevronRight
                aria-hidden="true"
                className={clsx('size-3 shrink-0 transition-transform duration-200', expanded && 'rotate-90')}
              />
              {item.label}
            </button>
            {expanded && (
              <div id={`${id}-${item.key}`} className="border-t border-line bg-field p-4 text-ink-soft">
                {item.children}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
