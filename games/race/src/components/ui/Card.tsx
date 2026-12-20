import clsx from 'clsx';
import type { CSSProperties, ReactNode } from 'react';

export function Card({
  title,
  size = 'default',
  hoverable,
  onClick,
  className,
  style,
  children,
}: {
  title?: ReactNode;
  size?: 'default' | 'small';
  hoverable?: boolean;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const small = size === 'small';
  const interactive = !!onClick;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: role/keyboard handling is added below when clickable
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={clsx(
        'rounded-lg border border-[#f0f0f0] bg-white text-sm text-black/88',
        hoverable &&
          'cursor-pointer transition-shadow duration-200 hover:shadow-[0_1px_2px_-2px_rgba(0,0,0,0.16),0_3px_6px_0_rgba(0,0,0,0.12),0_5px_12px_4px_rgba(0,0,0,0.09)]',
        className,
      )}
      style={style}
    >
      {title !== undefined && (
        <div
          className={clsx(
            'flex items-center border-b border-[#f0f0f0] font-semibold',
            small ? 'min-h-[38px] px-3' : 'min-h-14 px-6 text-base',
          )}
        >
          <div className="flex-1 truncate">{title}</div>
        </div>
      )}
      <div className={small ? 'p-3' : 'p-6'}>{children}</div>
    </div>
  );
}
