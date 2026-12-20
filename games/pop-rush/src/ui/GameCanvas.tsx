import { type ReactNode, useEffect, useRef } from 'react';
import type { SoundEngine } from '../audio/soundEngine';
import { toHudSnapshot } from '../engine/simulation';
import type { GameEvent, HudSnapshot } from '../engine/types';
import { CanvasRenderer, VIEW_HEIGHT, VIEW_WIDTH } from '../renderer/canvasRenderer';
import type { GameController } from './gameController';

interface Props {
  controller: GameController;
  sound: SoundEngine;
  onHud: (hud: HudSnapshot) => void;
  onEvents: (events: GameEvent[]) => void;
  /** Overlays positioned over the canvas. */
  children?: ReactNode;
  /** Rendered under the canvas at the same width (the HUD). */
  footer?: ReactNode;
}

const sameHud = (a: HudSnapshot | null, b: HudSnapshot) =>
  !!a && (Object.keys(b) as (keyof HudSnapshot)[]).every((key) => a[key] === b[key]);

/** Owns the requestAnimationFrame loop, keyboard listeners and canvas sizing for one session. */
export function GameCanvas({ controller, sound, onHud, onEvents, children, footer }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onHud, onEvents });
  callbacks.current = { onHud, onEvents };

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = frameRef.current;
    if (!canvas || !frame) return;
    const renderer = new CanvasRenderer(canvas);
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    renderer.reducedMotion = motionQuery.matches;
    const onMotion = () => {
      renderer.reducedMotion = motionQuery.matches;
    };
    motionQuery.addEventListener('change', onMotion);

    let lastSize = '';
    const resize = () => {
      const box = frame.getBoundingClientRect();
      const footerHeight = footerRef.current ? footerRef.current.offsetHeight + 8 : 0;
      const height = Math.max(60, box.height - footerHeight);
      const width = Math.floor(Math.max(120, Math.min(box.width, (height * VIEW_WIDTH) / VIEW_HEIGHT)));
      const size = `${width}:${window.devicePixelRatio}`;
      if (size === lastSize) return;
      lastSize = size;
      if (columnRef.current) columnRef.current.style.width = `${width}px`;
      renderer.resize(width, Math.floor((width * VIEW_HEIGHT) / VIEW_WIDTH), window.devicePixelRatio || 1);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    if (footerRef.current) observer.observe(footerRef.current);
    resize();

    let lastHud: HudSnapshot | null = null;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const alpha = controller.advance(dt);
      const events = controller.drainEvents();
      if (events.length) {
        renderer.handleEvents(events);
        sound.play(events);
        callbacks.current.onEvents(events);
      }
      renderer.render(controller.state, alpha, Math.min(dt, 0.1));
      const hud = toHudSnapshot(controller.state);
      if (!sameHud(lastHud, hud)) {
        lastHud = hud;
        callbacks.current.onHud(hud);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as HTMLElement | null)?.closest('button, input, select, textarea, a')) {
        if (event.code === 'Space' || event.code === 'Enter') return;
      }
      sound.unlock();
      if (controller.keyDown(event.code, event.repeat)) event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => controller.keyUp(event.code);
    const onHidden = () => {
      if (document.hidden) controller.pause();
    };
    const onBlur = () => controller.releaseAll();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onHidden);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      motionQuery.removeEventListener('change', onMotion);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [controller, sound]);

  return (
    <div
      ref={frameRef}
      className="flex min-h-0 w-full flex-1 flex-col items-center justify-start pt-2 md:justify-center md:pt-0"
    >
      <div ref={columnRef} className="flex max-w-full flex-col gap-2">
        <div className="relative">
          <canvas
            ref={canvasRef}
            className="block rounded-xl shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] ring-1 ring-white/10"
            role="img"
            aria-label="Pop Rush arena"
          />
          {children}
        </div>
        <div ref={footerRef}>{footer}</div>
      </div>
    </div>
  );
}
