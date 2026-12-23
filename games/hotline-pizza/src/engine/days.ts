import {
  GOAL_FACTOR,
  MAX_CONCURRENT_ORDERS,
  SPAWN_MAX_BASE,
  SPAWN_MAX_SLOPE,
  SPAWN_MIN_BASE,
  SPAWN_MIN_FLOOR,
  SPAWN_MIN_SLOPE,
} from './constants';
import { getAllowedArchetypesForCity } from './customers';
import type { CityDefinition, DayDefinition, GameMode } from './types';

/** Splits a day's orders into waves for Memory and Simon Says (starts at 3–4, ramps to 7–9). */
export function partitionWaves(totalOrders: number, cityIndex: number): number[] {
  const waveBase = Math.min(8, 3 + Math.floor(cityIndex / 2));
  const waveSizes: number[] = [];
  let remaining = totalOrders;
  let w = 0;
  while (remaining > 0) {
    const size = Math.min(remaining, Math.min(9, waveBase + Math.floor(w / 2)));
    waveSizes.push(size);
    remaining -= size;
    w++;
  }
  return waveSizes;
}

export function generateDayDefinition(
  city: CityDefinition,
  dayNumber: 1 | 2 | 3,
  mode: GameMode = 'speed',
): DayDefinition {
  const globalDay = city.index * 3 + dayNumber;
  const allowedArchetypes = getAllowedArchetypesForCity(city.index);
  const id = `${city.id}_d${dayNumber}`;

  if (globalDay === 1) {
    return {
      id,
      cityId: city.id,
      dayNumber,
      globalDay,
      totalOrders: 8,
      cashGoal: mode === 'speed' ? 200 : 150,
      spawnIntervalSec: { min: 2.8, max: 3.8 },
      maxConcurrentOrders: 3,
      allowedArchetypes,
      criminalChance: 0,
      waveSizes: partitionWaves(8, city.index),
    };
  }

  const totalOrders = Math.min(36, 10 + Math.floor(globalDay * 0.72));
  const avgPayoutPerOrder = 45 + city.index * 16;
  const cashGoal = Math.round((totalOrders * avgPayoutPerOrder * GOAL_FACTOR[mode]) / 50) * 50;
  const minInterval = Math.max(SPAWN_MIN_FLOOR, SPAWN_MIN_BASE - globalDay * SPAWN_MIN_SLOPE);
  const maxInterval = Math.max(minInterval + 0.5, SPAWN_MAX_BASE - globalDay * SPAWN_MAX_SLOPE);
  const maxConcurrentOrders = Math.min(
    city.customerSlots.length - 1,
    MAX_CONCURRENT_ORDERS,
    3 + Math.floor(globalDay / 4),
  );
  const criminalChance = city.policeSlot ? Math.min(0.22, 0.08 + city.index * 0.012) : 0;

  return {
    id,
    cityId: city.id,
    dayNumber,
    globalDay,
    totalOrders,
    cashGoal,
    spawnIntervalSec: { min: Number(minInterval.toFixed(2)), max: Number(maxInterval.toFixed(2)) },
    maxConcurrentOrders,
    allowedArchetypes,
    criminalChance: Number(criminalChance.toFixed(3)),
    waveSizes: partitionWaves(totalOrders, city.index),
  };
}
