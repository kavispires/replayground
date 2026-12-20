import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  content: ReactNode;
  okText?: string;
  cancelText?: string;
  danger?: boolean;
  onOk: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  content,
  okText = 'OK',
  cancelText = 'Cancel',
  danger = false,
  onOk,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onCancel} width={416} closable={false} maskClosable={false}>
      <div className="flex gap-3">
        <CircleAlert className="mt-0.5 shrink-0 text-[#faad14]" size={22} aria-hidden="true" />
        <div>
          <h3 className="mb-2 font-semibold text-base text-black/88 leading-6">{title}</h3>
          <p className="leading-[1.5714]">{content}</p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button onClick={onCancel}>{cancelText}</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onOk} autoFocus>
          {okText}
        </Button>
      </div>
    </Modal>
  );
}
