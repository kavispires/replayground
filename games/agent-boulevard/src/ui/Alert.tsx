import clsx from 'clsx';
import { CircleCheck, CircleX, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

type AlertType = 'info' | 'success' | 'warning' | 'error';

const tones: Record<AlertType, { box: string; icon: string; Icon: typeof Info }> = {
  info: { box: 'border-[#15325b] bg-[#111a2c]', icon: 'text-[#3c89e8]', Icon: Info },
  success: { box: 'border-[#274916] bg-[#162312]', icon: 'text-[#49aa19]', Icon: CircleCheck },
  warning: { box: 'border-[#594214] bg-[#2b2111]', icon: 'text-[#d89614]', Icon: TriangleAlert },
  error: { box: 'border-[#5b2526] bg-[#2c1618]', icon: 'text-[#dc4446]', Icon: CircleX },
};

export function Alert({
  type = 'info',
  title,
  description,
  action,
  showIcon = false,
  className,
}: {
  type?: AlertType;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  showIcon?: boolean;
  className?: string;
}) {
  const tone = tones[type];
  return (
    <div
      role="alert"
      className={clsx(
        'ui-alert flex items-start gap-3 rounded-xl border text-sm/[1.5715] text-ink-soft',
        description ? 'px-6 py-5' : 'items-center px-3 py-2',
        tone.box,
        className,
      )}
    >
      {showIcon && (
        <tone.Icon
          aria-hidden="true"
          className={clsx('shrink-0', description ? 'size-6' : 'size-4', tone.icon)}
        />
      )}
      <div className="min-w-0 flex-1">
        <div className={clsx(description && 'mb-2 text-base/[1.5714]')}>{title}</div>
        {description && <div>{description}</div>}
      </div>
      {action && <div className="ms-2 flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}
