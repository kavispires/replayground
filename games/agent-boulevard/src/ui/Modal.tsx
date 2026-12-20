import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

const focusable =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  title,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-1000 overflow-y-auto">
      <div className="modal-fade fixed inset-0 bg-black/45" aria-hidden="true" onClick={() => onClose()} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="modal-zoom relative mx-auto mt-[100px] mb-6 w-[520px] max-w-[calc(100vw-16px)] rounded-xl bg-overlay px-6 py-5 font-sans text-sm/[1.5715] text-ink-soft shadow-[0_6px_16px_rgb(0_0_0/0.32),0_9px_28px_8px_rgb(0_0_0/0.2)] outline-none sm:max-w-[calc(100vw-32px)]"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
            return;
          }
          if (event.key !== 'Tab') return;
          const nodes = [...(panelRef.current?.querySelectorAll<HTMLElement>(focusable) ?? [])];
          if (!nodes.length) return;
          const first = nodes[0];
          const last = nodes[nodes.length - 1];
          if (
            event.shiftKey &&
            (document.activeElement === first || document.activeElement === panelRef.current)
          ) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <button
          type="button"
          aria-label="Close"
          className="absolute top-2.5 right-3 grid size-11 cursor-pointer place-items-center rounded-md text-ink-muted transition-colors hover:bg-ink/8 hover:text-ink"
          onClick={() => onClose()}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
        <div id={titleId} className="mb-2 pr-10 text-base/6 font-semibold">
          {title}
        </div>
        <div>{children}</div>
        {footer && <div className="mt-3 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
