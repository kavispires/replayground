import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white shadow-sm hover:bg-brand-dark disabled:bg-brand/40',
  secondary: 'border border-navy/20 bg-white text-navy hover:bg-navy/5 disabled:text-navy/40',
  danger: 'bg-orange-600 text-white hover:bg-orange-700 disabled:bg-orange-600/40',
  ghost: 'text-white/90 hover:bg-white/10 disabled:text-white/40',
};

export function Button({
  variant = 'secondary',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
