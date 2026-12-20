import clsx from 'clsx';
import type { ReactNode } from 'react';

export type TagColor = 'default' | 'blue' | 'purple' | 'orange' | 'gold' | 'red' | 'volcano' | 'green';

const COLOR_CLASSES: Record<TagColor, string> = {
  default: 'border-[#d9d9d9] bg-[#fafafa] text-black/88',
  blue: 'border-[#91caff] bg-[#e6f4ff] text-[#0958d9]',
  purple: 'border-[#d3adf7] bg-[#f9f0ff] text-[#531dab]',
  orange: 'border-[#ffd591] bg-[#fff7e6] text-[#d46b08]',
  gold: 'border-[#ffe58f] bg-[#fffbe6] text-[#d48806]',
  red: 'border-[#ffa39e] bg-[#fff1f0] text-[#cf1322]',
  volcano: 'border-[#ffbb96] bg-[#fff2e8] text-[#d4380d]',
  green: 'border-[#b7eb8f] bg-[#f6ffed] text-[#389e0d]',
};

export function Tag({
  color = 'default',
  className,
  children,
}: {
  color?: TagColor;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={clsx(
        'tag me-2 inline-block rounded border border-transparent px-[7px] align-middle text-xs leading-5 font-normal whitespace-nowrap',
        COLOR_CLASSES[color],
        className,
      )}
    >
      {children}
    </span>
  );
}
