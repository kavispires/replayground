import { createContext, type ReactNode, useContext } from 'react';
import { TOPPINGS_BY_ID } from '../engine/toppings';
import type { CustomPizza } from '../engine/types';

/** Custom pizzas keyed by their `custom:<id>` topping id, so glyphs can draw them anywhere. */
export const CustomPizzaContext = createContext<Record<string, CustomPizza>>({});

const OUTLINE = 'rgba(40,20,10,0.35)';

/** Each glyph is drawn in a 32×32 box centered on the origin. */
const GLYPHS: Record<string, ReactNode> = {
  cheese: (
    <g>
      <path
        d="M-13 9 L12 -11 L13 9 Z"
        fill="#F6C445"
        stroke={OUTLINE}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M-13 9 L12 -11 L12 -6 L-8 9 Z" fill="#FFE08A" />
      <circle cx="5" cy="2" r="2.6" fill="#D9A52E" />
      <circle cx="9" cy="-4" r="1.6" fill="#D9A52E" />
      <circle cx="-1" cy="6" r="1.4" fill="#D9A52E" />
    </g>
  ),
  pepperoni: (
    <g>
      <circle r="12" fill="#C93B2B" stroke={OUTLINE} strokeWidth="1.2" />
      <circle r="9" fill="#D94F3C" />
      {[
        [-4, -4],
        [4, -2],
        [-2, 4],
        [5, 5],
        [-6, 2],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" fill="#8F2318" />
      ))}
      <ellipse cx="-4" cy="-7" rx="3.5" ry="1.6" fill="#fff" opacity="0.3" />
    </g>
  ),
  mushroom: (
    <g>
      <path d="M-5 0 L-4 11 Q0 13 4 11 L5 0 Z" fill="#F3E3CB" stroke={OUTLINE} strokeWidth="1.2" />
      <path
        d="M-13 1 Q-13 -12 0 -12 Q13 -12 13 1 Q0 4 -13 1 Z"
        fill="#A98467"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <circle cx="-5" cy="-6" r="2" fill="#C9A88A" />
      <circle cx="4" cy="-8" r="1.5" fill="#C9A88A" />
      <circle cx="7" cy="-3" r="1.3" fill="#C9A88A" />
    </g>
  ),
  sausage: (
    <g transform="rotate(-25)">
      <rect x="-13" y="-6" width="26" height="12" rx="6" fill="#8D4B32" stroke={OUTLINE} strokeWidth="1.2" />
      <path d="M-8 -3 Q0 -6 8 -3" stroke="#B5704F" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="-4" cy="2" r="1" fill="#5E2E1D" />
      <circle cx="3" cy="1" r="1" fill="#5E2E1D" />
      <circle cx="7" cy="3" r="0.9" fill="#5E2E1D" />
    </g>
  ),
  onion: (
    <g>
      <circle r="12" fill="none" stroke="#C08497" strokeWidth="3.4" />
      <circle r="7" fill="none" stroke="#D9A3B5" strokeWidth="2.6" />
      <circle r="2.6" fill="#E8C4D0" />
    </g>
  ),
  olive: (
    <g>
      <ellipse rx="11" ry="12" fill="#3D405B" stroke={OUTLINE} strokeWidth="1.2" />
      <ellipse rx="4" ry="4.6" fill="#1F2133" />
      <ellipse cx="-5" cy="-6" rx="2.5" ry="1.4" fill="#fff" opacity="0.35" />
    </g>
  ),
  tomato: (
    <g>
      <circle cy="2" r="11.5" fill="#E63946" stroke={OUTLINE} strokeWidth="1.2" />
      <path d="M0 -9 L3 -13 L2 -8 L7 -10 L3 -6 L-3 -6 L-7 -10 L-2 -8 L-3 -13 Z" fill="#3E9C35" />
      <ellipse cx="-5" cy="-2" rx="3" ry="1.8" fill="#fff" opacity="0.35" />
    </g>
  ),
  bell_pepper: (
    <g>
      <path
        d="M-10 -5 Q-12 8 -6 12 Q-3 13 0 10 Q3 13 6 12 Q12 8 10 -5 Q6 -9 0 -7 Q-6 -9 -10 -5 Z"
        fill="#4CAF50"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M0 -7 Q0 -12 4 -13" stroke="#2E6B30" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M-5 -3 Q-7 4 -4 9" stroke="#8BD38E" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
  ),
  bacon: (
    <g transform="rotate(-20)">
      <path
        d="M-14 -5 Q-9 -9 -4 -5 Q1 -1 6 -5 Q11 -9 14 -5 L14 5 Q11 1 6 5 Q1 9 -4 5 Q-9 1 -14 5 Z"
        fill="#B54434"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M-14 0 Q-9 -4 -4 0 Q1 4 6 0 Q11 -4 14 0" stroke="#F2C4B6" strokeWidth="2.2" fill="none" />
    </g>
  ),
  ham: (
    <g>
      <circle r="12" fill="#FBE3DA" stroke={OUTLINE} strokeWidth="1.2" />
      <circle r="9.5" fill="#F28482" />
      <path d="M-5 -3 Q0 -6 4 -2 Q6 3 1 5" stroke="#F7B2AF" strokeWidth="1.6" fill="none" />
    </g>
  ),
  meatball: (
    <g>
      <circle r="11.5" fill="#6F3B2C" stroke={OUTLINE} strokeWidth="1.2" />
      {[
        [-4, -3],
        [3, -5],
        [5, 3],
        [-3, 5],
        [0, 0],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" fill="#4A2419" />
      ))}
      <circle cx="-3" cy="-1" r="0.9" fill="#5FA04E" />
      <ellipse cx="-5" cy="-6" rx="3" ry="1.6" fill="#fff" opacity="0.25" />
    </g>
  ),
  corn: (
    <g transform="rotate(30)">
      <path d="M-4 6 Q-12 10 -10 14 Q-3 12 0 8 Z" fill="#7CB342" />
      <path d="M4 6 Q12 10 10 14 Q3 12 0 8 Z" fill="#689F38" />
      <ellipse rx="6.5" ry="12" cy="-2" fill="#FFD166" stroke={OUTLINE} strokeWidth="1.2" />
      {[-9, -5, -1, 3].map((y) =>
        [-3, 0, 3].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.2" fill="#F0B429" />),
      )}
    </g>
  ),
  pineapple: (
    <g>
      <path d="M0 -6 L-6 -14 L-1 -9 L0 -15 L1 -9 L6 -14 Z" fill="#43A047" />
      <ellipse cy="3" rx="9" ry="11" fill="#F4D35E" stroke={OUTLINE} strokeWidth="1.2" />
      <path
        d="M-7 -3 L7 9 M-8 4 L3 13 M-3 -7 L8 2 M7 -3 L-7 9 M8 4 L-3 13 M3 -7 L-8 2"
        stroke="#C99A2E"
        strokeWidth="1"
      />
    </g>
  ),
  anchovy: (
    <g>
      <path
        d="M-12 0 Q-4 -8 8 -2 L14 -7 L12 0 L14 7 L8 2 Q-4 8 -12 0 Z"
        fill="#5C7AEA"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M-4 -3 Q-1 0 -4 3 M0 -4 Q3 0 0 4" stroke="#3F57B8" strokeWidth="1" fill="none" />
      <circle cx="-8" cy="-1" r="1.2" fill="#1B2350" />
    </g>
  ),
  shrimp: (
    <g>
      <path
        d="M8 -8 Q-12 -10 -11 4 Q-9 12 0 10 Q-5 7 -5 3 Q-4 -3 6 -2 Z"
        fill="#FF7F6B"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M-8 -4 L-3 0 M-10 2 L-5 4 M-5 -7 L-2 -2" stroke="#E0533F" strokeWidth="1.2" />
      <path d="M0 10 L5 13 L3 8 Z" fill="#E0533F" />
    </g>
  ),
  lobster: (
    <g>
      <path
        d="M-3 12 Q-12 4 -9 -5 Q-6 -13 2 -11 Q-3 -6 -1 -3 Q2 -8 8 -9 Q12 -3 6 3 Q2 7 -3 12 Z"
        fill="#D62828"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M-1 -3 L2 -8" stroke="#8E1414" strokeWidth="1.4" />
      <ellipse cx="-6" cy="-4" rx="2" ry="1.2" fill="#fff" opacity="0.35" />
    </g>
  ),
  ice_cube: (
    <g>
      <rect x="-11" y="-11" width="22" height="22" rx="5" fill="#7BDFF2" stroke="#3DA9C2" strokeWidth="1.2" />
      <path d="M-7 -7 L-1 -7 M-7 -7 L-7 -1" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="-4" y="-4" width="12" height="12" rx="3" fill="#B6F0FB" opacity="0.6" />
    </g>
  ),
  smoked_salmon: (
    <g transform="rotate(-15)">
      <path
        d="M-13 -3 Q-6 -10 2 -6 Q9 -9 13 -3 Q8 8 0 6 Q-8 9 -13 -3 Z"
        fill="#FA8072"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M-8 -3 Q-4 3 2 0 M-2 -5 Q2 2 8 -2" stroke="#FFD1C7" strokeWidth="1.4" fill="none" />
      <path d="M6 3 L9 0 M8 5 L11 2" stroke="#4E8F3A" strokeWidth="1.2" />
    </g>
  ),
  marshmallow: (
    <g>
      <rect x="-9" y="-7" width="18" height="16" rx="5" fill="#FFF1E6" stroke={OUTLINE} strokeWidth="1.2" />
      <ellipse cy="-7" rx="9" ry="4" fill="#FFFFFF" stroke={OUTLINE} strokeWidth="1.2" />
      <path d="M-9 4 Q0 8 9 4 L9 6 Q0 11 -9 6 Z" fill="#E8B27A" />
    </g>
  ),
  chocolate: (
    <g transform="rotate(-10)">
      <rect x="-11" y="-12" width="22" height="24" rx="3" fill="#5C3317" stroke={OUTLINE} strokeWidth="1.2" />
      {[-7, 0, 7].map((y) =>
        [-5, 5].map((x) => (
          <rect key={`${x}${y}`} x={x - 4} y={y - 3} width="8" height="6" rx="1.5" fill="#7A4626" />
        )),
      )}
    </g>
  ),
  chicken_wing: (
    <g transform="rotate(-30)">
      <rect x="4" y="-2" width="10" height="4" rx="2" fill="#F5EAD4" stroke={OUTLINE} strokeWidth="1" />
      <circle cx="14" cy="-2.5" r="2.4" fill="#F5EAD4" />
      <circle cx="14" cy="2.5" r="2.4" fill="#F5EAD4" />
      <ellipse cx="-3" rx="10" ry="8" fill="#D97724" stroke={OUTLINE} strokeWidth="1.2" />
      <ellipse cx="-6" cy="-3" rx="4" ry="2" fill="#F0A65A" />
    </g>
  ),
  french_fries: (
    <g>
      {[-6, -2, 2, 6].map((x, i) => (
        <rect
          key={x}
          x={x - 1.6}
          y={-13 + (i % 2) * 3}
          width="3.2"
          height="14"
          rx="1"
          fill="#E9B44C"
          stroke="#C48A1F"
          strokeWidth="0.6"
        />
      ))}
      <path d="M-10 -2 L10 -2 L8 12 L-8 12 Z" fill="#D62828" stroke={OUTLINE} strokeWidth="1.2" />
      <path d="M-4 3 L4 3" stroke="#FFD166" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  jalapeno: (
    <g transform="rotate(-35)">
      <path
        d="M-12 1 Q-8 -7 8 -5 Q12 -2 8 2 Q-2 5 -12 1 Z"
        fill="#2D936C"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M8 -4 Q12 -6 13 -10" stroke="#5B3A1A" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M-6 -2 Q0 -4 5 -3" stroke="#6FCB9F" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </g>
  ),
  black_bean: (
    <g>
      <path d="M-11 -2 Q-12 -9 -5 -9 Q-2 -9 -2 -6 Q-1 -3 -2 0 Q-4 3 -8 2 Q-11 1 -11 -2 Z" fill="#3B2F2F" />
      <path d="M1 3 Q0 -4 7 -4 Q10 -4 10 -1 Q11 2 10 5 Q8 8 4 7 Q1 6 1 3 Z" fill="#3B2F2F" />
      <path d="M-4 7 Q-5 1 0 2 Q3 3 2 7 Q1 11 -2 11 Q-4 10 -4 7 Z" fill="#4A3B3B" />
      <ellipse cx="-7" cy="-6" rx="1.6" ry="0.9" fill="#fff" opacity="0.4" />
      <ellipse cx="5" cy="-2" rx="1.6" ry="0.9" fill="#fff" opacity="0.4" />
    </g>
  ),
  rock_candy: (
    <g>
      <path
        d="M0 -13 L9 -5 L7 9 L-6 12 L-10 -2 Z"
        fill="#B388EB"
        stroke="#7E57C2"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M0 -13 L1 0 L9 -5 M1 0 L7 9 M1 0 L-6 12 M1 0 L-10 -2" stroke="#D9C2F7" strokeWidth="1" />
      <path d="M-3 -8 L-1 -4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  ),
  gold_leaf: (
    <g>
      <path
        d="M-10 8 Q-12 -6 2 -11 Q12 -12 10 -2 Q6 10 -10 8 Z"
        fill="#EAB308"
        stroke="#A16207"
        strokeWidth="1.2"
      />
      <path d="M-8 6 Q0 0 7 -8" stroke="#FDE68A" strokeWidth="1.4" fill="none" />
      <path d="M9 6 L10 9 L13 10 L10 11 L9 14 L8 11 L5 10 L8 9 Z" fill="#FEF3C7" />
    </g>
  ),
};

function CustomPizzaGlyph({ pizza }: { pizza: CustomPizza | undefined }) {
  return (
    <g>
      <circle r="13" fill="#E4A85A" stroke={OUTLINE} strokeWidth="1.2" />
      <circle r="10.5" fill="#E8553D" />
      <circle r="9.5" fill="#FBE7A1" />
      {(pizza?.stamps ?? []).slice(0, 24).map((stamp, i) => (
        <circle
          key={i}
          cx={stamp.x * 9}
          cy={stamp.y * 9}
          r="1.9"
          fill={TOPPINGS_BY_ID[stamp.toppingId]?.color ?? '#C93B2B'}
        />
      ))}
    </g>
  );
}

/** Topping glyph for use inside an SVG, centered on (x, y). */
export function ToppingGlyph({
  id,
  x = 0,
  y = 0,
  size = 32,
}: {
  id: string;
  x?: number;
  y?: number;
  size?: number;
}) {
  const custom = useContext(CustomPizzaContext);
  const scale = size / 32;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {GLYPHS[id] ?? <CustomPizzaGlyph pizza={custom[id]} />}
    </g>
  );
}

/** Standalone topping icon for HTML layouts. */
export function ToppingIcon({ id, size = 28, className }: { id: string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="-16 -16 32 32" className={className} aria-hidden="true">
      <ToppingGlyph id={id} />
    </svg>
  );
}
