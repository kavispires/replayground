import { definition } from '../data/seasons';
import { poolDetails } from '../engine/deckBuilder';
import { applyGameAction, isAutomatic } from '../engine/gameReducer';
import { gridCards, marketDismissible, shuffle, unicornActive } from '../engine/helpers';
import { dismissCost, forcedHireTarget, hireCost } from '../engine/marketManager';
import { availableMoney } from '../engine/roundMechanics';
import type { CardInstance, GameAction, GameState } from '../engine/types';

export type Action = Exclude<GameAction, { type: 'START' | 'RESET' }>;
export type MarketAction = Extract<Action, { type: 'HIRE' | 'DISMISS' }>;
export type Chooser = (state: GameState) => string[];

export function copy(state: GameState) {
  const result = structuredClone(state);
  delete result.events;
  result.log = [];
  return result;
}
export function apply(state: GameState, action: Action) {
  applyGameAction(state, action);
  if (state.error) throw new Error(state.error);
}
export function legalActions(state: GameState): MarketAction[] {
  if (
    state.phase !== 'MARKET' ||
    state.choice ||
    state.triggers.length ||
    state.resumeAfterRefill ||
    state.actionsRemaining < 1
  )
    return [];
  const forced = forcedHireTarget(state);
  if (forced) return [{ type: 'HIRE', id: forced.instanceId }];
  const money = availableMoney(state);
  const actions: MarketAction[] = state.market.flatMap((card, index) =>
    card && hireCost(state, index) <= money ? [{ type: 'HIRE' as const, id: card.instanceId }] : [],
  );
  if (gridCards(state).length + state.playerDeck.length >= 4)
    for (const card of gridCards(state))
      if (marketDismissible(card) && dismissCost(state, card) <= money)
        actions.push({ type: 'DISMISS', id: card.instanceId });
  return actions;
}
export function lastTurn(state: GameState) {
  return state.toonDeck.length < state.market.filter((card) => card === null).length + 2;
}
export function royaltyChoice(state: GameState) {
  if (!lastTurn(state)) return ['0'];
  const limit = unicornActive(state) ? state.royalties : Math.min(3, state.royalties);
  const value = state.choice?.candidates
    .map(Number)
    .filter((value) => value > 0 && value <= limit)
    .sort((a, b) => a - b)[0];
  return [String(value ?? 0)];
}
export function settle(state: GameState, chooser: Chooser, limit = 4000) {
  for (let step = 0; step < limit; step++) {
    if (state.choice) apply(state, { type: 'CHOOSE', ids: chooser(state) });
    else if (isAutomatic(state)) apply(state, { type: 'STEP' });
    else return;
  }
  throw new Error(`Automatic resolution exceeded ${limit} steps in ${state.phase}.`);
}

export function nextCast(state: GameState, chooser: Chooser) {
  const round = state.round;
  for (let step = 0; step < 6000; step++) {
    if (state.phase === 'GAME_OVER') return;
    if (state.round > round && !state.choice && !isAutomatic(state)) return;
    if (state.choice) apply(state, { type: 'CHOOSE', ids: chooser(state) });
    else if (isAutomatic(state)) apply(state, { type: 'STEP' });
    else if (state.phase === 'BUTTON') apply(state, { type: 'SKIP_BUTTON' });
    else if (state.phase === 'MARKET') apply(state, { type: 'END_MARKET' });
    else throw new Error(`No next-cast transition for ${state.phase}.`);
  }
  throw new Error('Next-cast forecast exceeded its transition budget.');
}

// Reconstruct unseen cards from public inventory, never the actual hidden draw pile.
export function observation(state: GameState, seed: number) {
  const result = copy(state);
  result.rng = seed;
  result.config = { ...result.config, seed };
  result.seenFlipStates = [];
  const details = poolDetails(state.config);
  const known = [
    ...state.market.filter((card) => card !== null),
    ...state.playerDeck,
    ...gridCards(state),
    ...state.dismissedPile,
    ...state.boxedCards,
    ...state.toonDiscardPile.slice(details.discard),
  ];
  const knownIds = new Set(known.map((card) => card.instanceId));
  const unseen: CardInstance[] = details.pool.flatMap((card) =>
    Array.from({ length: card.count }, (_, index) => ({
      cardId: card.id,
      instanceId: `toon_${card.id}_${index}`,
      faceUp: true,
      placedOrder: 0,
    })).filter((card) => !knownIds.has(card.instanceId)),
  );
  if (unseen.length !== state.toonDeck.length + details.discard)
    throw new Error('Public inventory cannot account for the hidden Toon supply.');
  shuffle(unseen, result);
  result.toonDeck = unseen.splice(0, state.toonDeck.length);
  result.toonDiscardPile = [...unseen, ...state.toonDiscardPile.slice(details.discard)];
  result.playerDeck.sort((a, b) => a.instanceId.localeCompare(b.instanceId));
  shuffle(result.playerDeck, result);
  return result;
}
export function owned(state: GameState) {
  return [...state.playerDeck, ...gridCards(state)];
}
export function cardById(state: GameState, id: string) {
  const card = [
    ...owned(state),
    ...state.market.filter((card) => card !== null),
    ...state.dismissedPile,
  ].find((card) => card.instanceId === id);
  if (!card) throw new Error(`Choice card ${id} is not in an observable zone.`);
  return card;
}
export function conservation(state: GameState, expected: number) {
  const all = [
    ...owned(state),
    ...state.toonDeck,
    ...state.market.filter((card) => card !== null),
    ...state.dismissedPile,
    ...state.toonDiscardPile,
    ...state.boxedCards,
  ];
  if (all.length !== expected || new Set(all.map((card) => card.instanceId)).size !== expected)
    throw new Error(`Card conservation failed: ${all.length}/${expected} cards.`);
  if (
    state.royalties < 0 ||
    state.earnedRoyalties < 0 ||
    [...state.playerDeck, ...gridCards(state)].some((card) => !definition(card))
  )
    throw new Error('Invalid simulator inventory or Royalty balance.');
}
