import type { Code, Digit } from './types';

export const DIGITS: readonly Digit[] = [1, 2, 3, 4, 5];

export const ALL_CODES: readonly Code[] = (() => {
  const list: Code[] = [];
  for (const b of DIGITS) for (const y of DIGITS) for (const p of DIGITS) list.push([b, y, p]);
  return list;
})();

export const ALL_CODES_MASK = (1n << 125n) - 1n;

export const codeToIndex = ([b, y, p]: Code): number => (b - 1) * 25 + (y - 1) * 5 + (p - 1);

export const indexToCode = (index: number): Code => ALL_CODES[index];

export const codeBit = (code: Code): bigint => 1n << BigInt(codeToIndex(code));

export const codesEqual = (a: Code, b: Code): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export const formatCode = (code: Code): string => code.join('');

export function popcount(mask: bigint): number {
  let count = 0;
  let m = mask;
  while (m > 0n) {
    m &= m - 1n;
    count++;
  }
  return count;
}

export const isPowerOfTwo = (mask: bigint): boolean => mask > 0n && (mask & (mask - 1n)) === 0n;

export function maskToIndices(mask: bigint): number[] {
  const indices: number[] = [];
  for (let i = 0; i < 125; i++) if ((mask >> BigInt(i)) & 1n) indices.push(i);
  return indices;
}

export const maskToCodes = (mask: bigint): Code[] => maskToIndices(mask).map(indexToCode);

export function maskOf(test: (code: Code) => boolean): bigint {
  let mask = 0n;
  ALL_CODES.forEach((code, index) => {
    if (test(code)) mask |= 1n << BigInt(index);
  });
  return mask;
}

const intersect = (masks: readonly bigint[], skip = -1) =>
  masks.reduce((acc, mask, index) => (index === skip ? acc : acc & mask), ALL_CODES_MASK);

/** True when the masks pin down exactly one code and dropping any one of them leaves several. */
export function isUniqueAndMinimal(masks: readonly bigint[]): boolean {
  if (!isPowerOfTwo(intersect(masks))) return false;
  return masks.every((_, index) => !isPowerOfTwo(intersect(masks, index)));
}
