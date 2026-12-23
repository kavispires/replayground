import { memo, type ReactNode } from 'react';
import { MAP_HEIGHT, MAP_WIDTH } from '../engine/constants';
import { random, randomRange, seedFromString } from '../engine/prng';
import type { CityDefinition, LayoutTemplate, Point } from '../engine/types';
import { type DecorKind, type HouseStyle, THEMES, type ThemePalette } from './themes';

interface Road {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const ROAD_WIDTH = 22;

function roadsFor(template: LayoutTemplate): Road[] {
  const h = (y: number): Road => ({ x1: -20, y1: y, x2: MAP_WIDTH + 20, y2: y });
  const v = (x: number): Road => ({ x1: x, y1: -20, x2: x, y2: MAP_HEIGHT + 20 });
  switch (template) {
    case 'central_plaza':
      return [h(160), h(395), v(150), v(810)];
    case 'twin_avenues':
      return [v(150), v(810), h(48), h(490)];
    case 'bottom_boulevard':
      return [h(155), h(265), h(380), h(494), v(28), v(932)];
  }
}

function distanceToRoad(p: Point, road: Road): number {
  if (road.y1 === road.y2) return Math.abs(p.y - road.y1);
  return Math.abs(p.x - road.x1);
}

interface Decor extends Point {
  kind: DecorKind;
  scale: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function plazaFor(city: CityDefinition): Rect | null {
  if (city.layoutTemplate !== 'central_plaza') return null;
  const xs = city.kitchenSlots.map((k) => k.x);
  const ys = city.kitchenSlots.map((k) => k.y);
  return {
    x: Math.min(...xs) - 70,
    y: Math.min(...ys) - 52,
    w: Math.max(...xs) - Math.min(...xs) + 140,
    h: Math.max(...ys) - Math.min(...ys) + 104,
  };
}

function sampleDecor(
  city: CityDefinition,
  roads: Road[],
  palette: ThemePalette,
  plaza: Rect | null,
): Decor[] {
  const rng = { rngState: seedFromString(`decor:${city.id}`) };
  const nodes = [...city.customerSlots, ...city.kitchenSlots, ...(city.policeSlot ? [city.policeSlot] : [])];
  const decor: Decor[] = [];
  for (let gy = 10; gy < MAP_HEIGHT; gy += 34) {
    for (let gx = 10; gx < MAP_WIDTH; gx += 34) {
      const p = { x: gx + randomRange(rng, -10, 10), y: gy + randomRange(rng, -10, 10) };
      if (nodes.some((n) => Math.hypot(n.x - p.x, n.y - p.y) < 66)) continue;
      if (roads.some((r) => distanceToRoad(p, r) < ROAD_WIDTH)) continue;
      if (
        plaza &&
        p.x > plaza.x - 14 &&
        p.x < plaza.x + plaza.w + 14 &&
        p.y > plaza.y - 14 &&
        p.y < plaza.y + plaza.h + 14
      ) {
        continue;
      }
      if (decor.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < 30)) continue;
      if (random(rng) < 0.45) continue;
      decor.push({
        ...p,
        kind: palette.decor[Math.floor(random(rng) * palette.decor.length)],
        scale: randomRange(rng, 0.8, 1.2),
      });
    }
  }
  return decor.sort((a, b) => a.y - b.y);
}

function DecorItem({ item, palette }: { item: Decor; palette: ThemePalette }): ReactNode {
  const t = `translate(${item.x.toFixed(1)} ${item.y.toFixed(1)}) scale(${item.scale.toFixed(2)})`;
  switch (item.kind) {
    case 'tree':
      return (
        <g transform={t}>
          <ellipse cy="10" rx="11" ry="4" fill="#000" opacity="0.15" />
          <rect x="-2" y="2" width="4" height="8" fill="#7A4E2D" />
          <circle cy="-3" r="11" fill="#3E9C4B" />
          <circle cx="-4" cy="-6" r="6" fill="#5DBB63" />
        </g>
      );
    case 'shrub':
      return (
        <g transform={t}>
          <ellipse cy="5" rx="10" ry="3" fill="#000" opacity="0.12" />
          <circle cx="-5" r="6" fill="#4CAF50" />
          <circle cx="5" r="6" fill="#43A047" />
          <circle cy="-4" r="6" fill="#66BB6A" />
          <circle cx="2" cy="-3" r="1.4" fill="#F472B6" />
        </g>
      );
    case 'palm':
      return (
        <g transform={t}>
          <ellipse cy="12" rx="12" ry="4" fill="#000" opacity="0.12" />
          <path d="M0 12 Q-3 0 2 -8" stroke="#A16207" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {[-60, -20, 20, 60, 110, 160].map((a) => (
            <path
              key={a}
              d="M2 -8 Q10 -14 18 -6"
              stroke="#16A34A"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
              transform={`rotate(${a} 2 -8)`}
            />
          ))}
        </g>
      );
    case 'pine':
      return (
        <g transform={t}>
          <ellipse cy="12" rx="10" ry="3" fill="#000" opacity="0.12" />
          <rect x="-2" y="6" width="4" height="6" fill="#6B4226" />
          <path d="M0 -16 L11 6 L-11 6 Z" fill="#1F7A4D" />
          <path d="M0 -16 L7 -4 L-7 -4 Z" fill="#FFFFFF" />
          <path d="M-11 6 L-6 1 L-2 6 L3 1 L7 6 Z" fill="#E6F4FF" opacity="0.8" />
        </g>
      );
    case 'crater':
      return (
        <g transform={t}>
          <ellipse rx="13" ry="7" fill={palette.groundSpeck} />
          <ellipse cy="1.5" rx="10" ry="5" fill="#000" opacity="0.12" />
          <path d="M-12 -2 Q0 -9 12 -2" stroke="#fff" strokeWidth="1.5" opacity="0.25" fill="none" />
        </g>
      );
    case 'rock':
      return (
        <g transform={t}>
          <ellipse cy="5" rx="9" ry="3" fill="#000" opacity="0.15" />
          <path d="M-9 5 L-6 -4 L1 -7 L8 -2 L9 5 Z" fill="#8B8680" />
          <path d="M-6 -4 L1 -7 L2 0 L-3 1 Z" fill="#ABA59E" />
        </g>
      );
    case 'lamp':
      return (
        <g transform={t}>
          <ellipse cy="10" rx="5" ry="2" fill="#000" opacity="0.15" />
          <rect x="-1" y="-10" width="2" height="20" fill="#334155" />
          <circle cy="-11" r="3.5" fill="#FEF08A" />
          <circle cy="-11" r="7" fill="#FEF08A" opacity="0.25" />
        </g>
      );
  }
}

/** A building lot for one customer slot, centered on the slot. */
function House({
  x,
  y,
  style,
  roof,
  wall,
}: {
  x: number;
  y: number;
  style: HouseStyle;
  roof: string;
  wall: string;
}) {
  const shadow = <ellipse cx="0" cy="22" rx="30" ry="6" fill="#000" opacity="0.14" />;
  let body: ReactNode;
  switch (style) {
    case 'apartment':
      body = (
        <>
          <rect x="-22" y="-14" width="44" height="36" rx="3" fill={wall} stroke="rgba(0,0,0,0.2)" />
          <rect x="-24" y="-18" width="48" height="6" rx="2" fill={roof} />
          {[-14, -2, 10].map((cx) =>
            [-6, 6].map((cy) => (
              <rect key={`${cx}${cy}`} x={cx - 4} y={cy - 3} width="8" height="7" rx="1" fill="#93C5FD" />
            )),
          )}
          <rect x="-4" y="14" width="8" height="8" fill="#475569" />
        </>
      );
      break;
    case 'hut':
      body = (
        <>
          <path d="M-18 22 L-18 16 M18 22 L18 16" stroke="#92400E" strokeWidth="3" />
          <rect x="-20" y="-2" width="40" height="18" rx="2" fill={wall} stroke="rgba(0,0,0,0.2)" />
          <path d="M-26 0 L0 -18 L26 0 Z" fill={roof} />
          <path
            d="M-26 0 L-20 -4 L-14 0 L-8 -4 L-2 0 L4 -4 L10 0 L16 -4 L22 0"
            stroke="#fff"
            strokeWidth="1.2"
            fill="none"
            opacity="0.7"
          />
          <rect x="-4" y="5" width="8" height="11" rx="1" fill="#B45309" />
        </>
      );
      break;
    case 'cabin':
      body = (
        <>
          <rect x="-20" y="-2" width="40" height="22" fill={wall} />
          {[2, 8, 14].map((ly) => (
            <path key={ly} d={`M-20 ${ly} L20 ${ly}`} stroke="rgba(0,0,0,0.25)" strokeWidth="1" />
          ))}
          <path d="M-25 0 L0 -20 L25 0 Z" fill={roof} />
          <path d="M-25 0 L0 -20 L25 0 L20 -2 L0 -16 L-20 -2 Z" fill="#fff" />
          <rect x="-14" y="4" width="8" height="7" fill="#FDE68A" />
          <rect x="5" y="6" width="7" height="14" fill="#451A03" />
        </>
      );
      break;
    case 'dome':
      body = (
        <>
          <path d="M-24 20 Q-24 -16 0 -16 Q24 -16 24 20 Z" fill={roof} stroke="rgba(0,0,0,0.25)" />
          <path d="M-16 -6 Q0 -14 16 -6" stroke="#fff" strokeWidth="2" fill="none" opacity="0.6" />
          <rect x="-6" y="6" width="12" height="14" rx="6" fill={wall} />
          <circle cx="-13" cy="6" r="3.5" fill="#67E8F9" />
          <circle cx="13" cy="6" r="3.5" fill="#67E8F9" />
          <path d="M14 -14 L14 -24" stroke="#94A3B8" strokeWidth="1.5" />
          <circle cx="14" cy="-25" r="2" fill="#F87171" />
        </>
      );
      break;
    default:
      body = (
        <>
          <rect x="-19" y="-2" width="38" height="22" rx="2" fill={wall} stroke="rgba(0,0,0,0.2)" />
          <path d="M-24 0 L-14 -16 L14 -16 L24 0 Z" fill={roof} />
          <rect x="8" y="-20" width="6" height="9" fill="#A1523A" />
          <rect x="-13" y="4" width="9" height="8" rx="1" fill="#BFDBFE" stroke="#fff" strokeWidth="1.5" />
          <rect x="4" y="7" width="8" height="13" rx="1" fill="#8B5A3C" />
        </>
      );
  }
  return (
    <g transform={`translate(${x} ${y + 6})`}>
      {shadow}
      {body}
    </g>
  );
}

function MapBackdropInner({ city }: { city: CityDefinition }) {
  const palette = THEMES[city.theme];
  const roads = roadsFor(city.layoutTemplate);
  const plaza = plazaFor(city);
  const decor = sampleDecor(city, roads, palette, plaza);
  const specks = Array.from({ length: 70 }, (_, i) => {
    const rng = { rngState: seedFromString(`speck:${city.id}:${i}`) };
    return { x: random(rng) * MAP_WIDTH, y: random(rng) * MAP_HEIGHT, r: randomRange(rng, 2, 6) };
  });

  return (
    <g>
      <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill={palette.ground} />
      {specks.map((s) => (
        <circle key={`${s.x}-${s.y}`} cx={s.x} cy={s.y} r={s.r} fill={palette.groundSpeck} opacity="0.7" />
      ))}
      {palette.water && city.theme === 'beach' && (
        <g>
          <path
            d={`M0 0 L${MAP_WIDTH} 0 L${MAP_WIDTH} 26 Q${MAP_WIDTH * 0.75} 40 ${MAP_WIDTH / 2} 26 Q${MAP_WIDTH * 0.25} 12 0 28 Z`}
            fill={palette.water}
          />
          <path
            d={`M0 28 Q${MAP_WIDTH * 0.25} 12 ${MAP_WIDTH / 2} 26 Q${MAP_WIDTH * 0.75} 40 ${MAP_WIDTH} 26`}
            stroke={palette.waterEdge}
            strokeWidth="4"
            fill="none"
          />
        </g>
      )}
      {roads.map((r) => (
        <g key={`${r.x1}-${r.y1}-${r.x2}-${r.y2}`}>
          <line
            x1={r.x1}
            y1={r.y1}
            x2={r.x2}
            y2={r.y2}
            stroke={palette.roadEdge}
            strokeWidth={ROAD_WIDTH + 6}
          />
          <line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={palette.road} strokeWidth={ROAD_WIDTH} />
          <line
            x1={r.x1}
            y1={r.y1}
            x2={r.x2}
            y2={r.y2}
            stroke={palette.roadLine}
            strokeWidth="2"
            strokeDasharray="12 10"
            opacity="0.8"
          />
        </g>
      ))}
      {plaza && (
        <rect
          x={plaza.x}
          y={plaza.y}
          width={plaza.w}
          height={plaza.h}
          rx="26"
          fill={palette.plaza}
          stroke={palette.roadEdge}
          strokeWidth="4"
        />
      )}
      {decor.map((item) => (
        <DecorItem key={`${item.x}-${item.y}`} item={item} palette={palette} />
      ))}
      {city.customerSlots.map((slot, i) => (
        <g key={slot.id}>
          <rect
            x={slot.x - 34}
            y={slot.y - 14}
            width="68"
            height="48"
            rx="10"
            fill={palette.lot}
            opacity="0.9"
          />
          <House
            x={slot.x}
            y={slot.y}
            style={palette.houseStyle}
            roof={palette.roofs[i % palette.roofs.length]}
            wall={palette.walls[(i * 3) % palette.walls.length]}
          />
        </g>
      ))}
    </g>
  );
}

export const MapBackdrop = memo(MapBackdropInner);
