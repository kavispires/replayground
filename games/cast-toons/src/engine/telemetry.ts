import type { CardInstance, GameState } from './types';

interface Source {
  cardId: string;
  instanceId: string;
}
export type EngineEvent =
  | (Source & { type: 'reveal'; row: number; col: number })
  | (Source & {
      type: 'ability';
      ability: string;
      outcome: 'activated' | 'scheduled' | 'offered' | 'whiff' | 'suppressed';
    })
  | { type: 'effect'; sourceId: string; success: boolean }
  | { type: 'choice'; sourceId?: string; declined: boolean }
  | { type: 'recallOpportunity' | 'wakeOpportunity'; sourceId: string; candidates: number }
  | { type: 'wake'; sourceId: string; targetId: string; success: boolean }
  | { type: 'fly'; sourceId: string; overflow: boolean }
  | { type: 'swap' }
  | { type: 'retained'; count: number }
  | (Source & { type: 'acquired'; method: 'hire' })
  | (Source & { type: 'marketAction'; action: 'hire' | 'dismiss' })
  | (Source & { type: 'selfFlip' })
  | { type: 'cameo'; action: 'use' | 'save' | 'box' };

export function emit(state: GameState, event: EngineEvent) {
  state.events?.push(event);
}

export function effectSignature(state: GameState) {
  return JSON.stringify([
    state.grid,
    state.playerDeck,
    state.toonDeck.length,
    state.market,
    state.dismissedPile,
    state.royalties,
    state.earnedRoyalties,
    state.hibernateUntil,
    state.marketBonusFame,
    state.hireDiscount,
    state.dismissDiscount,
    state.spendingFame,
    state.actionsRemaining,
  ]);
}
export function observeAbility(state: GameState, card: CardInstance, ability: string, execute: () => void) {
  if (!state.events) {
    execute();
    return;
  }
  const before = effectSignature(state);
  const queued = JSON.stringify([state.pending, state.automatic]);
  execute();
  const overflow = state.events.some(
    (event) => event.type === 'fly' && event.sourceId === card.instanceId && event.overflow,
  );
  emit(state, {
    type: 'ability',
    cardId: card.cardId,
    instanceId: card.instanceId,
    ability,
    outcome: overflow
      ? 'whiff'
      : state.choice
        ? 'offered'
        : before !== effectSignature(state)
          ? 'activated'
          : queued !== JSON.stringify([state.pending, state.automatic])
            ? 'scheduled'
            : 'whiff',
  });
}
