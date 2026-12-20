export function generateSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) =>
    value.toString(16).padStart(8, '0'),
  ).join('');
}

export function seedNumber(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function random(rng: number): { value: number; rng: number } {
  const next = (rng + 0x6d2b79f5) >>> 0;
  let value = Math.imul(next ^ (next >>> 15), next | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return { rng: next, value: ((value ^ (value >>> 14)) >>> 0) / 4294967296 };
}

export function shuffle<T>(items: T[], rng: number): { items: T[]; rng: number } {
  const result = [...items];
  let cursor = rng;
  for (let i = result.length - 1; i > 0; i--) {
    const draw = random(cursor);
    cursor = draw.rng;
    const j = Math.floor(draw.value * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return { items: result, rng: cursor };
}
