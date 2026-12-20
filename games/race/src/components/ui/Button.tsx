import clsx from 'clsx';
import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'default';
type ButtonSize = 'small' | 'middle' | 'large';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  danger?: boolean;
  block?: boolean;
  loading?: boolean;
  /** Lets long labels wrap onto several left-aligned lines (auto height). */
  multiline?: boolean;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  small: 'h-6 rounded px-[7px] text-sm',
  middle: 'h-8 rounded-md px-[15px] text-sm',
  large: 'h-10 rounded-lg px-[15px] text-base',
};

export function Button({
  variant = 'default',
  size = 'middle',
  danger,
  block,
  loading,
  multiline,
  disabled,
  className,
  children,
  type = 'button',
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onClick}
      className={clsx(
        'inline-flex cursor-pointer items-center gap-2 border transition-colors duration-200 select-none',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#91caff]',
        multiline
          ? 'h-auto justify-start rounded-md px-3 py-2 text-left text-sm whitespace-normal'
          : clsx('justify-center whitespace-nowrap', SIZE_CLASSES[size]),
        block && 'w-full',
        loading && 'pointer-events-none opacity-65',
        disabled
          ? 'cursor-not-allowed border-[#d9d9d9] bg-black/4 text-black/25'
          : variant === 'primary'
            ? clsx(
                'border-transparent text-white shadow-[0_2px_0_rgba(5,145,255,0.1)]',
                danger ? 'bg-[#ff4d4f] hover:bg-[#ff7875]' : 'bg-[#1677ff] hover:bg-[#4096ff]',
              )
            : clsx(
                'bg-white shadow-[0_2px_0_rgba(0,0,0,0.02)]',
                danger
                  ? 'border-[#ff4d4f] text-[#ff4d4f] hover:border-[#ff7875] hover:text-[#ff7875]'
                  : 'border-[#d9d9d9] text-black/88 hover:border-[#4096ff] hover:text-[#4096ff]',
              ),
        className,
      )}
      {...rest}
    >
      {loading && <LoaderCircle className="size-[1em] animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
