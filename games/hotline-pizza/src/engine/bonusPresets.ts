import type { Point } from './types';

export type PatternKind = 'ring' | 'double_ring' | 'cross' | 'bullseye' | 'spiral' | 'smiley';
export type LayerSlot = 'A' | 'B' | 'C';

export interface PresetLayer {
  slot: LayerSlot;
  pattern: PatternKind;
  count: number;
  /** Extra rotation in degrees, used to interleave two rings. */
  offsetDeg?: number;
}

export interface BonusPreset {
  id: string;
  name: string;
  layers: PresetLayer[];
}

/** Toppings never land outside this radius on the unit crust. */
export const CRUST_LIMIT = 0.82;

export const BONUS_PRESETS: readonly BonusPreset[] = [
  { id: 'classic_ring', name: 'Classic Ring', layers: [{ slot: 'A', pattern: 'ring', count: 6 }] },
  {
    id: 'garden_cross',
    name: 'Garden Cross',
    layers: [
      { slot: 'A', pattern: 'cross', count: 5 },
      { slot: 'B', pattern: 'ring', count: 4, offsetDeg: 45 },
    ],
  },
  {
    id: 'bullseye_pie',
    name: 'Bullseye',
    layers: [
      { slot: 'A', pattern: 'bullseye', count: 5 },
      { slot: 'B', pattern: 'bullseye', count: 7, offsetDeg: 30 },
    ],
  },
  { id: 'happy_slice', name: 'Happy Slice', layers: [{ slot: 'A', pattern: 'smiley', count: 7 }] },
  {
    id: 'vortex',
    name: 'Turbo Vortex',
    layers: [
      { slot: 'A', pattern: 'spiral', count: 6 },
      { slot: 'B', pattern: 'ring', count: 4, offsetDeg: 45 },
    ],
  },
  {
    id: 'twin_orbit',
    name: 'Twin Orbit',
    layers: [
      { slot: 'A', pattern: 'double_ring', count: 8 },
      { slot: 'B', pattern: 'cross', count: 5, offsetDeg: 45 },
    ],
  },
  {
    id: 'fiesta_wheel',
    name: 'Fiesta Wheel',
    layers: [
      { slot: 'A', pattern: 'ring', count: 6 },
      { slot: 'B', pattern: 'ring', count: 6, offsetDeg: 30 },
      { slot: 'C', pattern: 'bullseye', count: 1 },
    ],
  },
  {
    id: 'meteor_shower',
    name: 'Meteor Shower',
    layers: [
      { slot: 'A', pattern: 'spiral', count: 7 },
      { slot: 'B', pattern: 'double_ring', count: 7, offsetDeg: 25 },
    ],
  },
  {
    id: 'double_smile',
    name: 'Party Face',
    layers: [
      { slot: 'A', pattern: 'smiley', count: 8 },
      { slot: 'B', pattern: 'ring', count: 6, offsetDeg: 15 },
    ],
  },
  {
    id: 'grand_supreme',
    name: 'Grand Supreme',
    layers: [
      { slot: 'A', pattern: 'double_ring', count: 9 },
      { slot: 'B', pattern: 'cross', count: 5, offsetDeg: 45 },
      { slot: 'C', pattern: 'ring', count: 4 },
    ],
  },
];

const toRad = (deg: number) => (deg * Math.PI) / 180;

function ring(count: number, radius: number, offsetDeg: number): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = toRad(offsetDeg - 90 + (360 * i) / count);
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
}

/** Expands a pattern into normalized crust coordinates (-1..1, y down). */
export function expandPattern(pattern: PatternKind, count: number, offsetDeg = 0): Point[] {
  switch (pattern) {
    case 'ring':
      return ring(count, 0.58, offsetDeg);
    case 'double_ring':
      return [...ring(Math.max(0, count - 3), 0.68, offsetDeg), ...ring(3, 0.3, offsetDeg + 60)];
    case 'cross':
      return [{ x: 0, y: 0 }, ...ring(4, 0.5, offsetDeg)].slice(0, Math.max(1, count));
    case 'bullseye':
      return [{ x: 0, y: 0 }, ...(count > 1 ? ring(count - 1, 0.42, offsetDeg) : [])];
    case 'spiral':
      return Array.from({ length: count }, (_, i) => {
        const angle = toRad(offsetDeg + i * 65);
        const radius = count === 1 ? 0.15 : 0.15 + ((0.72 - 0.15) * i) / (count - 1);
        return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      });
    case 'smiley': {
      const arcCount = Math.max(0, count - 3);
      const arc = Array.from({ length: arcCount }, (_, i) => {
        const t = arcCount === 1 ? 0.5 : i / (arcCount - 1);
        const angle = toRad(25 + t * 130);
        return { x: Math.cos(angle) * 0.55, y: Math.sin(angle) * 0.55 + 0.05 };
      });
      return [{ x: -0.3, y: -0.25 }, { x: 0.3, y: -0.25 }, { x: 0, y: 0 }, ...arc];
    }
  }
}

export interface ExpandedStamp extends Point {
  slot: LayerSlot;
}

/**
 * Expands every layer of a preset. Stamps that would overlap an earlier stamp are nudged outward
 * so each target stays distinct, and everything is clamped inside the crust limit.
 */
export function expandPreset(preset: BonusPreset): ExpandedStamp[] {
  const stamps: ExpandedStamp[] = [];
  for (const layer of preset.layers) {
    for (const point of expandPattern(layer.pattern, layer.count, layer.offsetDeg ?? 0)) {
      let { x, y } = point;
      if (stamps.some((s) => Math.hypot(s.x - x, s.y - y) < 0.14)) {
        const angle = Math.atan2(y, x) + toRad(22);
        const radius = Math.min(CRUST_LIMIT - 0.05, Math.hypot(x, y) + 0.14);
        x = Math.cos(angle) * radius;
        y = Math.sin(angle) * radius;
      }
      const length = Math.hypot(x, y);
      if (length > CRUST_LIMIT) {
        x = (x / length) * CRUST_LIMIT;
        y = (y / length) * CRUST_LIMIT;
      }
      stamps.push({ slot: layer.slot, x, y });
    }
  }
  return stamps;
}
