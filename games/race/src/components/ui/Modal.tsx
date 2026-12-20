import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Blocking modal dialog (no close button, no mask-click dismissal), rendered into a portal. */
export function Modal({ title, children }: { title: ReactNode; children: ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-[1000] overflow-auto bg-black/45">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="race-modal-title"
        className="relative mx-auto my-[100px] w-[520px] max-w-[calc(100vw-32px)] rounded-lg bg-white px-6 py-5 text-left text-sm leading-[1.5715] text-black/88 shadow-[0_6px_16px_0_rgba(0,0,0,0.08),0_3px_6px_-4px_rgba(0,0,0,0.12),0_9px_28px_8px_rgba(0,0,0,0.05)]"
      >
        <div id="race-modal-title" className="mb-2 text-base leading-normal font-semibold">
          {title}
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
