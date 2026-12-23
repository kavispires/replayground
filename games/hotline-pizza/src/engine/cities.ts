import {
  LAYOUT_JITTER,
  MIN_KITCHEN_SPACING,
  MIN_SLOT_SPACING,
  MIN_SLOT_TO_KITCHEN,
  SAFE_MARGIN,
} from './constants';
import { ARCHETYPE_UNLOCKS } from './customers';
import { randomRange, seedFromString, shuffle } from './prng';
import type { CityDefinition, CityTheme, CustomerSlot, LayoutTemplate, Point } from './types';

interface CityContent {
  id: string;
  name: string;
  theme: CityTheme;
  kitchens: number;
  slots: number;
  police: boolean;
  patience: number;
  unlockPool: string[];
}

const CONTENT: readonly CityContent[] = [
  {
    id: 'cloverdale',
    name: 'Cloverdale',
    theme: 'suburb',
    kitchens: 2,
    slots: 8,
    police: false,
    patience: 18,
    unlockPool: ['onion', 'olive'],
  },
  {
    id: 'maple_heights',
    name: 'Maple Heights',
    theme: 'suburb',
    kitchens: 2,
    slots: 9,
    police: true,
    patience: 16.5,
    unlockPool: ['tomato', 'bell_pepper'],
  },
  {
    id: 'riverton',
    name: 'Riverton',
    theme: 'metro',
    kitchens: 3,
    slots: 10,
    police: true,
    patience: 15,
    unlockPool: ['bacon', 'ham'],
  },
  {
    id: 'neon_midtown',
    name: 'Neon Midtown',
    theme: 'metro',
    kitchens: 3,
    slots: 11,
    police: true,
    patience: 14,
    unlockPool: ['meatball', 'corn'],
  },
  {
    id: 'palmside_cove',
    name: 'Palmside Cove',
    theme: 'beach',
    kitchens: 4,
    slots: 12,
    police: true,
    patience: 13,
    unlockPool: ['pineapple', 'anchovy'],
  },
  {
    id: 'coral_lagoon',
    name: 'Coral Lagoon',
    theme: 'beach',
    kitchens: 4,
    slots: 12,
    police: true,
    patience: 12.5,
    unlockPool: ['shrimp', 'lobster'],
  },
  {
    id: 'frostpine_camp',
    name: 'Frostpine Camp',
    theme: 'arctic',
    kitchens: 4,
    slots: 13,
    police: true,
    patience: 12,
    unlockPool: ['ice_cube', 'smoked_salmon'],
  },
  {
    id: 'glacier_village',
    name: 'Glacier Village',
    theme: 'arctic',
    kitchens: 5,
    slots: 13,
    police: true,
    patience: 11.5,
    unlockPool: ['marshmallow', 'chocolate'],
  },
  {
    id: 'rapids_crossing',
    name: 'Rapids Crossing',
    theme: 'metro',
    kitchens: 5,
    slots: 14,
    police: true,
    patience: 11.5,
    unlockPool: ['chicken_wing', 'french_fries'],
  },
  {
    id: 'sunburst_atoll',
    name: 'Sunburst Atoll',
    theme: 'beach',
    kitchens: 5,
    slots: 14,
    police: true,
    patience: 11,
    unlockPool: ['jalapeno', 'black_bean'],
  },
  {
    id: 'lunar_base_09',
    name: 'Lunar Base 09',
    theme: 'moon',
    kitchens: 6,
    slots: 15,
    police: true,
    patience: 11,
    unlockPool: ['rock_candy'],
  },
  {
    id: 'olympus_crater',
    name: 'Olympus Crater',
    theme: 'mars',
    kitchens: 6,
    slots: 16,
    police: true,
    patience: 10.5,
    unlockPool: ['gold_leaf'],
  },
];

const TEMPLATES: readonly LayoutTemplate[] = ['central_plaza', 'twin_avenues', 'bottom_boulevard'];

function row(count: number, centerX: number, y: number, spacing: number): Point[] {
  return Array.from({ length: count }, (_, i) => ({ x: centerX + (i - (count - 1) / 2) * spacing, y }));
}

function kitchenAnchors(template: LayoutTemplate, count: number): Point[] {
  switch (template) {
    case 'central_plaza':
      if (count <= 3) return row(count, 480, 260, 150);
      return [...row(Math.ceil(count / 2), 480, 215, 150), ...row(Math.floor(count / 2), 480, 345, 150)];
    case 'twin_avenues': {
      const columnYs: Record<number, number[]> = { 1: [270], 2: [200, 340], 3: [150, 280, 410] };
      const left = Math.ceil(count / 2);
      const right = count - left;
      return [
        ...columnYs[left].map((y) => ({ x: 90, y })),
        ...(columnYs[right] ?? []).map((y) => ({ x: 870, y })),
      ];
    }
    case 'bottom_boulevard':
      return boulevardRow(count).filter((_, i) => i !== boulevardPoliceIndex(count));
  }
}

function boulevardRow(kitchenCount: number): Point[] {
  const nodes = kitchenCount + 1;
  return Array.from({ length: nodes }, (_, i) => ({ x: 90 + (i * 780) / (nodes - 1), y: 440 }));
}

function boulevardPoliceIndex(kitchenCount: number): number {
  return Math.floor((kitchenCount + 1) / 2);
}

function policeAnchor(template: LayoutTemplate, kitchenCount: number): Point {
  switch (template) {
    case 'central_plaza':
      return kitchenCount <= 3 ? { x: 480, y: 410 } : { x: 480, y: 450 };
    case 'twin_avenues':
      return { x: 480, y: 100 };
    case 'bottom_boulevard':
      return boulevardRow(kitchenCount)[boulevardPoliceIndex(kitchenCount)];
  }
}

function houseCandidates(template: LayoutTemplate): Point[] {
  switch (template) {
    case 'central_plaza':
      return [
        ...row(7, 480, 100, 130),
        ...row(7, 480, 450, 130),
        { x: 90, y: 215 },
        { x: 90, y: 335 },
        { x: 870, y: 215 },
        { x: 870, y: 335 },
        { x: 210, y: 275 },
        { x: 750, y: 275 },
      ];
    case 'twin_avenues': {
      const columns = [210, 318, 426, 534, 642, 750];
      return columns.flatMap((x, i) =>
        (i % 2 === 0 ? [165, 285, 405] : [105, 225, 345, 450]).map((y) => ({ x, y })),
      );
    }
    case 'bottom_boulevard':
      return [...row(7, 480, 100, 130), ...row(6, 480, 210, 130), ...row(7, 480, 320, 130)];
  }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function inSafeArea(p: Point): boolean {
  return (
    p.x >= SAFE_MARGIN.minX && p.x <= SAFE_MARGIN.maxX && p.y >= SAFE_MARGIN.minY && p.y <= SAFE_MARGIN.maxY
  );
}

type NodeKind = 'kitchen' | 'police' | 'slot';

function minSpacing(a: NodeKind, b: NodeKind): number {
  if (a === 'slot' && b === 'slot') return MIN_SLOT_SPACING;
  if (a === 'slot' || b === 'slot') return MIN_SLOT_TO_KITCHEN;
  return MIN_KITCHEN_SPACING;
}

/**
 * Places anchors with a small seeded jitter, keeping every spacing rule against nodes already placed.
 * Falls back to the exact anchor, and skips anchors that cannot fit at all.
 */
function placeNodes(
  rng: { rngState: number },
  placed: Array<{ point: Point; kind: NodeKind }>,
  anchors: Point[],
  kind: NodeKind,
  limit: number,
): Point[] {
  const result: Point[] = [];
  for (const anchor of anchors) {
    if (result.length >= limit) break;
    const attempts: Point[] = [];
    for (let i = 0; i < 8; i++) {
      attempts.push({
        x: Math.round(anchor.x + randomRange(rng, -LAYOUT_JITTER, LAYOUT_JITTER)),
        y: Math.round(anchor.y + randomRange(rng, -LAYOUT_JITTER, LAYOUT_JITTER)),
      });
    }
    attempts.push({ x: anchor.x, y: anchor.y });
    const fit = attempts.find(
      (p) =>
        inSafeArea(p) && placed.every((other) => distance(p, other.point) >= minSpacing(kind, other.kind)),
    );
    if (!fit) continue;
    placed.push({ point: fit, kind });
    result.push(fit);
  }
  return result;
}

function buildCity(content: CityContent, index: number): CityDefinition {
  const layoutTemplate = TEMPLATES[index % TEMPLATES.length];
  const rng = { rngState: seedFromString(`city:${content.id}`) };
  const placed: Array<{ point: Point; kind: NodeKind }> = [];
  const kitchenSlots = placeNodes(
    rng,
    placed,
    kitchenAnchors(layoutTemplate, content.kitchens),
    'kitchen',
    content.kitchens,
  );
  const policeSlot = content.police
    ? (placeNodes(rng, placed, [policeAnchor(layoutTemplate, content.kitchens)], 'police', 1)[0] ?? null)
    : null;
  const houses = placeNodes(
    rng,
    placed,
    shuffle(rng, houseCandidates(layoutTemplate)),
    'slot',
    content.slots,
  );
  const customerSlots: CustomerSlot[] = houses
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((p, i) => ({ id: `${content.id}_s${i}`, x: p.x, y: p.y }));
  return {
    id: content.id,
    index,
    name: content.name,
    theme: content.theme,
    layoutTemplate,
    basePatienceSec: content.patience,
    kitchenSlots,
    policeSlot,
    customerSlots,
    unlockPool: content.unlockPool,
    newArchetypes: [...ARCHETYPE_UNLOCKS[index]],
  };
}

export const CITIES: readonly CityDefinition[] = CONTENT.map(buildCity);
export const CITY_COUNT = CITIES.length;
export const REQUIRED_SLOT_COUNTS: readonly number[] = CONTENT.map((c) => c.slots);
export const REQUIRED_KITCHEN_COUNTS: readonly number[] = CONTENT.map((c) => c.kitchens);
