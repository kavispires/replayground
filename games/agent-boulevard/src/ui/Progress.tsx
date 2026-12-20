import clsx from 'clsx';
import { CircleX } from 'lucide-react';

export function Progress({
  percent,
  status = 'normal',
  label,
}: {
  percent: number;
  status?: 'normal' | 'active' | 'exception';
  label: string;
}) {
  const value = Math.min(100, Math.max(0, percent));
  return (
    <div className="flex items-center gap-2 text-sm">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="h-2 flex-1 overflow-hidden rounded-full bg-ink/12"
      >
        <div
          className={clsx(
            'h-full rounded-full transition-[width] duration-300',
            status === 'exception' ? 'bg-[#dc4446]' : 'bg-primary',
            status === 'active' && 'progress-active',
          )}
          style={{ width: `${value}%` }}
        />
      </div>
      {status === 'exception' ? (
        <CircleX aria-hidden="true" className="size-4 text-[#dc4446]" />
      ) : (
        <span className="w-10 text-right text-ink-soft">{value}%</span>
      )}
    </div>
  );
}
