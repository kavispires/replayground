import clsx from 'clsx';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  footer?: ReactNode;
  width?: number;
  closable?: boolean;
  maskClosable?: boolean;
  className?: string;
  children?: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  footer,
  width = 520,
  closable = true,
  maskClosable = true,
  className,
  children,
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-1000 overflow-y-auto [color-scheme:light]">
          <motion.button
            type="button"
            aria-label="Close dialog"
            tabIndex={-1}
            className="fixed inset-0 cursor-default bg-black/45"
            onClick={maskClosable ? onClose : undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            className={clsx(
              'relative mx-auto my-[100px] max-w-[calc(100vw-32px)] rounded-lg bg-white px-6 py-5 text-left text-sm text-black/88 shadow-[0_6px_16px_0_rgba(0,0,0,0.08),0_3px_6px_-4px_rgba(0,0,0,0.12),0_9px_28px_8px_rgba(0,0,0,0.05)]',
              className,
            )}
            style={{ width }}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.2 }}
          >
            {closable && (
              <button
                type="button"
                aria-label="Close"
                className="absolute top-4 right-4 flex size-8 cursor-pointer items-center justify-center rounded-md text-black/45 transition-colors hover:bg-black/6 hover:text-black/88"
                onClick={onClose}
              >
                <X size={18} />
              </button>
            )}
            {title && (
              <h3 id={titleId} className="mb-2 pr-8 font-semibold text-base text-black/88 leading-6">
                {title}
              </h3>
            )}
            {children}
            {footer && <div className="mt-3 flex justify-end gap-2">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
