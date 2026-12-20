import { CircleCheck, CircleX, Info } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { type ToastType, useToastStore } from './toast';

const TOAST_ICONS: Record<ToastType, ReactNode> = {
  success: <CircleCheck size={16} className="text-[#52c41a]" aria-hidden="true" />,
  info: <Info size={16} className="text-[#1677ff]" aria-hidden="true" />,
  error: <CircleX size={16} className="text-[#ff4d4f]" aria-hidden="true" />,
};

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-2 z-1010 flex flex-col items-center gap-2"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.output
            key={toast.id}
            layout
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-black/88 text-sm shadow-[0_6px_16px_0_rgba(0,0,0,0.08),0_3px_6px_-4px_rgba(0,0,0,0.12),0_9px_28px_8px_rgba(0,0,0,0.05)]"
          >
            {TOAST_ICONS[toast.type]}
            <span>{toast.content}</span>
          </motion.output>
        ))}
      </AnimatePresence>
    </div>
  );
}
