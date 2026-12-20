import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { type InputHTMLAttributes, type SelectHTMLAttributes, useState } from 'react';

export const fieldClass =
  'ui-field h-11 w-full min-w-0 rounded-control border border-line bg-field px-[11px] text-sm/[22px] text-ink-soft transition-colors duration-200 placeholder:text-ink-muted enabled:hover:border-primary-hover focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:bg-ink/8 disabled:text-ink/25';

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="text" className={clsx(fieldClass, className)} {...rest} />;
}

type SelectProps<T extends string> = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  value: T;
  options: { value: T; label?: string }[];
  onChange: (value: T) => void;
};

export function Select<T extends string>({ value, options, onChange, className, ...rest }: SelectProps<T>) {
  return (
    <span className="relative block w-full min-w-0">
      <select
        className={clsx(fieldClass, 'cursor-pointer appearance-none pr-8', className)}
        value={value}
        onChange={(event) => {
          const next = options.find((option) => option.value === event.target.value);
          if (next) onChange(next.value);
        }}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label ?? option.value}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-[11px] size-3.5 -translate-y-1/2 text-ink-muted"
      />
    </span>
  );
}

type NumberInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max'> & {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
};

/** Whole-number input that clamps to its range on blur; an empty field reports 0. */
export function NumberInput({ value, min, max, onChange, className, onBlur, ...rest }: NumberInputProps) {
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(String(value));
  }
  const emit = (next: number) => {
    setShown(next);
    onChange(next);
  };
  return (
    <input
      type="number"
      inputMode="numeric"
      step={1}
      min={min}
      max={max}
      className={clsx(
        fieldClass,
        '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
        className,
      )}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const parsed = Number(event.target.value);
        if (event.target.value.trim() === '') emit(0);
        else if (Number.isFinite(parsed)) emit(Math.round(parsed));
      }}
      onBlur={(event) => {
        if (text.trim() !== '') {
          const clamped = Math.min(max, Math.max(min, Math.round(Number(text) || 0)));
          setText(String(clamped));
          emit(clamped);
        }
        onBlur?.(event);
      }}
      {...rest}
    />
  );
}

export function RadioGroup<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      {options.map((option) => (
        <label
          key={option.value}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink-soft"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-line bg-field transition-shadow checked:border-primary checked:bg-white checked:shadow-[inset_0_0_0_4px_var(--color-primary)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
