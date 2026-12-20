import {
  Children,
  cloneElement,
  type FocusEvent,
  isValidElement,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

interface TriggerProps {
  onMouseEnter?: (e: MouseEvent<HTMLElement>) => void;
  onMouseLeave?: (e: MouseEvent<HTMLElement>) => void;
  onFocus?: (e: FocusEvent<HTMLElement>) => void;
  onBlur?: (e: FocusEvent<HTMLElement>) => void;
}

interface Placement {
  x: number;
  y: number;
  below: boolean;
}

/** Leaves room for a few lines of tooltip text before flipping the bubble below its trigger. */
const FLIP_THRESHOLD_PX = 90;

/**
 * Hover tooltip rendered into a portal, so it isn't clipped by `overflow: hidden` parents
 * (e.g. the race track). The single child element receives the hover/focus handlers.
 */
export function Tooltip({
  title,
  mouseEnterDelay = 0.1,
  children,
}: {
  title: ReactNode;
  mouseEnterDelay?: number;
  children: ReactElement<TriggerProps>;
}) {
  const [placement, setPlacement] = useState<Placement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const child = Children.only(children);
  if (!isValidElement(child) || !title) return child;

  const show = (el: HTMLElement) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const rect = el.getBoundingClientRect();
      const below = rect.top < FLIP_THRESHOLD_PX;
      setPlacement({ x: rect.left + rect.width / 2, y: below ? rect.bottom : rect.top, below });
    }, mouseEnterDelay * 1000);
  };
  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    setPlacement(null);
  };

  return (
    <>
      {cloneElement(child, {
        onMouseEnter: (e: MouseEvent<HTMLElement>) => {
          child.props.onMouseEnter?.(e);
          show(e.currentTarget);
        },
        onMouseLeave: (e: MouseEvent<HTMLElement>) => {
          child.props.onMouseLeave?.(e);
          hide();
        },
        onFocus: (e: FocusEvent<HTMLElement>) => {
          child.props.onFocus?.(e);
          show(e.currentTarget);
        },
        onBlur: (e: FocusEvent<HTMLElement>) => {
          child.props.onBlur?.(e);
          hide();
        },
      })}
      {placement &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-[1100] max-w-[250px] rounded-md bg-[#262626] px-2 py-1.5 text-left text-sm leading-[1.5715] text-white shadow-lg"
            style={{
              left: placement.x,
              top: placement.below ? placement.y + 8 : placement.y - 8,
              transform: `translate(-50%, ${placement.below ? '0' : '-100%'})`,
            }}
          >
            {title}
            <span
              className="absolute left-1/2 size-2 -translate-x-1/2 rotate-45 bg-[#262626]"
              style={placement.below ? { top: -4 } : { bottom: -4 }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}
