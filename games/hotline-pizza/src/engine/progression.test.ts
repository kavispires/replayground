import { describe, expect, it } from 'vitest';
import { buildBonusRound, remainingCounts, roundAccuracy, scorePizza, timeBonus } from './bonusEngine';
import { STARTING_TOPPINGS } from './constants';
import { unlockChoices } from './progression';
import { TOPPINGS } from './toppings';

describe('unlockChoices', () => {
  it('offers signature toppings first, then the earliest unowned ones', () => {
    expect(unlockChoices(0, STARTING_TOPPINGS)).toEqual(['onion', 'olive', 'tomato']);
    expect(unlockChoices(10, [...STARTING_TOPPINGS, 'onion'])).toEqual(['rock_candy', 'olive', 'tomato']);
  });

  it('is empty once every topping is owned', () => {
    expect(
      unlockChoices(
        3,
        TOPPINGS.map((t) => t.id),
      ),
    ).toEqual([]);
  });
});

describe('bonus round', () => {
  const round = buildBonusRound(4, [...STARTING_TOPPINGS, 'onion']);

  it('builds 5 pizzas from owned toppings', () => {
    expect(round).toHaveLength(5);
    for (const pizza of round) {
      for (const t of pizza.targets) expect([...STARTING_TOPPINGS, 'onion']).toContain(t.toppingId);
    }
  });

  it('scores perfect, partial, missed and extra stamps', () => {
    const targets = [
      { toppingId: 'cheese', x: 0, y: 0 },
      { toppingId: 'cheese', x: 80, y: 0 },
      { toppingId: 'pepperoni', x: 0, y: 80 },
    ];
    const placed = [
      { toppingId: 'cheese', x: 5, y: 5 },
      { toppingId: 'cheese', x: 105, y: 0 },
      { toppingId: 'pepperoni', x: -80, y: -80 },
    ];
    expect(scorePizza(targets, placed)).toEqual({ perfect: 1, partial: 1, missed: 1, extra: 1, points: 125 });
    expect(remainingCounts(targets, placed)).toEqual({ cheese: 0, pepperoni: 0 });
  });

  it('only awards the time bonus when every pizza is served, scaled by accuracy', () => {
    expect(timeBonus(12.7, true)).toBe(1200);
    expect(timeBonus(12.7, false)).toBe(0);
    const sloppy = [{ perfect: 1, partial: 0, missed: 3, extra: 0, points: 100 }];
    expect(roundAccuracy(sloppy)).toBe(0.25);
    expect(timeBonus(40, true, roundAccuracy(sloppy))).toBe(1000);
    expect(roundAccuracy([{ perfect: 0, partial: 0, missed: 0, extra: 0, points: 0 }])).toBe(0);
  });
});
