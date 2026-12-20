import { definition } from '../data/seasons';
import { emit } from './telemetry';
import type { Ability, CardInstance, GameState, GridCell } from './types';

export function numberParam(ability: Ability, key: string): number {
  const value = ability.params[key];
  if (typeof value !== 'number') throw new Error(`${ability.type}: missing numeric ${key}`);
  return value;
}
export function stringParam(ability: Ability, key: string): string {
  const value = ability.params[key];
  if (typeof value !== 'string') throw new Error(`${ability.type}: missing string ${key}`);
  return value;
}
export function stringsParam(ability: Ability, key: string): string[] {
  const value = ability.params[key];
  if (!Array.isArray(value)) throw new Error(`${ability.type}: missing string array ${key}`);
  return value;
}
export const gridCards = (state: GameState) => orderedCells(state).flatMap((cell) => cell.stack);
export const orderedCells = (state: GameState) =>
  [...state.grid].sort((a, b) => a.row - b.row || a.col - b.col);
export const faceUpCards = (state: GameState) => gridCards(state).filter((card) => card.faceUp);
export const unicornActive = (state: GameState) =>
  faceUpCards(state).some(
    (card) => definition(card).name === 'Unicorn' && state.cameoUsedIds.includes(card.instanceId),
  );
export function tagWeight(state: GameState, card: CardInstance, tag: string) {
  if (!card.faceUp || !definition(card).tags.includes(tag)) return 0;
  return tag === 'FISH' && definition(card).name === 'Kraken' && state.cameoUsedIds.includes(card.instanceId)
    ? 3
    : 1;
}
export function collectGrid(state: GameState, preserveHibernation = false) {
  const retained = preserveHibernation
    ? state.grid.filter((cell) =>
        cell.stack.some(
          (card) =>
            (card.faceUp &&
              (definition(card).ability?.type === 'HIBERNATE_PERSISTENT' ||
                definition(card).persistentHibernate)) ||
            (state.hibernateUntil[card.instanceId] ?? 0) > state.round ||
            state.persistentHeldIds.includes(card.instanceId),
        ),
      )
    : [];
  const heldIds = new Set(retained.flatMap((cell) => cell.stack.map((card) => card.instanceId)));
  for (const card of gridCards(state)
    .reverse()
    .filter((card) => !heldIds.has(card.instanceId))) {
    card.faceUp = false;
    card.placedOrder = 0;
    state.playerDeck.push(card);
  }
  state.grid = retained;
  if (preserveHibernation) emit(state, { type: 'retained', count: heldIds.size });
}
export const locate = (state: GameState, id: string) =>
  state.grid.find((cell) => cell.stack.some((card) => card.instanceId === id));
export function adjacent(state: GameState, id: string): CardInstance[] {
  const origin = locate(state, id);
  if (!origin) return [];
  return state.grid
    .filter((cell) => Math.abs(cell.row - origin.row) + Math.abs(cell.col - origin.col) === 1)
    .flatMap((cell) => cell.stack);
}
export function diagonal(state: GameState, id: string): CardInstance[] {
  const origin = locate(state, id);
  if (!origin) return [];
  return state.grid
    .filter((cell) => Math.abs(cell.row - origin.row) === 1 && Math.abs(cell.col - origin.col) === 1)
    .flatMap((cell) => cell.stack);
}
export function surrounding(state: GameState, id: string): CardInstance[] {
  return [...adjacent(state, id), ...diagonal(state, id)];
}
export function canSwap(first: GridCell, second: GridCell): boolean {
  return (
    first !== second &&
    ![...first.stack, ...second.stack].some((card) => card.faceUp && definition(card).flags.cannotBeMoved)
  );
}
export function swapSlots(state: GameState, first: GridCell, second: GridCell) {
  if (!canSwap(first, second)) {
    note(
      state,
      first === second
        ? 'The swap targets the same slot; nothing moves.'
        : 'An anchored card prevents the swap.',
    );
    return false;
  }
  [first.stack, second.stack] = [second.stack, first.stack];
  emit(state, { type: 'swap' });
  for (const card of [...first.stack, ...second.stack])
    if (!state.movedIds.includes(card.instanceId)) state.movedIds.push(card.instanceId);
  note(state, 'The entire contents of two slots swapped.');
  return true;
}
export function flipCard(state: GameState, card: CardInstance) {
  if (!card.faceUp) {
    note(state, `${definition(card).name} is already face down.`);
    return false;
  }
  if (card.faceUp && definition(card).flags.cannotBeFlipped) {
    note(state, `${definition(card).name} cannot be flipped.`);
    return false;
  }
  card.faceUp = false;
  note(state, `${definition(card).name} flipped face down.`);
  return true;
}
export function cellAt(state: GameState, row: number, col: number): GridCell {
  let cell = state.grid.find((cell) => cell.row === row && cell.col === col);
  if (!cell) {
    cell = { row, col, stack: [] };
    state.grid.push(cell);
  }
  return cell;
}
export function bonusCell(state: GameState, col: number, direction: 'above' | 'below'): GridCell {
  const rows = state.grid.filter((cell) => cell.col === col && cell.stack.length).map((cell) => cell.row);
  const row = direction === 'above' ? Math.min(0, ...rows) - 1 : Math.max(1, ...rows) + 1;
  return cellAt(state, row, col);
}
export function moveCard(state: GameState, card: CardInstance, target: GridCell, actor = card) {
  const origin = locate(state, card.instanceId);
  if (origin === target) return;
  if (actor.instanceId !== card.instanceId && card.faceUp && definition(card).flags.cannotBeMoved) {
    note(state, `${definition(card).name} cannot be moved by another card.`);
    return;
  }
  if (origin) origin.stack = origin.stack.filter((item) => item.instanceId !== card.instanceId);
  if (origin && !state.movedIds.includes(card.instanceId)) state.movedIds.push(card.instanceId);
  target.stack.push(card);
}
export function previousCard(state: GameState, card: CardInstance) {
  return gridCards(state)
    .filter((other) => other.placedOrder < card.placedOrder)
    .sort((a, b) => b.placedOrder - a.placedOrder)[0];
}
export function recordPlacement(state: GameState, card: CardInstance) {
  card.placedOrder = ++state.order;
  state.placementHistory.push({ instanceId: card.instanceId, rank: definition(card).rank });
}
export function hibernate(state: GameState, card: CardInstance) {
  state.hibernateUntil[card.instanceId] = state.round + 1;
  note(state, `${definition(card).name}'s stack will hibernate next round.`);
}
export function rewardOnce(state: GameState, key: string, effect: () => void) {
  if (state.rewardedIds.includes(key)) return;
  state.rewardedIds.push(key);
  effect();
}
export function gainRoyalties(state: GameState, amount: number) {
  state.earnedRoyalties += amount;
  note(state, `Earned ${amount} Royalt${amount === 1 ? 'y' : 'ies'}; available next round.`);
}
export function note(state: GameState, message: string) {
  state.log = [...state.log.slice(-79), message];
}
export function marketDismissible(card: CardInstance) {
  return card.faceUp && !definition(card).flags.cannotBeDismissed;
}
export function dismissible(card: CardInstance) {
  return marketDismissible(card) && !definition(card).flags.requiresFameDismissal;
}
export function queueTrigger(state: GameState, card: CardInstance, event: 'ON_HIRE' | 'ON_DISMISS') {
  const ability = definition(card).ability;
  if (
    ability?.trigger === event ||
    (event === 'ON_HIRE' && ability?.onHire) ||
    (event === 'ON_DISMISS' && ability?.onDismiss)
  ) {
    state.triggers.push({ cardId: card.cardId, instanceId: card.instanceId, event });
  }
}
export function returnable(card: CardInstance) {
  return !card.faceUp || !definition(card).flags.cannotBeReturned;
}
export function dismissCard(
  state: GameState,
  card: CardInstance,
  options: { allowFaceDown?: boolean; paid?: boolean } = {},
) {
  if (definition(card).flags.requiresFameDismissal && !options.paid) {
    note(state, `${definition(card).name} can only be dismissed with fame.`);
    return false;
  }
  if (!marketDismissible(card) && !(options.allowFaceDown && !card.faceUp)) return false;
  const cell = locate(state, card.instanceId);
  if (cell) cell.stack = cell.stack.filter((item) => item.instanceId !== card.instanceId);
  state.playerDeck = state.playerDeck.filter((item) => item.instanceId !== card.instanceId);
  card.faceUp = true;
  state.dismissedPile.push(card);
  state.persistentHeldIds = state.persistentHeldIds.filter((id) => id !== card.instanceId);
  state.dismissedThisRound.push(card.instanceId);
  queueTrigger(state, card, 'ON_DISMISS');
  note(state, `${definition(card).name} was dismissed.`);
  return true;
}
export function returnCard(state: GameState, card: CardInstance) {
  if (!returnable(card)) return false;
  const cell = locate(state, card.instanceId);
  if (cell) cell.stack = cell.stack.filter((item) => item.instanceId !== card.instanceId);
  card.faceUp = false;
  state.playerDeck.push(card);
  note(state, `${definition(card).name} returned to the bottom of your deck.`);
  return true;
}
export function hireCard(state: GameState, card: CardInstance) {
  emit(state, { type: 'acquired', method: 'hire', cardId: card.cardId, instanceId: card.instanceId });
  const royalties = state.marketRoyalties[card.instanceId] ?? 0;
  if (royalties) {
    state.royalties += royalties;
    delete state.marketRoyalties[card.instanceId];
    note(state, `Collected ${royalties} already-matured market Royalties.`);
  }
  card.faceUp = false;
  state.playerDeck.push(card);
  queueTrigger(state, card, 'ON_HIRE');
  note(state, `${definition(card).name} joined your cast.`);
}
export function discardMarketCard(state: GameState, card: CardInstance) {
  if (state.marketRoyalties[card.instanceId]) {
    delete state.marketRoyalties[card.instanceId];
    note(state, 'Royalties on the discarded Market card returned to supply.');
  }
  state.toonDiscardPile.push(card);
}
export function random(state: { rng: number }) {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(cards: CardInstance[], state: { rng: number }) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
}
