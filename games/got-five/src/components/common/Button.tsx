import clsx from 'clsx';
import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'default' | 'text' | 'danger' | 'danger-ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'middle' | 'large';
  block?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'border-transparent bg-linear-135 from-[#667eea] to-[#764ba2] text-white shadow-[0_2px_0_rgba(5,145,255,0.1)] enabled:hover:from-[#764ba2] enabled:hover:to-[#667eea]',
  default:
    'border-[#d9d9d9] bg-white text-black/88 shadow-[0_2px_0_rgba(0,0,0,0.02)] enabled:hover:border-[#1890ff] enabled:hover:text-[#1890ff]',
  text: 'border-transparent bg-transparent text-black/88 enabled:hover:bg-black/6',
  danger:
    'border-[#ff4d4f] bg-white text-[#ff4d4f] enabled:hover:border-[#ff7875] enabled:hover:text-[#ff7875]',
  'danger-ghost':
    'border-[#ff4d4f] bg-transparent text-[#ff4d4f] enabled:hover:border-[#ff7875] enabled:hover:text-[#ff7875]',
};

export function Button({
  variant = 'default',
  size = 'middle',
  block = false,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap border px-[15px] transition-all duration-200',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1890ff]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        size === 'large' ? 'h-10 rounded-lg text-base' : 'h-8 rounded-md text-sm',
        block && 'w-full',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
