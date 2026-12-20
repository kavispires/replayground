import clsx from 'clsx';
import type { ReactNode } from 'react';

/** Vertical form field: label on top, control, then optional helper text. */
export function Field({
  label,
  htmlFor,
  extra,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mb-6 text-sm">
      <label htmlFor={htmlFor} className="mb-2 block text-left leading-[1.5715] text-black/88">
        {label}
      </label>
      {children}
      {extra && <div className="mt-0.5 leading-[1.5715] text-black/45">{extra}</div>}
    </div>
  );
}

export const inputClasses =
  'block w-full rounded-md border border-[#d9d9d9] bg-white px-[11px] py-1 text-sm leading-[1.5715] text-black/88 transition-colors hover:border-[#4096ff] focus:border-[#1677ff] focus:shadow-[0_0_0_2px_rgba(5,145,255,0.1)] focus:outline-none';

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex rounded-md bg-[#f5f5f5] p-0.5 text-sm text-black/65"
    >
      {options.map((opt) => {
        const selected = opt === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: segmented control styled as a pill row
          <button
            key={String(opt)}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt)}
            className={clsx(
              'min-h-7 cursor-pointer rounded px-3 leading-7 transition-colors',
              selected
                ? 'bg-white text-black/88 shadow-[0_1px_2px_0_rgba(0,0,0,0.03),0_1px_6px_-1px_rgba(0,0,0,0.02),0_2px_4px_0_rgba(0,0,0,0.02)]'
                : 'hover:bg-black/6 hover:text-black/88',
            )}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}
