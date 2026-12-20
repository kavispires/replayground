import { create } from 'zustand';

export type ToastType = 'success' | 'info' | 'error';

export interface ToastItem {
  id: number;
  type: ToastType;
  content: string;
}

const TOAST_DURATION_MS = 3000;

export const useToastStore = create<{ toasts: ToastItem[] }>(() => ({ toasts: [] }));

let nextToastId = 0;

function showToast(type: ToastType, content: string): void {
  nextToastId += 1;
  const id = nextToastId;
  useToastStore.setState((state) => ({ toasts: [...state.toasts, { id, type, content }] }));
  setTimeout(() => {
    useToastStore.setState((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  }, TOAST_DURATION_MS);
}

/** Lightweight replacement for antd's static `message` API. */
export const message = {
  success: (content: string) => showToast('success', content),
  info: (content: string) => showToast('info', content),
  error: (content: string) => showToast('error', content),
};
