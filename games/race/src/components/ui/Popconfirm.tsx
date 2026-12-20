import { CircleAlert } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from './Button';

/** Small confirm bubble anchored under its trigger (right-aligned), closed by outside click or Escape. */
export function Popconfirm({
  title,
  description,
  okText = 'OK',
  cancelText = 'Cancel',
  onConfirm,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  okText?: string;
  cancelText?: string;
  onConfirm: () => void;
  /** Renders the trigger; spread the given props onto a button. */
  children: (triggerProps: { onClick: () => void; 'aria-expanded': boolean }) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <span ref={rootRef} className="relative inline-block">
      {children({ onClick: () => setOpen((o) => !o), 'aria-expanded': open })}
      {open && (
        <div
          role="alertdialog"
          aria-label={typeof title === 'string' ? title : undefined}
          className="absolute top-full right-0 z-[1050] mt-2 w-max max-w-[calc(100vw-24px)] rounded-lg bg-white px-3 py-3 text-left text-sm text-black/88 shadow-[0_6px_16px_0_rgba(0,0,0,0.08),0_3px_6px_-4px_rgba(0,0,0,0.12),0_9px_28px_8px_rgba(0,0,0,0.05)]"
        >
          <div className="mb-2 flex gap-2">
            <CircleAlert className="mt-[3px] size-3.5 shrink-0 fill-[#faad14] text-white" aria-hidden />
            <div>
              <div className="font-semibold">{title}</div>
              {description && <div className="mt-2">{description}</div>}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="small" onClick={() => setOpen(false)}>
              {cancelText}
            </Button>
            <Button
              size="small"
              variant="primary"
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              {okText}
            </Button>
          </div>
        </div>
      )}
    </span>
  );
}
