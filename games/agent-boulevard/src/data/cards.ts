import type { CardDefinition, CardValue } from '../game/types';
import rawCards from './cards.json';

function isValue(value: unknown): value is CardValue {
  return value === 'WIN' || value === 'LOSE' || (typeof value === 'number' && Number.isSafeInteger(value));
}

export type CatalogResult = { cards: CardDefinition[]; errors: string[] };

export function validateCatalog(raw: unknown): CatalogResult {
  const errors: string[] = [];
  const cards: CardDefinition[] = [];
  if (!Array.isArray(raw)) return { cards, errors: ['cards.json must contain an array of nine entries.'] };
  if (raw.length !== 9) errors.push('cards.json must contain exactly nine entries.');
  const ids = new Set<string>();
  const names = new Set<string>();
  raw.forEach((entry: unknown, index) => {
    const label = `Card ${index + 1}`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`${label}: expected an object.`);
      return;
    }
    if (
      !('id' in entry && typeof entry.id === 'string' && entry.id.trim()) ||
      !('name' in entry && typeof entry.name === 'string' && entry.name.trim()) ||
      !('imageId' in entry && typeof entry.imageId === 'string') ||
      !('color' in entry && typeof entry.color === 'string' && /^#[0-9a-f]{6}$/i.test(entry.color)) ||
      !('quantity' in entry && typeof entry.quantity === 'number' && Number.isSafeInteger(entry.quantity)) ||
      entry.quantity < 0 ||
      !(
        'values' in entry &&
        Array.isArray(entry.values) &&
        entry.values.length >= 1 &&
        entry.values.length <= 3
      ) ||
      entry.values.length < Math.min(Math.max(entry.quantity, 1), 3) ||
      !entry.values.every(isValue)
    ) {
      errors.push(
        `${label}: fill name, id, reachable integer/WIN/LOSE tiers (up to three), nonnegative quantity, imageId and a #RRGGBB color.`,
      );
      return;
    }
    if (ids.has(entry.id)) errors.push(`${label}: duplicate id "${entry.id}".`);
    if (names.has(entry.name.trim())) errors.push(`${label}: duplicate name "${entry.name.trim()}".`);
    ids.add(entry.id);
    names.add(entry.name.trim());
    cards.push({
      id: entry.id,
      name: entry.name.trim(),
      imageId: entry.imageId.trim(),
      color: entry.color,
      quantity: entry.quantity,
      values: [entry.values[0], entry.values[1] ?? entry.values[0], entry.values[2] ?? entry.values.at(-1)],
    });
  });
  const total = cards.reduce((sum, card) => sum + card.quantity, 0);
  if (!Number.isSafeInteger(total) || total < 8) errors.push('The deck must contain at least eight cards.');
  if (cards.filter((card) => card.quantity > 0).length < 2)
    errors.push('At least two differently named card types must have positive quantities.');
  return { cards, errors };
}

export const catalogResult = validateCatalog(rawCards);
export const catalogFingerprint = (cards: CardDefinition[]): string =>
  JSON.stringify(
    cards.map(({ id, name, values, quantity, imageId }) => ({ id, name, values, quantity, imageId })),
  );
