import type { CardDefinition } from '../engine/types';
import database from './cards.json';

export const CARDS: CardDefinition[] = database.cards;
export const BUTTON_CARDS = CARDS.filter((card) => card.isButtonCard);
export const CAMEO_CARDS = CARDS.filter((card) => card.isCameo);
export const STARTER_PACKS = database.starterPacks;
export const SEASONS = database.seasons.map((season) => ({
  ...season,
  themeColor: season.id === 1 ? '#efb45b' : '#7acdb6',
}));
export const CARD_BY_ID = new Map(CARDS.map((card) => [card.id, card]));
export function definition(card: { cardId: string }): CardDefinition {
  const result = CARD_BY_ID.get(card.cardId);
  if (!result) throw new Error(`Unknown card: ${card.cardId}`);
  return result;
}
