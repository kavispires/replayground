import { CARDS, definition } from '../data/seasons';
import { emptyState } from '../engine/deckBuilder';
import { calculateFame, minimumTurnFame } from '../engine/fameCalculator';
import type { CardDefinition, CardInstance, GameState } from '../engine/types';
import type { Archetype } from './config';
import { owned } from './world';

export function boardFame(state: GameState) {
  const score = (die: number) => {
    const sample = state.spotlightDie === null ? { ...state, spotlightDie: die } : state;
    return Math.max(
      minimumTurnFame(sample),
      Object.values(calculateFame(sample)).reduce((total, value) => total + value, 0),
    );
  };
  return state.spotlightDie === null
    ? [1, 2, 3, 4, 5, 6].reduce((total, die) => total + score(die), 0) / 6
    : score(state.spotlightDie);
}
export function matches(card: CardDefinition, archetype: Archetype) {
  const ability = card.ability;
  const types = [
    ability?.type,
    ability?.onPlace?.type,
    ability?.onHire?.type,
    ability?.onDismiss?.type,
    ability?.onPostGrid?.type,
  ].filter((type) => type !== undefined);
  switch (archetype) {
    case 'fly':
      return card.tags.includes('FLY');
    case 'recall':
      return types.some((type) => type.includes('RECALL'));
    case 'hibernate':
      return !!card.persistentHibernate || types.some((type) => /HIBERNATE|RETAINED_CARDS/.test(type));
    case 'swap':
      return types.some((type) => type.includes('SWAP'));
    case 'spotlight':
      return card.tags.includes('SPOTLIGHT');
    case 'royalties':
      return types.some((type) => /ROYALT|COIN|PAY_OR|WALLET|SPEND_FOR_FAME/.test(type));
  }
}

let values: Map<string, number> | undefined;
function staticValues() {
  const map = new Map<string, number>();
  const generic = CARDS.filter(
    (card) => card.season && !card.isCameo && [3, 6, 9, 12, 15].includes(card.rank),
  );
  for (const data of CARDS) {
    let fame = 0;
    for (let slot = 0; slot < 6; slot++) {
      for (let die = 1; die <= 6; die++) {
        const state = emptyState();
        state.spotlightDie = die;
        state.royalties = 2;
        state.round = 4;
        state.grid = Array.from({ length: 6 }, (_, index) => {
          const other = index === slot ? data : generic[(slot * 7 + index * 3) % generic.length];
          return {
            row: Math.floor(index / 3),
            col: index % 3,
            stack: [
              { cardId: other.id, instanceId: `generic-${index}`, faceUp: true, placedOrder: index + 1 },
            ],
          };
        });
        state.playerDeck = state.grid
          .slice(0, 3)
          .flatMap((cell, index) =>
            cell.stack.map((card) => ({ ...card, instanceId: `generic-deck-${index}` })),
          );
        state.dismissedPile = CARDS.filter((card) => card.isStarter)
          .slice(0, 2)
          .map((card, i) => ({
            cardId: card.id,
            instanceId: `dismissed-${i}`,
            faceUp: true,
            placedOrder: 0,
          }));
        fame += calculateFame(state)[`generic-${slot}`] ?? 0;
      }
    }
    const type = data.ability?.type ?? '';
    let utility = data.tags.includes('FLY') ? 1.5 : 0;
    if (/STACK|ABOVE|ROW_ABOVE/.test(type)) utility += 1;
    if (/HIBERNATE/.test(type) || data.persistentHibernate) utility += 1.5;
    if (/RECALL|WAKE/.test(type)) utility += 1;
    if (/DISMISS|RETURN_PREVIOUS/.test(type) && !/SELF|AFTER_MARKET/.test(type)) utility += 0.6;
    if (/ROYALT|COINS/.test(type)) utility += 0.8;
    if (/SWAP|RECHARGE_BUTTON/.test(type)) utility += 0.5;
    let value = fame / 36 + utility;
    if (type === 'FLIP_SELF_AND_STACK_PREVIOUS') value = data.baseFame * 0.25 + 1;
    if (type === 'FLIP_SELF') value = data.baseFame * 0.25;
    if (/FLIP_PREVIOUS/.test(type)) value -= 1;
    if (type === 'PAY_OR_FLIP') value *= 0.7;
    map.set(data.id, value);
  }
  return map;
}
export function ev(card: CardInstance | CardDefinition) {
  values ??= staticValues();
  const id = 'cardId' in card ? card.cardId : card.id;
  const value = values.get(id);
  if (value === undefined) throw new Error(`No static EV for ${id}.`);
  return value;
}
export function deckEV(state: GameState) {
  const cards = owned(state).filter(
    (card) => !definition(card).isCameo || !state.cameoUsedIds.includes(card.instanceId),
  );
  return cards.length ? (cards.reduce((total, card) => total + ev(card), 0) / cards.length) * 6 : 0;
}
