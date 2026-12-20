import type { ReactNode } from 'react';

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-[22px] items-center whitespace-nowrap rounded-md bg-tag px-[7px] text-xs/5 text-ink-soft">
      {children}
    </span>
  );
}
