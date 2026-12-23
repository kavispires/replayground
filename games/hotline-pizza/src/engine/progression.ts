import { CITIES } from './cities';
import { TOPPINGS } from './toppings';

/**
 * Builds the "pick 1 of 3" choices after clearing a city: its unowned signature toppings first,
 * then the earliest unowned toppings from the catalog. Empty once everything is owned.
 */
export function unlockChoices(cityIndex: number, owned: readonly string[]): string[] {
  const ownedSet = new Set(owned);
  const choices = CITIES[cityIndex].unlockPool.filter((id) => !ownedSet.has(id));
  for (const topping of TOPPINGS) {
    if (choices.length >= 3) break;
    if (!ownedSet.has(topping.id) && !choices.includes(topping.id)) choices.push(topping.id);
  }
  return choices.slice(0, 3);
}
