import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { MapBackdrop } from '../art/MapBackdrop';
import { ToppingGlyph } from '../art/ToppingIcon';
import { sound } from '../audio/soundEngine';
import { MAP_HEIGHT, MAP_WIDTH, TOP_BAR_HEIGHT } from '../engine/constants';
import {
  computeDayResult,
  createInitialState,
  type DaySetup,
  dispatchAction,
  drainEvents,
  stepSimulation,
  toHudSnapshot,
} from '../engine/simulation';
import { toppingName } from '../engine/toppings';
import type { DayResult, GameAction, GameEvent, GameState } from '../engine/types';
import { PRIMARY, SECONDARY } from './buttons';
import { BottomTray, TopBar } from './GameHud';
import { MapLayer, type Popup } from './MapLayer';
import { ScaledStage, svgPoint } from './ScaledStage';

interface Banner {
  text: string;
  sub?: string;
  ttl: number;
  tone: 'gold' | 'red' | 'blue' | 'green';
}

const BANNER_TONE: Record<Banner['tone'], string> = {
  gold: 'from-amber-300 to-orange-500 text-[#3f1c10]',
  red: 'from-rose-500 to-red-700 text-white',
  blue: 'from-sky-400 to-indigo-600 text-white',
  green: 'from-emerald-400 to-teal-600 text-white',
};

export interface GameStageProps {
  setup: DaySetup;
  customNames: Record<string, string>;
  muted: boolean;
  coach: boolean;
  onToggleMute: () => void;
  onFinish: (result: DayResult, outcome: 'complete' | 'failed') => void;
  onQuit: () => void;
}

const MODE_LABEL = { speed: 'Speed mode', memory: 'Memory mode', simon_says: 'Simon Says mode' } as const;

function coachHint(state: GameState): string | null {
  if (state.phase !== 'playing') return null;
  if (state.tips.length > 0 && !state.held) return 'Grab the green tip before it disappears!';
  if (state.held) return 'Drop on the matching kitchen, tap it, or press its number key.';
  if (state.orders.length > 0) return 'A customer is calling! Tap or drag their order.';
  return null;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function GameStage({
  setup,
  customNames,
  muted,
  coach,
  onToggleMute,
  onFinish,
  onQuit,
}: GameStageProps) {
  const [state] = useState(() => createInitialState(setup));
  const [, setFrame] = useState(0);
  const popups = useRef<Popup[]>([]);
  const banner = useRef<Banner | null>(null);
  const shake = useRef(0);
  const cursor = useRef<{ x: number; y: number } | null>(null);
  const orderPointer = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const finished = useRef(false);
  const nextPopupId = useRef(1);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const addPopup = useCallback((text: string, x: number, y: number, color: string, big = false) => {
    popups.current.push({ id: nextPopupId.current++, text, x, y, color, age: 0, big });
  }, []);

  const showBanner = useCallback((text: string, tone: Banner['tone'], sub?: string, ttl = 1.4) => {
    banner.current = { text, sub, tone, ttl };
  }, []);

  const handleEvents = useCallback(
    (events: GameEvent[]) => {
      if (events.length === 0) return;
      sound.play(events, state.comboCount);
      for (const event of events) {
        switch (event.type) {
          case 'delivered':
            addPopup(`+$${event.amount}`, event.x, event.y - 50, '#FDE047', event.count > 1);
            break;
          case 'wrong':
            addPopup('Wrong kitchen!', event.x, event.y - 50, '#F87171');
            shake.current = 0.3;
            break;
          case 'out_of_order':
            addPopup('Out of order!', event.x, event.y - 50, '#F87171');
            shake.current = 0.3;
            break;
          case 'hangup':
            addPopup('Hung up!', event.x, event.y - 60, '#F87171');
            shake.current = 0.2;
            break;
          case 'reported':
            addPopup(`+$${event.amount} Citizen Award`, event.x, event.y - 54, '#93C5FD', true);
            break;
          case 'arrested':
            addPopup('Busted!', event.x, event.y - 50, '#93C5FD', true);
            break;
          case 'crank':
            addPopup('Prank call! Combo lost', event.x, event.y - 50, '#F87171');
            break;
          case 'thief':
            addPopup(`Robbed! -$${event.amount}`, event.x, event.y - 50, '#F87171');
            shake.current = 0.3;
            break;
          case 'graffiti':
            addPopup('Splat!', event.x, event.y - 50, '#F472B6', true);
            break;
          case 'tip_collect':
            addPopup(`+$${event.amount}`, event.x, event.y - 20, '#86EFAC');
            break;
          case 'bag_collect':
            addPopup(`+$${event.amount}`, event.x, event.y - 20, '#FDE047');
            break;
          case 'coupon': {
            const kitchen = state.kitchens[event.kitchenIndex];
            addPopup(`Coupon! ${event.converted} switched`, kitchen.x, kitchen.y - 56, '#FDE047');
            break;
          }
          case 'special': {
            const label = {
              banker: 'Auto-tips!',
              monk: 'Time slows…',
              gossip: 'Word spreads!',
              clown: 'Scrambled!',
            }[event.archetype];
            addPopup(label, event.x, event.y - 70, '#C4B5FD', true);
            break;
          }
          case 'frenzy':
            showBanner(
              'PIZZA FRENZY!',
              'gold',
              `${toppingName(event.toppingId, event.level, customNames)} · Level ${event.level} · ×2 cash for 10s`,
              2,
            );
            break;
          case 'go':
            showBanner(
              state.mode === 'speed' ? 'Phones are ringing!' : 'Here they come!',
              'green',
              undefined,
              1,
            );
            break;
          case 'wave_start':
            if (event.index > 0) showBanner(`Wave ${event.index + 1}`, 'blue', undefined, 0.9);
            break;
          case 'recall':
            showBanner(
              'Your turn!',
              'blue',
              state.mode === 'simon_says' ? 'Send them in the same order' : 'Who ordered what?',
              1.2,
            );
            break;
          case 'blimp_start':
            showBanner('Perfect day!', 'gold', 'Grab the money bags', 1.8);
            break;
          case 'day_complete':
            showBanner('Day complete!', 'green', undefined, 3);
            break;
          case 'day_failed':
            showBanner('Out of stars!', 'red', 'The town lost faith in your hotline', 3);
            break;
          default:
            break;
        }
      }
    },
    [addPopup, showBanner, state, customNames],
  );

  const act = useCallback(
    (action: GameAction) => {
      sound.unlock();
      const accepted = dispatchAction(state, action);
      handleEvents(drainEvents(state));
      return accepted;
    },
    [state, handleEvents],
  );

  useEffect(() => {
    sound.muted = muted;
  }, [muted]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let finishTimer = 0;
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      stepSimulation(state, dt);
      handleEvents(drainEvents(state));
      for (const popup of popups.current) popup.age += dt;
      popups.current = popups.current.filter((p) => p.age < 1.2);
      if (banner.current) {
        banner.current.ttl -= dt;
        if (banner.current.ttl <= 0) banner.current = null;
      }
      shake.current = Math.max(0, shake.current - dt);
      if ((state.phase === 'complete' || state.phase === 'failed') && !finished.current) {
        finished.current = true;
        const outcome = state.phase;
        finishTimer = window.setTimeout(() => onFinishRef.current(computeDayResult(state), outcome), 1500);
      }
      setFrame((f) => (f + 1) % 1_000_000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(finishTimer);
    };
  }, [state, handleEvents]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const digit = Number.parseInt(event.key, 10);
      if (digit >= 1 && digit <= 6) act({ type: 'kitchen', index: digit - 1 });
      else if (event.key === 'p' || event.key === 'P') act({ type: 'police' });
      else if (event.key === 'Escape') act({ type: 'cancel' });
      else if (event.key === ' ') {
        event.preventDefault();
        act({ type: 'togglePause' });
      } else if (event.key === 'm' || event.key === 'M') onToggleMute();
    };
    const onHide = () => {
      if (document.hidden && (state.phase === 'playing' || state.phase === 'blimp'))
        act({ type: 'togglePause' });
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('blur', onHide);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', onHide);
    };
  }, [act, onToggleMute, state]);

  const press = (action: GameAction) => (event: ReactPointerEvent) => {
    event.stopPropagation();
    if (event.button !== 0 || !event.isPrimary) return;
    act(action);
  };

  const takeOrder = (orderId: number) => (event: ReactPointerEvent) => {
    event.stopPropagation();
    if (event.button !== 0 || !event.isPrimary || orderPointer.current !== null) return;
    const svg = svgRef.current;
    if (!svg || !act({ type: 'pickup', orderId }) || !state.held?.orderIds.includes(orderId)) return;
    try {
      svg.setPointerCapture(event.pointerId);
    } catch {
      // Without capture the release can land outside the map, so fall back to tap-to-dispatch.
      return;
    }
    orderPointer.current = event.pointerId;
    cursor.current = svgPoint(svg, event.clientX, event.clientY);
  };

  const clearOrderPointer = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (orderPointer.current !== event.pointerId) return;
    orderPointer.current = null;
    if (event.pointerType !== 'mouse') cursor.current = null;
  };

  const dropOrder = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (orderPointer.current !== event.pointerId) return;
    clearOrderPointer(event);
    // Pointer capture keeps touch and mouse releases on the map; hit-test beneath the pointer.
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-delivery-target]');
    if (!target || !event.currentTarget.contains(target)) return;
    const destination = target.getAttribute('data-delivery-target');
    if (destination === 'police') act({ type: 'police' });
    else if (destination !== null) act({ type: 'kitchen', index: Number(destination) });
  };

  const hud = toHudSnapshot(state);
  const shakeX = shake.current > 0 ? Math.sin(shake.current * 80) * 5 * shake.current * 3 : 0;
  const hint = coach ? coachHint(state) : null;
  const held = state.held;
  const heldFirst = held ? state.orders.find((o) => o.id === held.orderIds[0]) : undefined;

  return (
    <ScaledStage>
      <div className="absolute inset-0 select-none bg-[#3f1c10]">
        <TopBar
          hud={hud}
          muted={muted}
          onToggleMute={onToggleMute}
          onTogglePause={() => act({ type: 'togglePause' })}
        />
        <div
          className="absolute left-0"
          style={{ top: TOP_BAR_HEIGHT, width: MAP_WIDTH, height: MAP_HEIGHT }}
        >
          <svg
            ref={svgRef}
            width={MAP_WIDTH}
            height={MAP_HEIGHT}
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="block touch-none"
            style={{ transform: `translateX(${shakeX}px)` }}
            onPointerMove={(event) => {
              if (
                !event.isPrimary ||
                (event.pointerType !== 'mouse' && orderPointer.current !== event.pointerId)
              )
                return;
              cursor.current = svgPoint(event.currentTarget, event.clientX, event.clientY);
            }}
            onPointerUp={dropOrder}
            onPointerCancel={clearOrderPointer}
            onLostPointerCapture={clearOrderPointer}
            onContextMenu={(e) => e.preventDefault()}
            onPointerLeave={() => {
              cursor.current = null;
            }}
            onPointerDown={(event) => {
              sound.unlock();
              if (event.isPrimary && (event.button === 2 || state.held)) act({ type: 'cancel' });
            }}
            aria-label={`${state.city.name} map`}
            role="application"
          >
            <MapBackdrop city={state.city} />
            <MapLayer
              state={state}
              popups={popups.current}
              onOrder={takeOrder}
              onKitchen={(index) => press({ type: 'kitchen', index })}
              onPolice={press({ type: 'police' })}
              onTip={(id) => press({ type: 'collectTip', tipId: id })}
              onBag={(id) => press({ type: 'collectBag', bagId: id })}
            />
            {held && cursor.current && (
              <g
                transform={`translate(${cursor.current.x + 22} ${cursor.current.y + 22})`}
                pointerEvents="none"
              >
                <circle r="17" fill="#FFF7ED" stroke="#7C2D12" strokeWidth="2" />
                {held.isCriminal ? (
                  <text y="6" textAnchor="middle" fontSize="16" fontWeight="900" fill="#DC2626">
                    !
                  </text>
                ) : heldFirst?.isHidden ? (
                  <text y="7" textAnchor="middle" fontSize="18" fontWeight="900" fill="#6366F1">
                    ?
                  </text>
                ) : (
                  <ToppingGlyph id={held.toppingId} size={24} />
                )}
                {held.orderIds.length > 1 && (
                  <g transform="translate(14 -14)">
                    <circle r="9" fill="#E11D48" stroke="#fff" strokeWidth="1.5" />
                    <text y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff">
                      {held.orderIds.length}
                    </text>
                  </g>
                )}
              </g>
            )}
          </svg>

          {banner.current && (
            <div className="pointer-events-none absolute inset-x-0 top-[34%] flex justify-center">
              <div
                className={`rounded-2xl bg-gradient-to-br px-8 py-3 text-center shadow-xl shadow-black/40 ${BANNER_TONE[banner.current.tone]}`}
              >
                <div className="font-display text-[34px] font-black italic tracking-wide">
                  {banner.current.text}
                </div>
                {banner.current.sub && (
                  <div className="text-[15px] font-bold opacity-90">{banner.current.sub}</div>
                )}
              </div>
            </div>
          )}

          {state.phase === 'ready' && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30">
              <div className="text-center text-white drop-shadow-lg">
                <div className="font-display text-[20px] font-bold uppercase tracking-[0.3em] text-amber-200">
                  {MODE_LABEL[state.mode]}
                </div>
                <div className="font-display text-[64px] font-black italic leading-none">
                  Day {state.day.dayNumber}
                </div>
                <div className="mt-2 text-[16px] font-semibold">
                  {state.day.totalOrders} orders · goal ${state.day.cashGoal.toLocaleString('en-US')}
                </div>
              </div>
            </div>
          )}

          {state.phase === 'paused' && (
            <div className="absolute inset-0 grid place-items-center bg-black/55 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-4 rounded-2xl bg-[#2a120a]/90 px-10 py-8 text-amber-50">
                <div className="font-display text-[40px] font-black italic">Paused</div>
                <p className="max-w-[360px] text-center text-[14px] text-amber-100/80">
                  Keys: <b>1–6</b> kitchens · <b>P</b> police · <b>Esc</b> or right-click cancels ·{' '}
                  <b>Space</b> pause · <b>M</b> mute
                </p>
                <div className="flex gap-3">
                  <button type="button" className={PRIMARY} onClick={() => act({ type: 'togglePause' })}>
                    Resume
                  </button>
                  <button type="button" className={SECONDARY} onClick={onQuit}>
                    Quit day
                  </button>
                </div>
              </div>
            </div>
          )}

          {hint && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <div className="rounded-full bg-[#2a120a]/85 px-5 py-2 text-[15px] font-bold text-amber-50 shadow-lg">
                {hint}
              </div>
            </div>
          )}
        </div>
        <BottomTray
          hud={hud}
          onCancel={() => act({ type: 'cancel' })}
          onCoupon={(index) => act({ type: 'coupon', index })}
        />
      </div>
    </ScaledStage>
  );
}
