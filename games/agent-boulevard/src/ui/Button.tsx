import clsx from 'clsx';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary';
  icon?: ReactNode;
};

export function Button({
  variant = 'default',
  icon,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        'ui-button inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control border px-[15px] text-sm/[22px] transition-colors duration-200',
        variant === 'primary'
          ? 'border-transparent bg-primary text-white shadow-[0_2px_0_rgb(255_206_92/0.14)] enabled:hover:bg-primary-hover'
          : 'border-line bg-field text-ink-soft shadow-[0_2px_0_rgb(237_236_228/0.04)] enabled:hover:border-primary-hover enabled:hover:text-primary-hover',
        'disabled:cursor-not-allowed disabled:border-line disabled:bg-ink/8 disabled:text-ink/25 disabled:shadow-none',
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
