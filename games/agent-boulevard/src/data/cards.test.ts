import { describe, expect, it } from 'vitest';
import { testCatalog } from '../test/fixtures';
import { catalogFingerprint, validateCatalog } from './cards';

describe('catalog configuration', () => {
  it('blocks an unconfigured catalog without tying tests to user-edited production data', () => {
    const blank = testCatalog().map((card) => ({ ...card, name: '', quantity: 0, imageId: '' }));
    expect(validateCatalog(blank).errors.length).toBeGreaterThan(0);
  });
  it('accepts a fully configured catalog with text-only artwork', () => {
    expect(validateCatalog(testCatalog()).errors).toEqual([]);
  });
  it('preserves valid colors while excluding cosmetic changes from save compatibility', () => {
    const cards = testCatalog();
    const fingerprint = catalogFingerprint(cards);
    cards[0].color = '#f472b6';
    const result = validateCatalog(cards);
    expect(result.errors).toEqual([]);
    expect(result.cards[0].color).toBe('#f472b6');
    expect(catalogFingerprint(result.cards)).toBe(fingerprint);
  });
  it.each([undefined, 'red', '#12345Z', '#fff'])('rejects invalid color %s', (color) => {
    const raw = testCatalog().map((card, index) => (index === 0 ? { ...card, color } : card));
    expect(validateCatalog(raw).errors.join(' ')).toContain('#RRGGBB color');
  });
  it('reports malformed tiers, duplicate names and inadequate decks', () => {
    const cards = testCatalog();
    cards[0].values = [1, 2, Number.NaN];
    cards[1].name = cards[2].name;
    cards.forEach((card) => {
      card.quantity = 0;
    });
    const errors = validateCatalog(cards).errors.join(' ');
    expect(errors).toContain('integer/WIN/LOSE');
    expect(errors).toContain('duplicate name');
    expect(errors).toContain('at least eight');
    expect(errors).toContain('positive quantities');
  });
  it('accepts one tier for single-copy or disabled cards but requires all reachable tiers', () => {
    const raw = testCatalog().map((card, index) =>
      index === 0 ? { ...card, quantity: 1, values: [4] } : card,
    );
    expect(validateCatalog(raw).cards[0].values).toEqual([4, 4, 4]);
    expect(validateCatalog(raw).errors).toEqual([]);
    raw[0].quantity = 3;
    expect(validateCatalog(raw).errors.join(' ')).toContain('reachable');
  });
});
