/** Seeded mulberry32 whose whole state is one integer, so it lives inside the serializable game state. */

export function seedFromString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Advances `holder.rngState` and returns a float in [0, 1). */
export function random(holder: { rngState: number }): number {
  holder.rngState = (holder.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(holder.rngState ^ (holder.rngState >>> 15), 1 | holder.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(holder: { rngState: number }, maxExclusive: number): number {
  return Math.floor(random(holder) * maxExclusive);
}

export function randomRange(holder: { rngState: number }, min: number, max: number): number {
  return min + random(holder) * (max - min);
}

export function weightedPick<T>(holder: { rngState: number }, entries: readonly (readonly [T, number])[]): T {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random(holder) * total;
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries[entries.length - 1][0];
}

export function shuffle<T>(holder: { rngState: number }, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(holder, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function pick<T>(holder: { rngState: number }, items: readonly T[]): T {
  return items[randomInt(holder, items.length)];
}
