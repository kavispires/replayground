import clsx from 'clsx';
import type { CSSProperties, ReactNode } from 'react';

interface CardProps {
  title?: ReactNode;
  extra?: ReactNode;
  size?: 'default' | 'small';
  bordered?: boolean;
  className?: string;
  headClassName?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

export function Card({
  title,
  extra,
  size = 'default',
  bordered = true,
  className,
  headClassName,
  style,
  children,
}: CardProps) {
  const small = size === 'small';

  return (
    <div
      className={clsx(
        'rounded-lg bg-white text-sm text-black/88 shadow-[0_2px_8px_rgba(0,0,0,0.1)]',
        bordered && 'border border-[#f0f0f0]',
        className,
      )}
      style={style}
    >
      {(title || extra) && (
        <div
          className={clsx(
            'flex items-center gap-2 rounded-t-lg border-b border-[#f0f0f0] font-semibold',
            small ? 'min-h-[38px] px-3 text-sm' : 'min-h-14 px-6 text-base',
            headClassName,
          )}
        >
          <div className="min-w-0 flex-1 truncate">{title}</div>
          {extra && <div className="font-normal">{extra}</div>}
        </div>
      )}
      <div className={small ? 'p-3' : 'p-6'}>{children}</div>
    </div>
  );
}
