import clsx from 'clsx';
import type { ReactNode } from 'react';

export type TagColor =
  'default' | 'blue' | 'green' | 'gold' | 'orange' | 'red' | 'purple' | 'yellow' | 'success' | 'error';

const TAG_COLOR_CLASSES: Record<TagColor, string> = {
  default: 'bg-[#fafafa] text-black/88 border-[#d9d9d9]',
  blue: 'bg-[#e6f4ff] text-[#0958d9] border-[#e6f4ff]',
  green: 'bg-[#f6ffed] text-[#389e0d] border-[#f6ffed]',
  gold: 'bg-[#fffbe6] text-[#d48806] border-[#fffbe6]',
  orange: 'bg-[#fff7e6] text-[#d46b08] border-[#fff7e6]',
  red: 'bg-[#fff1f0] text-[#cf1322] border-[#fff1f0]',
  purple: 'bg-[#f9f0ff] text-[#531dab] border-[#f9f0ff]',
  yellow: 'bg-[#feffe6] text-[#d4b106] border-[#feffe6]',
  success: 'bg-[#f6ffed] text-[#52c41a] border-[#b7eb8f]',
  error: 'bg-[#fff2f0] text-[#ff4d4f] border-[#ffccc7]',
};

interface TagProps {
  color?: TagColor;
  className?: string;
  children: ReactNode;
}

export function Tag({ color = 'default', className, children }: TagProps) {
  return (
    <span
      className={clsx(
        'inline-block whitespace-nowrap rounded border px-3 py-1 text-xs leading-5',
        TAG_COLOR_CLASSES[color],
        className,
      )}
    >
      {children}
    </span>
  );
}
