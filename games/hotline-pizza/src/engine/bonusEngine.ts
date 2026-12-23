import { BONUS_PRESETS, expandPreset, type LayerSlot } from './bonusPresets';
import {
  BONUS_CRUST_RADIUS,
  BONUS_EXTRA_PENALTY,
  BONUS_PARTIAL_POINTS,
  BONUS_PARTIAL_RADIUS,
  BONUS_PERFECT_POINTS,
  BONUS_PERFECT_RADIUS,
  BONUS_PIZZAS,
  BONUS_POINTS_PER_SECOND,
} from './constants';
import { seedFromString, shuffle } from './prng';
import type { Point } from './types';

export interface PlacedTopping extends Point {
  toppingId: string;
}

export interface BonusPizza {
  presetId: string;
  name: string;
  /** Target stamps in crust pixels, centered on the crust (radius = BONUS_CRUST_RADIUS). */
  targets: PlacedTopping[];
  toppings: string[];
}

/** Picks 5 reference pizzas, harder ones in later cities, using only toppings the player owns. */
export function buildBonusRound(cityIndex: number, owned: readonly string[], seed = 'bonus'): BonusPizza[] {
  const rng = { rngState: seedFromString(`${seed}:${cityIndex}`) };
  const start = Math.min(BONUS_PRESETS.length - BONUS_PIZZAS, Math.floor(cityIndex / 2));
  const window = BONUS_PRESETS.slice(start, start + BONUS_PIZZAS + 2);
  const presets = shuffle(rng, window)
    .slice(0, BONUS_PIZZAS)
    .sort((a, b) => BONUS_PRESETS.indexOf(a) - BONUS_PRESETS.indexOf(b));
  return presets.map((preset) => {
    const pool = shuffle(rng, owned);
    const slotTopping: Record<LayerSlot, string> = {
      A: pool[0],
      B: pool[1 % pool.length],
      C: pool[2 % pool.length],
    };
    const targets = expandPreset(preset).map((stamp) => ({
      toppingId: slotTopping[stamp.slot],
      x: stamp.x * BONUS_CRUST_RADIUS,
      y: stamp.y * BONUS_CRUST_RADIUS,
    }));
    return {
      presetId: preset.id,
      name: preset.name,
      targets,
      toppings: [...new Set(targets.map((t) => t.toppingId))],
    };
  });
}

export interface PizzaScore {
  perfect: number;
  partial: number;
  missed: number;
  extra: number;
  points: number;
}

/** Matches placed toppings to targets of the same kind, closest pairs first. */
export function scorePizza(targets: readonly PlacedTopping[], placed: readonly PlacedTopping[]): PizzaScore {
  const pairs: Array<{ t: number; p: number; d: number }> = [];
  targets.forEach((target, t) => {
    placed.forEach((stamp, p) => {
      if (stamp.toppingId !== target.toppingId) return;
      const d = Math.hypot(stamp.x - target.x, stamp.y - target.y);
      if (d <= BONUS_PARTIAL_RADIUS) pairs.push({ t, p, d });
    });
  });
  pairs.sort((a, b) => a.d - b.d);
  const usedT = new Set<number>();
  const usedP = new Set<number>();
  let perfect = 0;
  let partial = 0;
  for (const pair of pairs) {
    if (usedT.has(pair.t) || usedP.has(pair.p)) continue;
    usedT.add(pair.t);
    usedP.add(pair.p);
    if (pair.d <= BONUS_PERFECT_RADIUS) perfect++;
    else partial++;
  }
  const missed = targets.length - perfect - partial;
  const extra = placed.length - usedP.size;
  const points = Math.max(
    0,
    perfect * BONUS_PERFECT_POINTS + partial * BONUS_PARTIAL_POINTS - extra * BONUS_EXTRA_PENALTY,
  );
  return { perfect, partial, missed, extra, points };
}

/** How many of each topping the player still needs to place. */
export function remainingCounts(
  targets: readonly PlacedTopping[],
  placed: readonly PlacedTopping[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of targets) counts[t.toppingId] = (counts[t.toppingId] ?? 0) + 1;
  for (const p of placed) if (p.toppingId in counts) counts[p.toppingId]--;
  return counts;
}

/** Share of all target stamps matched across served pizzas (close matches count half, extras subtract). */
export function roundAccuracy(scores: readonly PizzaScore[]): number {
  const targets = scores.reduce((sum, s) => sum + s.perfect + s.partial + s.missed, 0);
  if (targets === 0) return 0;
  const earned = scores.reduce((sum, s) => sum + s.perfect + s.partial * 0.5 - s.extra * 0.25, 0);
  return Math.max(0, Math.min(1, earned / targets));
}

/** Leftover seconds score only when every pizza was served, scaled by accuracy so rushing doesn't pay. */
export function timeBonus(secondsLeft: number, finishedAll: boolean, accuracy = 1): number {
  if (!finishedAll) return 0;
  return Math.round(Math.floor(Math.max(0, secondsLeft)) * BONUS_POINTS_PER_SECOND * accuracy);
}
