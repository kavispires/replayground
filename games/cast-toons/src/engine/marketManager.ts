import { definition } from '../data/seasons';
import { adjacent, locate, note } from './helpers';
import { availableMoney } from './roundMechanics';
import type { CardInstance, GameState } from './types';

export function hireCost(state: GameState, index: number) {
  return Math.max(0, state.prices[index] - state.hireDiscount);
}

export function forcedHireTarget(state: GameState): CardInstance | undefined {
  if (state.phase !== 'MARKET' || state.actionsRemaining < 1) return;
  return (
    state.market.find(
      (card, index) =>
        card && definition(card).flags.mustBeHired && hireCost(state, index) <= availableMoney(state),
    ) ?? undefined
  );
}

export function insertMarketCard(state: GameState, card: CardInstance) {
  card.faceUp = true;
  const cards = state.market.filter((item): item is CardInstance => item !== null);
  const index = cards.findIndex((item) => definition(item).rank > definition(card).rank);
  cards.splice(index < 0 ? cards.length : index, 0, card);
  state.market = [...cards, ...Array.from({ length: state.prices.length - cards.length }, () => null)];
}
export function refillOne(state: GameState): boolean {
  if (state.market.every(Boolean)) return true;
  const card = state.toonDeck.shift();
  if (!card) {
    state.phase = 'GAME_OVER';
    state.result = 'defeat';
    note(state, 'The toon deck cannot refill the market. Your studio closes.');
    return false;
  }
  insertMarketCard(state, card);
  note(state, `${definition(card).name} arrived in the market.`);
  return false;
}
export function dismissCost(state: GameState, card: CardInstance) {
  const own = definition(card).ability;
  let cost = own?.type === 'DISMISS_COST_SELF' && typeof own.params.cost === 'number' ? own.params.cost : 5;
  for (const neighbor of adjacent(state, card.instanceId).filter((item) => item.faceUp)) {
    const ability = definition(neighbor).ability;
    if (ability?.type === 'DISMISS_COST_ADJACENT' && typeof ability.params.cost === 'number')
      cost = Math.min(cost, ability.params.cost);
  }
  const rats =
    locate(state, card.instanceId)?.stack.filter(
      (item) => item.faceUp && definition(item).ability?.type === 'STACK_ON_PREVIOUS_AND_DISMISS_DISCOUNT',
    ) ?? [];
  const discounted = Math.max(
    0,
    cost -
      state.dismissDiscount -
      rats.reduce((total, rat) => {
        const discount = definition(rat).ability?.params.discount;
        return total + (typeof discount === 'number' ? discount : 0);
      }, 0),
  );
  return discounted;
}
