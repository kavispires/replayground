import type { PointerEvent as ReactPointerEvent } from 'react';
import { Portrait } from '../art/Portrait';
import { ToppingGlyph } from '../art/ToppingIcon';
import { POLICE_SLOT_ID, TIP_BLINK_TIME } from '../engine/constants';
import { carPosition } from '../engine/streets';
import { levelStats } from '../engine/toppings';
import type {
  ActiveOrder,
  DeliveryCourier,
  GameState,
  Kitchen,
  Point,
  PoliceRun,
  TipDrop,
} from '../engine/types';

export interface Popup {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  age: number;
  big?: boolean;
}

type Handler = (event: ReactPointerEvent) => void;

function patienceColor(fraction: number): string {
  if (fraction > 0.55) return '#22C55E';
  if (fraction > 0.28) return '#F59E0B';
  return '#EF4444';
}

function KitchenNode({
  kitchen,
  index,
  state,
  holding,
  onPress,
}: {
  kitchen: Kitchen;
  index: number;
  state: GameState;
  holding: boolean;
  onPress: Handler;
}) {
  const level = state.toppingLevels[kitchen.toppingId] ?? 1;
  const value = levelStats(level).baseValue * (state.frenzyTimer > 0 ? 2 : 1);
  const obscured = kitchen.obscuredTimer > 0;
  const flash = kitchen.flashTimer > 0;
  return (
    // biome-ignore lint/a11y/useSemanticElements: SVG has no <button>; number keys mirror this target.
    <g
      transform={`translate(${kitchen.x} ${kitchen.y})`}
      role="button"
      aria-label={`Kitchen ${index + 1}`}
      data-delivery-target={index}
      data-topping={kitchen.toppingId}
      onPointerDown={onPress}
      className="cursor-pointer"
    >
      <ellipse cy="34" rx="44" ry="8" fill="#000" opacity="0.18" />
      {holding && (
        <rect
          x="-50"
          y="-48"
          width="100"
          height="90"
          rx="18"
          fill="none"
          stroke="#FDE047"
          strokeWidth="4"
          opacity="0.75"
        >
          <animate attributeName="opacity" values="0.35;0.9;0.35" dur="1s" repeatCount="indefinite" />
        </rect>
      )}
      <rect x="-40" y="-26" width="80" height="58" rx="10" fill="#FFF7ED" stroke="#7C2D12" strokeWidth="2" />
      <path d="M-44 -26 L44 -26 L40 -40 L-40 -40 Z" fill="#DC2626" />
      {[-30, -10, 10, 30].map((sx) => (
        <path
          key={sx}
          d={`M${sx - 5} -26 L${sx + 5} -26 L${sx + 4} -40 L${sx - 4} -40 Z`}
          fill="#FFF"
          opacity="0.9"
        />
      ))}
      <rect x="-24" y="-52" width="48" height="14" rx="4" fill="#7C2D12" />
      <text y="-41.5" textAnchor="middle" fontSize="11" fontWeight="900" fill="#FDE047" letterSpacing="1.5">
        PIZZA
      </text>
      <circle cy="4" r="20" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="2" />
      {obscured ? (
        <g>
          <circle cx="-6" cy="0" r="12" fill="#EC4899" />
          <circle cx="7" cy="8" r="10" fill="#A855F7" />
          <circle cx="8" cy="-6" r="6" fill="#22D3EE" />
          <text y="10" textAnchor="middle" fontSize="20" fontWeight="900" fill="#fff">
            ?
          </text>
        </g>
      ) : (
        <ToppingGlyph id={kitchen.toppingId} y={4} size={30} />
      )}
      <g transform="translate(34 -24)">
        <rect
          x="-17"
          y="-10"
          width="34"
          height="20"
          rx="10"
          fill={state.frenzyTimer > 0 ? '#F59E0B' : '#1F2937'}
        />
        <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">
          ${value}
        </text>
      </g>
      <g transform="translate(-36 26)">
        <circle r="10" fill="#1F2937" stroke="#fff" strokeWidth="1.5" />
        <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">
          {index + 1}
        </text>
      </g>
      <g transform="translate(-12 28)">
        {[0, 1, 2, 3].map((i) => (
          <circle
            key={i}
            cx={i * 8}
            r="2.6"
            fill={i < level ? '#F59E0B' : '#E5E7EB'}
            stroke="#92400E"
            strokeWidth="0.6"
          />
        ))}
      </g>
      {flash && (
        <rect x="-44" y="-44" width="88" height="80" rx="14" fill="#fff" opacity={kitchen.flashTimer * 1.6} />
      )}
    </g>
  );
}

function PoliceNode({
  x,
  y,
  holdingCriminal,
  onPress,
}: {
  x: number;
  y: number;
  holdingCriminal: boolean;
  onPress: Handler;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: SVG has no <button>; the P key mirrors this target.
    <g
      transform={`translate(${x} ${y})`}
      role="button"
      aria-label="Police station"
      data-delivery-target="police"
      onPointerDown={onPress}
      className="cursor-pointer"
    >
      <ellipse cy="32" rx="42" ry="8" fill="#000" opacity="0.18" />
      {holdingCriminal && (
        <rect x="-50" y="-50" width="100" height="90" rx="18" fill="none" stroke="#60A5FA" strokeWidth="4">
          <animate attributeName="opacity" values="0.35;1;0.35" dur="0.8s" repeatCount="indefinite" />
        </rect>
      )}
      <rect x="-38" y="-22" width="76" height="52" rx="6" fill="#E0E7FF" stroke="#1E3A8A" strokeWidth="2" />
      <path d="M-44 -20 L0 -40 L44 -20 Z" fill="#1E40AF" />
      <rect x="-30" y="-6" width="60" height="14" rx="3" fill="#1E3A8A" />
      <text y="4.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#fff" letterSpacing="1">
        POLICE
      </text>
      <rect x="-7" y="12" width="14" height="18" fill="#1E3A8A" />
      <rect x="-6" y="-48" width="12" height="8" rx="3" fill="#EF4444">
        <animate attributeName="fill" values="#EF4444;#3B82F6;#EF4444" dur="1.2s" repeatCount="indefinite" />
      </rect>
      <g transform="translate(-34 26)">
        <circle r="10" fill="#1F2937" stroke="#fff" strokeWidth="1.5" />
        <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">
          P
        </text>
      </g>
    </g>
  );
}

/** Where an order's customer stands; officers order from the roof of the station, kept on the map. */
function orderAnchor(state: GameState, order: ActiveOrder): Point | undefined {
  if (order.slotId === POLICE_SLOT_ID && state.police)
    return { x: state.police.x, y: Math.max(state.police.y - 44, 68) };
  return state.city.customerSlots.find((s) => s.id === order.slotId);
}

function OrderNode({
  order,
  state,
  showPatience,
  showSequence,
  onPress,
}: {
  order: ActiveOrder;
  state: GameState;
  showPatience: boolean;
  showSequence: boolean;
  onPress: Handler;
}) {
  const slot = orderAnchor(state, order);
  if (!slot) return null;
  const atStation = order.slotId === POLICE_SLOT_ID;
  const pop = Math.min(1, order.age / 0.18);
  const shake = order.shakeTimer > 0 ? Math.sin(order.shakeTimer * 70) * 4 : 0;
  const fraction = Math.max(0, order.patience / order.maxPatience);
  const circumference = 2 * Math.PI * 26;
  const urgent = showPatience && fraction < 0.28 && !order.isHeld;
  const bubbleStroke = order.isCriminal ? '#DC2626' : order.archetype === 'policeman' ? '#2563EB' : '#334155';
  return (
    // biome-ignore lint/a11y/useSemanticElements: SVG has no <button>.
    <g
      transform={`translate(${slot.x + shake} ${slot.y})`}
      role="button"
      aria-label={order.isCriminal ? 'Suspicious caller' : order.isHidden ? 'Hidden order' : 'Customer order'}
      data-topping={order.isHidden ? undefined : order.toppingId}
      data-sequence={order.sequenceIndex ?? undefined}
      onPointerDown={onPress}
      className="cursor-pointer"
    >
      {atStation ? (
        <circle cy="-40" r="28" fill="transparent" />
      ) : (
        <circle cy="-22" r="40" fill="transparent" />
      )}
      <g
        transform={
          atStation ? `translate(36 -34) scale(${0.7 * pop})` : `translate(26 -2) scale(${0.85 * pop})`
        }
      >
        <Portrait archetype={order.archetype} variant={order.id} />
      </g>
      <g transform={`translate(0 -40) scale(${pop})`} opacity={order.isHeld ? 0.45 : 1}>
        {order.isHighlighted && (
          <circle r="34" fill="#FDE047" opacity="0.55">
            <animate attributeName="r" values="28;36;28" dur="0.6s" repeatCount="indefinite" />
          </circle>
        )}
        <path d="M-7 18 L0 30 L7 18 Z" fill="#fff" stroke={bubbleStroke} strokeWidth="2" />
        <circle
          r="22"
          fill="#FFFFFF"
          stroke={bubbleStroke}
          strokeWidth="2.5"
          strokeDasharray={order.isCriminal ? '5 3' : undefined}
        />
        {order.isHidden ? (
          <text y="9" textAnchor="middle" fontSize="26" fontWeight="900" fill="#6366F1">
            ?
          </text>
        ) : (
          <ToppingGlyph id={order.toppingId} size={30} />
        )}
        {showPatience && !order.isHeld && (
          <circle
            r="26"
            fill="none"
            stroke={patienceColor(fraction)}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${circumference * fraction} ${circumference}`}
            transform="rotate(-90)"
            opacity={urgent ? 0.6 + 0.4 * Math.sin(state.time * 18) : 1}
          />
        )}
        {order.orderMultiplier > 1 && !order.isCriminal && (
          <g transform="translate(-22 -20)">
            <rect
              x="-13"
              y="-9"
              width="26"
              height="18"
              rx="9"
              fill={order.orderMultiplier >= 4 ? '#F59E0B' : '#10B981'}
            />
            <text y="4.5" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff">
              ×{order.orderMultiplier}
            </text>
          </g>
        )}
        {showSequence && order.sequenceIndex !== null && (
          <g transform="translate(22 -20)">
            <circle r="11" fill="#6366F1" stroke="#fff" strokeWidth="2" />
            <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#fff">
              {order.sequenceIndex + 1}
            </text>
          </g>
        )}
        {order.isHeld && (
          <g transform="translate(16 14)">
            <circle r="9" fill="#2563EB" stroke="#fff" strokeWidth="2" />
            <path d="M-4 0 L-1 3 L4 -3" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
        )}
      </g>
    </g>
  );
}

function TipNode({ tip, onPress }: { tip: TipDrop; onPress: Handler }) {
  const blinking = tip.ttl < TIP_BLINK_TIME;
  const opacity = blinking ? 0.45 + 0.55 * Math.abs(Math.sin(tip.ttl * 9)) : 1;
  const bob = Math.sin((tip.maxTtl - tip.ttl) * 5) * 2;
  return (
    // biome-ignore lint/a11y/useSemanticElements: SVG has no <button>.
    <g
      transform={`translate(${tip.x} ${tip.y + bob})`}
      role="button"
      aria-label={`Tip of $${tip.amount}`}
      onPointerDown={onPress}
      opacity={opacity}
      className="cursor-pointer"
    >
      <circle r="24" fill="transparent" />
      <ellipse cy="13" rx="15" ry="4" fill="#000" opacity="0.18" />
      <rect x="-17" y="-11" width="34" height="20" rx="4" fill="#16A34A" stroke="#14532D" strokeWidth="1.5" />
      <circle r="6" fill="#86EFAC" />
      <text y="3.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#14532D">
        $
      </text>
      <g transform="translate(0 -20)">
        <rect
          x="-18"
          y="-8"
          width="36"
          height="15"
          rx="7.5"
          fill="#FFFFFF"
          stroke="#16A34A"
          strokeWidth="1.5"
        />
        <text y="3.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#15803D">
          ${tip.amount}
        </text>
      </g>
    </g>
  );
}

function CourierNode({ courier }: { courier: DeliveryCourier }) {
  const { x, y, angle } = carPosition(courier.route, courier.progress);
  return (
    <g data-delivery-car="" transform={`translate(${x} ${y}) rotate(${angle})`} pointerEvents="none">
      <ellipse cx="-1" rx="15" ry="9" fill="#000" opacity="0.22" />
      <path d="M-8 -7h4m8 0h4M-8 7h4m8 0h4" stroke="#171717" strokeWidth="3" strokeLinecap="round" />
      <rect
        x="-13"
        y="-7"
        width="26"
        height="14"
        rx="5"
        fill={courier.color}
        stroke="#431407"
        strokeWidth="1.5"
      />
      <path d="M-8 -4h12l4 2v4l-4 2H-8Z" fill="#0F172A" />
      <path d="M4 -4l4 2v4L4 4Z" fill="#BAE6FD" />
      <rect x="-7" y="-3.5" width="9" height="7" rx="2" fill="#FFF7ED" />
      <path d="M-5 -2v4l5 -2Z" fill="#F59E0B" />
      <path d="M11 -4v1m0 6v1" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

function PoliceRunNode({ run, state }: { run: PoliceRun; state: GameState }) {
  const { x, y, angle } = carPosition(run.route, run.progress);
  const house = state.city.customerSlots.find((s) => s.id === run.slotId);
  const flash = Math.sin(state.time * 14) > 0;
  return (
    <g pointerEvents="none">
      {!run.arrested && house && (
        <g data-bandit="" transform={`translate(${house.x + 26} ${house.y - 2}) scale(0.85)`}>
          <circle cy="-14" r="20" fill="none" stroke={flash ? '#EF4444' : '#3B82F6'} strokeWidth="3" />
          <Portrait archetype={run.archetype} variant={run.id} />
        </g>
      )}
      <g data-police-car="" transform={`translate(${x} ${y}) rotate(${angle})`}>
        <ellipse cx="-1" rx="15" ry="9" fill="#000" opacity="0.22" />
        <path d="M-8 -7h4m8 0h4M-8 7h4m8 0h4" stroke="#171717" strokeWidth="3" strokeLinecap="round" />
        <rect
          x="-13"
          y="-7"
          width="26"
          height="14"
          rx="5"
          fill="#F8FAFC"
          stroke="#1E3A8A"
          strokeWidth="1.5"
        />
        <path d="M-13 -2h26v4h-26Z" fill="#1E3A8A" />
        <path d="M4 -4l4 2v4L4 4Z" fill="#BAE6FD" />
        <rect x="-4" y="-5" width="3.5" height="10" rx="1" fill={flash ? '#EF4444' : '#3B82F6'} />
        <rect x="-0.5" y="-5" width="3.5" height="10" rx="1" fill={flash ? '#3B82F6' : '#EF4444'} />
        {run.arrested && <circle cx="-9" r="2.5" fill="#7C3AED" />}
      </g>
    </g>
  );
}

function BlimpNode({ state, onBag }: { state: GameState; onBag: (id: number) => Handler }) {
  const blimp = state.blimp;
  if (!blimp) return null;
  return (
    <g>
      <g transform={`translate(${blimp.x} ${48 + Math.sin(state.time * 2) * 4})`}>
        <ellipse rx="70" ry="24" fill="#E8553D" stroke="#7F1D1D" strokeWidth="2" />
        <path d="M-70 0 L-90 -18 L-84 0 L-90 18 Z" fill="#B91C1C" />
        <rect x="-18" y="22" width="36" height="12" rx="4" fill="#FDE047" stroke="#7F1D1D" />
        <text y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill="#FFF7ED" letterSpacing="1">
          HOTLINE PIZZA
        </text>
      </g>
      {blimp.drops.map((drop) => (
        // biome-ignore lint/a11y/useSemanticElements: SVG has no <button>.
        <g
          key={drop.id}
          transform={`translate(${drop.x} ${drop.y})`}
          role="button"
          aria-label="Money bag"
          onPointerDown={onBag(drop.id)}
          opacity={drop.landed && drop.ttl < 1 ? drop.ttl : 1}
          className="cursor-pointer"
        >
          <circle r="26" fill="transparent" />
          <path
            d="M-12 -6 Q-16 14 0 14 Q16 14 12 -6 Q6 -10 0 -10 Q-6 -10 -12 -6 Z"
            fill="#A16207"
            stroke="#713F12"
            strokeWidth="1.5"
          />
          <path d="M-6 -10 L0 -16 L6 -10" fill="#CA8A04" stroke="#713F12" strokeWidth="1.5" />
          <text y="7" textAnchor="middle" fontSize="13" fontWeight="900" fill="#FEF3C7">
            $
          </text>
        </g>
      ))}
    </g>
  );
}

export interface MapLayerProps {
  state: GameState;
  popups: Popup[];
  onOrder: (id: number) => Handler;
  onKitchen: (index: number) => Handler;
  onPolice: Handler;
  onTip: (id: number) => Handler;
  onBag: (id: number) => Handler;
}

export function MapLayer({ state, popups, onOrder, onKitchen, onPolice, onTip, onBag }: MapLayerProps) {
  const holding = state.held !== null;
  const wave = state.wave;
  const showSequence = state.mode === 'simon_says' && wave?.subPhase === 'reveal';
  return (
    <g>
      {state.policeRuns.map((run) => (
        <PoliceRunNode key={run.id} run={run} state={state} />
      ))}
      {state.kitchens.map((kitchen, i) => (
        <KitchenNode
          key={kitchen.id}
          kitchen={kitchen}
          index={i}
          state={state}
          holding={holding && !state.held?.isCriminal}
          onPress={onKitchen(i)}
        />
      ))}
      {state.police && (
        <PoliceNode
          x={state.police.x}
          y={state.police.y}
          holdingCriminal={state.held?.isCriminal ?? false}
          onPress={onPolice}
        />
      )}
      {[...state.orders]
        .sort((a, b) => {
          const sa = orderAnchor(state, a)?.y ?? 0;
          const sb = orderAnchor(state, b)?.y ?? 0;
          return sa - sb;
        })
        .map((order) => (
          <OrderNode
            key={order.id}
            order={order}
            state={state}
            showPatience={state.mode === 'speed'}
            showSequence={showSequence}
            onPress={onOrder(order.id)}
          />
        ))}
      {state.couriers.map((courier) => (
        <CourierNode key={courier.id} courier={courier} />
      ))}
      {state.tips.map((tip) => (
        <TipNode key={tip.id} tip={tip} onPress={onTip(tip.id)} />
      ))}
      <BlimpNode state={state} onBag={onBag} />
      {popups.map((popup) => (
        <text
          key={popup.id}
          x={popup.x}
          y={popup.y - popup.age * 46}
          textAnchor="middle"
          fontSize={popup.big ? 22 : 16}
          fontWeight="900"
          fill={popup.color}
          stroke="#1F2937"
          strokeWidth="3.5"
          paintOrder="stroke"
          opacity={Math.max(0, 1 - popup.age / 1.2)}
          pointerEvents="none"
        >
          {popup.text}
        </text>
      ))}
    </g>
  );
}
