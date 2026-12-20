import { describe, expect, it } from 'vitest';
import { CARDS, CRITERION_MASKS, getCard } from './cards';
import { ALL_CODES, ALL_CODES_MASK, codeBit, popcount } from './codes';
import type { Code } from './types';

const code = (text: string) => text.split('').map(Number) as unknown as Code;
const passing = (cardId: number, text: string) =>
  getCard(cardId)
    .criteria.filter((criterion) => criterion.test(code(text)))
    .map((criterion) => criterion.shortLabel);

describe('criteria catalog', () => {
  it('has 48 cards with unique criterion IDs and 2–9 criteria each', () => {
    expect(CARDS.map((c) => c.id)).toEqual(Array.from({ length: 48 }, (_, i) => i + 1));
    const ids = CARDS.flatMap((c) => c.criteria.map((criterion) => criterion.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CARDS) {
      expect(c.criteria.length).toBeGreaterThanOrEqual(2);
      expect(c.criteria.length).toBeLessThanOrEqual(9);
      expect(c.tier).toBe(c.id <= 25 ? 'standard' : 'advanced');
    }
  });

  it('passes each code on at most one criterion per standard card (exactly one except 14–15)', () => {
    for (const c of CARDS.filter((card) => card.mutuallyExclusive)) {
      for (const candidate of ALL_CODES) {
        const matches = c.criteria.filter((criterion) => criterion.test(candidate)).length;
        expect(matches, `card ${c.id}`).toBeLessThanOrEqual(1);
        if (c.id !== 14 && c.id !== 15) expect(matches, `card ${c.id}`).toBe(1);
      }
    }
  });

  it('precomputes a mask that agrees with every predicate', () => {
    for (const criterion of CARDS.flatMap((c) => c.criteria)) {
      const mask = CRITERION_MASKS.get(criterion.id) ?? 0n;
      expect(mask & ~ALL_CODES_MASK).toBe(0n);
      for (const candidate of ALL_CODES)
        expect((mask & codeBit(candidate)) !== 0n).toBe(criterion.test(candidate));
    }
  });

  it('never contains a criterion that passes or fails every code', () => {
    for (const mask of CRITERION_MASKS.values()) {
      expect(popcount(mask)).toBeGreaterThan(0);
      expect(mask).not.toBe(ALL_CODES_MASK);
    }
  });
});

describe('rulebook edge cases', () => {
  it('card 20 distinguishes none, pair and triple', () => {
    expect(passing(20, '125')).toEqual(['no repeat']);
    expect(passing(20, '121')).toEqual(['a pair']);
    expect(passing(20, '335')).toEqual(['a pair']);
    expect(passing(20, '222')).toEqual(['a triple']);
  });

  it('card 21 never counts a triple as a pair', () => {
    expect(passing(21, '313')).toEqual(['a pair']);
    expect(passing(21, '231')).toEqual(['no pair']);
    expect(passing(21, '333')).toEqual(['no pair']);
  });

  it('card 22 only accepts strictly monotonic order', () => {
    expect(passing(22, '135')).toEqual(['▲ < ■ < ●']);
    expect(passing(22, '541')).toEqual(['▲ > ■ > ●']);
    expect(passing(22, '223')).toEqual(['no order']);
    expect(passing(22, '444')).toEqual(['no order']);
  });

  it('card 24 checks adjacent ascending steps only', () => {
    expect(passing(24, '345')).toEqual(['3 in a row ↗']);
    expect(passing(24, '312')).toEqual(['2 in a row ↗']);
    expect(passing(24, '235')).toEqual(['2 in a row ↗']);
    expect(passing(24, '132')).toEqual(['none ↗']);
    expect(passing(24, '135')).toEqual(['none ↗']);
  });

  it('card 25 needs one direction for a three-digit run', () => {
    expect(passing(25, '123')).toEqual(['3 in a row']);
    expect(passing(25, '543')).toEqual(['3 in a row']);
    expect(passing(25, '121')).toEqual(['2 in a row']);
    expect(passing(25, '232')).toEqual(['2 in a row']);
    expect(passing(25, '312')).toEqual(['2 in a row']);
    expect(passing(25, '254')).toEqual(['2 in a row']);
    expect(passing(25, '135')).toEqual(['none']);
    expect(passing(25, '531')).toEqual(['none']);
  });

  it('cards 14–15 are strict while 34–35 allow ties', () => {
    expect(passing(14, '113')).toEqual([]);
    expect(passing(34, '113')).toEqual(['▲ ≤ others', '■ ≤ others']);
    expect(passing(15, '133')).toEqual([]);
    expect(passing(35, '133')).toEqual(['■ ≥ others', '● ≥ others']);
    expect(passing(34, '444')).toHaveLength(3);
  });

  it('advanced cards can pass several criteria at once (the X paradox)', () => {
    expect(passing(36, '444')).toEqual(['sum ÷ 3', 'sum ÷ 4']);
    expect(passing(26, '125')).toEqual(['▲ < 3', '■ < 3']);
    expect(getCard(36).mutuallyExclusive).toBe(false);
  });
});
