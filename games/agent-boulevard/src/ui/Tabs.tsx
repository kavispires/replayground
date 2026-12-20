import clsx from 'clsx';
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react';

export interface TabItem {
  key: string;
  label: ReactNode;
  children: ReactNode;
}

/** Accessible tabs that render only the active panel. */
export function Tabs({ items }: { items: TabItem[] }) {
  const id = useId();
  const [active, setActive] = useState(items[0]?.key);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const current = items.find((item) => item.key === active) ?? items[0];
  const move = (event: KeyboardEvent, index: number) => {
    const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: items.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const next = items[(target + items.length) % items.length];
    setActive(next.key);
    tabRefs.current.get(next.key)?.focus();
  };
  return (
    <div>
      <div role="tablist" className="mb-4 flex gap-8 border-b border-divider">
        {items.map((item, index) => {
          const selected = item.key === current?.key;
          return (
            <button
              key={item.key}
              ref={(node) => {
                if (node) tabRefs.current.set(item.key, node);
                else tabRefs.current.delete(item.key);
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${item.key}`}
              aria-selected={selected}
              aria-controls={`${id}-panel-${item.key}`}
              tabIndex={selected ? 0 : -1}
              className={clsx(
                'relative -mb-px inline-flex cursor-pointer items-center gap-1.5 py-3 text-sm/[22px] transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:transition-colors',
                selected ? 'text-primary after:bg-primary' : 'text-ink-soft hover:text-primary-hover',
              )}
              onClick={() => setActive(item.key)}
              onKeyDown={(event) => move(event, index)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {current && (
        <div
          role="tabpanel"
          className="flow-root"
          id={`${id}-panel-${current.key}`}
          aria-labelledby={`${id}-tab-${current.key}`}
        >
          {current.children}
        </div>
      )}
    </div>
  );
}
