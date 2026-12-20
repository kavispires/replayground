import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair } from 'lucide-react';
import type { PointerEvent, ReactNode } from 'react';
import type { Control, GameController } from './gameController';

interface PadButtonProps {
  control: Control;
  controller: GameController;
  label: string;
  className: string;
  onPress: () => void;
  children: ReactNode;
}

function PadButton({ control, controller, label, className, onPress, children }: PadButtonProps) {
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    onPress();
    controller.setTouch(control, true);
  };
  const up = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    controller.setTouch(control, false);
  };
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(event) => event.preventDefault()}
      className={`flex touch-none items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white backdrop-blur-sm select-none active:bg-white/25 ${className}`}
    >
      {children}
    </button>
  );
}

interface Props {
  controller: GameController;
  onPress: () => void;
  /** Landscape phones float the pads over the screen edges instead of stacking them below. */
  overlay: boolean;
}

/** On-screen D-pad (Up/Down for ladders) and a Fire button, driven by pointer events. */
export function TouchControls({ controller, onPress, overlay }: Props) {
  const pads: [Control, string, string, ReactNode][] = [
    ['up', 'Up', '[grid-area:up]', <ArrowUp key="up" className="size-6" />],
    ['left', 'Left', '[grid-area:left]', <ArrowLeft key="left" className="size-7" />],
    ['down', 'Down', '[grid-area:down]', <ArrowDown key="down" className="size-6" />],
    ['right', 'Right', '[grid-area:right]', <ArrowRight key="right" className="size-7" />],
  ];
  const pad = (
    <div
      className="grid grid-cols-3 grid-rows-2 gap-1.5"
      style={{ gridTemplateAreas: '". up ." "left down right"' }}
    >
      {pads.map(([control, label, area, icon]) => (
        <PadButton
          key={control}
          control={control}
          controller={controller}
          label={label}
          onPress={onPress}
          className={`size-14 ${area}`}
        >
          {icon}
        </PadButton>
      ))}
    </div>
  );
  const fire = (
    <PadButton
      control="fire"
      controller={controller}
      label="Fire"
      onPress={onPress}
      className="size-24 rounded-full border-pop/60 bg-pop/35 font-black tracking-widest active:bg-pop/60"
    >
      <span className="flex flex-col items-center text-xs">
        <Crosshair className="mb-0.5 size-7" aria-hidden="true" />
        FIRE
      </span>
    </PadButton>
  );
  if (overlay) {
    return (
      <>
        <div className="pointer-events-auto fixed bottom-3 left-3 z-20 opacity-80">{pad}</div>
        <div className="pointer-events-auto fixed right-4 bottom-4 z-20 opacity-80">{fire}</div>
      </>
    );
  }
  return (
    <div className="flex w-full items-center justify-between px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {pad}
      {fire}
    </div>
  );
}
