import { Inbox } from 'lucide-react';

export function Empty({ description }: { description: string }) {
  return (
    <div className="mx-2 my-8 flex flex-col items-center gap-2 text-center text-sm/[1.5715] text-ink-muted">
      <Inbox aria-hidden="true" className="size-12 text-line" strokeWidth={1.5} />
      <p className="mb-0">{description}</p>
    </div>
  );
}
