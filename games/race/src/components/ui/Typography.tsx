import clsx from 'clsx';
import type { CSSProperties, ReactNode } from 'react';

const TITLE_CLASSES = {
  2: 'mt-0 text-[30px] leading-[1.35]',
  // Matches the browser-default top margin antd headings kept.
  3: 'mt-[1em] text-2xl leading-[1.35]',
  4: 'text-xl leading-[1.4]',
} as const;

export function Title({
  level = 2,
  className,
  style,
  children,
}: {
  level?: 2 | 3 | 4;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const Heading = `h${level}` as const;
  return (
    <Heading
      className={clsx('mb-2 font-semibold tracking-normal text-black/88', TITLE_CLASSES[level], className)}
      style={style}
    >
      {children}
    </Heading>
  );
}

export function Paragraph({
  secondary,
  className,
  style,
  children,
}: {
  secondary?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <p
      className={clsx(
        'mb-4 text-sm leading-[1.5715]',
        secondary ? 'text-black/45' : 'text-black/88',
        className,
      )}
      style={style}
    >
      {children}
    </p>
  );
}

/** Inline flex row with antd-like spacing between children. */
export function Space({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('inline-flex flex-wrap items-center gap-2', className)}>{children}</div>;
}
