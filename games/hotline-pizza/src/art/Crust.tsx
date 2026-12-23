import type { ReactNode } from 'react';
import { ToppingGlyph } from './ToppingIcon';

export interface CrustStamp {
  key: string | number;
  toppingId: string;
  x: number;
  y: number;
  rotation?: number;
}

/** A pizza crust of the given radius centered on the origin, with toppings at crust-pixel offsets. */
export function Crust({
  radius,
  stamps,
  stampSize = 34,
  onStampPress,
  children,
}: {
  radius: number;
  stamps: readonly CrustStamp[];
  stampSize?: number;
  onStampPress?: (key: CrustStamp['key']) => (event: React.PointerEvent) => void;
  children?: ReactNode;
}) {
  return (
    <g>
      <ellipse cy={radius * 0.08} rx={radius * 1.04} ry={radius * 1.02} fill="#000" opacity="0.25" />
      <circle r={radius} fill="#D9963F" stroke="#8A4B12" strokeWidth="4" />
      {Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        return (
          <circle
            key={i}
            cx={Math.cos(angle) * radius * 0.93}
            cy={Math.sin(angle) * radius * 0.93}
            r={radius * 0.09}
            fill="#E8AE5C"
          />
        );
      })}
      <circle r={radius * 0.86} fill="#C8381F" />
      <circle r={radius * 0.8} fill="#FBE3A0" />
      {[
        [-0.3, -0.25, 0.22],
        [0.35, 0.1, 0.25],
        [-0.1, 0.4, 0.2],
        [0.2, -0.45, 0.16],
      ].map(([x, y, r]) => (
        <circle
          key={`${x}${y}`}
          cx={x * radius}
          cy={y * radius}
          r={r * radius}
          fill="#FFF1C1"
          opacity="0.7"
        />
      ))}
      {children}
      {stamps.map((stamp) => (
        <g
          key={stamp.key}
          transform={`rotate(${stamp.rotation ?? 0} ${stamp.x} ${stamp.y})`}
          onPointerDown={onStampPress?.(stamp.key)}
          className={onStampPress ? 'cursor-pointer' : undefined}
        >
          <ToppingGlyph id={stamp.toppingId} x={stamp.x} y={stamp.y} size={stampSize} />
        </g>
      ))}
    </g>
  );
}
