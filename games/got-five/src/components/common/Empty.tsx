import clsx from 'clsx';
import { Inbox } from 'lucide-react';

interface EmptyProps {
  description: string;
  className?: string;
}

export function Empty({ description, className }: EmptyProps) {
  return (
    <div
      className={clsx('flex flex-col items-center gap-2 py-4 text-center text-sm text-black/25', className)}
    >
      <Inbox size={40} strokeWidth={1.25} aria-hidden="true" />
      <span>{description}</span>
    </div>
  );
}
