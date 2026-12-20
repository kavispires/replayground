import { definition } from '../data/seasons';
import { canSwap, cellAt, dismissible, gridCards, locate, note, returnable } from './helpers';
import { emit } from './telemetry';
import type { Ability, CardInstance, Choice, GameState } from './types';

type Handler = (state: GameState, card: CardInstance, ability: Ability) => void;
export function markCameoUsed(state: GameState, card: CardInstance) {
  if (!state.cameoUsedIds.includes(card.instanceId)) {
    emit(state, { type: 'cameo', action: 'use' });
    state.cameoUsedIds.push(card.instanceId);
    state.cameoActivationPending = card.instanceId;
  }
  state.cameoSavedIds = state.cameoSavedIds.filter((id) => id !== card.instanceId);
}
export function cameoReveal(state: GameState, card: CardInstance) {
  if (!state.cameoUsedIds.includes(card.instanceId)) {
    state.choice = {
      kind: 'option',
      title: `${definition(card).name}: use this Cameo or save it for later?`,
      sourceId: card.instanceId,
      optional: false,
      optionAction: 'cameo',
      candidates: ['1', '0'],
      options: [
        { id: '1', label: 'Use power; return to box after Market' },
        { id: '0', label: 'Save: turn face down' },
      ],
    };
    return false;
  }
  if (state.cameoActivationPending !== card.instanceId) return false;
  state.cameoActivationPending = null;
  return true;
}

export function boxUsedCameo(state: GameState) {
  const all = [...gridCards(state), ...state.playerDeck, ...state.dismissedPile];
  const card = all.find((card) => state.cameoUsedIds.includes(card.instanceId));
  if (!card) return false;
  for (const cell of state.grid)
    cell.stack = cell.stack.filter((other) => other.instanceId !== card.instanceId);
  state.playerDeck = state.playerDeck.filter((other) => other.instanceId !== card.instanceId);
  state.dismissedPile = state.dismissedPile.filter((other) => other.instanceId !== card.instanceId);
  state.boxedCards.push(card);
  emit(state, { type: 'cameo', action: 'box' });
  state.persistentHeldIds = state.persistentHeldIds.filter((id) => id !== card.instanceId);
  delete state.hibernateUntil[card.instanceId];
  note(state, `${definition(card).name} returned to the box, not the dismissed pile.`);
  return true;
}

function persistentHoldChoice(state: GameState, sourceId: string) {
  const candidates = gridCards(state).filter((card) => card.instanceId !== sourceId);
  if (!candidates.length) return;
  state.choice = {
    kind: 'hibernate',
    title: 'Griffin: choose up to two other cards to hibernate until dismissed',
    candidates: candidates.map((card) => card.instanceId),
    sourceId,
    maxTargets: 2,
    optional: true,
    persistent: true,
  };
}
export function griffinArrange(state: GameState, sourceId: string) {
  const candidates = state.grid
    .filter((cell) => cell.stack.length && state.grid.some((other) => canSwap(cell, other)))
    .map((cell) => cell.stack[0].instanceId);
  if (!candidates.length) {
    persistentHoldChoice(state, sourceId);
    return;
  }
  state.choice = {
    kind: 'rearrange',
    title: 'Griffin: choose a stack to rearrange, or finish',
    sourceId,
    candidates,
    optional: true,
  };
}
export function phoenixRecall(state: GameState, sourceId: string) {
  if (!state.dismissedPile.length) {
    note(state, 'Phoenix has no dismissed cards to recall.');
    return;
  }
  state.choice = {
    kind: 'recall',
    title: 'Phoenix: recall up to three dismissed cards onto this stack',
    sourceId,
    destination: 'stack',
    candidates: state.dismissedPile.map((card) => card.instanceId),
    optional: true,
    maxTargets: 3,
  };
}

export const legendaryPlaceHandlers: Record<string, Handler> = {
  DRAGON_DISMISS: (s, c) => {
    const candidates = [
      ...gridCards(s).filter(
        (card) => dismissible(card) || (!card.faceUp && !definition(card).flags.requiresFameDismissal),
      ),
      ...s.playerDeck.filter(
        (card) => !definition(card).flags.cannotBeDismissed && !definition(card).flags.requiresFameDismissal,
      ),
    ];
    if (candidates.length)
      s.choice = {
        kind: 'cameoDismiss',
        title: 'Dragon: dismiss any number of grid or deck cards',
        sourceId: c.instanceId,
        candidates: candidates.map((card) => card.instanceId),
        optional: true,
        maxTargets: candidates.length,
      };
  },
  KRAKEN_RETURN: (s, c) => {
    const candidates = gridCards(s).filter((card) => card.instanceId !== c.instanceId && returnable(card));
    if (candidates.length)
      s.choice = {
        kind: 'cameoReturn',
        title: 'Kraken: return any number of other cards to your deck',
        sourceId: c.instanceId,
        candidates: candidates.map((card) => card.instanceId),
        optional: true,
        maxTargets: candidates.length,
      };
  },
  PHOENIX_WAKE_RECALL: (s, c) => {
    s.automatic.push(
      ...gridCards(s)
        .filter((card) => !card.faceUp)
        .map((card) => ({
          type: 'flipFaceUp' as const,
          sourceId: c.instanceId,
          targetId: card.instanceId,
        })),
      { type: 'phoenixRecall', sourceId: c.instanceId },
    );
  },
  UNICORN_ROYALTIES: (s, c) => {
    s.royalties += 3;
    note(s, `${definition(c).name} granted three immediately spendable Royalties.`);
  },
};

export const legendaryPostGridHandlers = {
  GRIFFIN_REARRANGE: (s: GameState, c: CardInstance) => {
    const hidden = gridCards(s).filter((card) => !card.faceUp);
    if (!hidden.length) {
      griffinArrange(s, c.instanceId);
      return;
    }
    s.choice = {
      kind: 'griffinWake',
      title: 'Griffin: wake any number of face-down cards',
      candidates: hidden.map((card) => card.instanceId),
      sourceId: c.instanceId,
      optional: true,
      maxTargets: hidden.length,
    };
  },
};

export function resolveLegendaryChoice(state: GameState, choice: Choice, ids: string[]) {
  if (choice.optionAction === 'cameo') {
    const card = gridCards(state).find((card) => card.instanceId === choice.sourceId);
    if (!card) throw new Error('The revealed Cameo is missing.');
    if (ids[0] === '0') {
      emit(state, { type: 'cameo', action: 'save' });
      card.faceUp = false;
      if (!state.cameoSavedIds.includes(card.instanceId)) state.cameoSavedIds.push(card.instanceId);
      note(state, `${definition(card).name} saved for later.`);
    } else {
      markCameoUsed(state, card);
      state.revealedCardId = card.instanceId;
    }
    return true;
  }
  if (choice.kind === 'cameoDismiss' || choice.kind === 'cameoReturn' || choice.kind === 'griffinWake') {
    if (!choice.sourceId) throw new Error('The Cameo effect source is missing.');
    for (const targetId of ids)
      state.automatic.push({
        type:
          choice.kind === 'cameoDismiss'
            ? 'dismissAny'
            : choice.kind === 'cameoReturn'
              ? 'cameoReturn'
              : 'flipFaceUp',
        sourceId: choice.sourceId,
        targetId,
      });
    if (choice.kind === 'griffinWake')
      state.automatic.push({ type: 'griffinArrange', sourceId: choice.sourceId });
    return true;
  }
  if (choice.kind === 'rearrange') {
    if (!choice.sourceId) throw new Error('Griffin is missing.');
    if (!ids.length) {
      persistentHoldChoice(state, choice.sourceId);
      return true;
    }
    const origin = locate(state, ids[0]);
    if (!origin) throw new Error('The rearranged stack is missing.');
    const destinations = Array.from({ length: 9 }, (_, index) =>
      cellAt(state, Math.floor(index / 3) - 1, index % 3),
    );
    for (const cell of state.grid) if (cell.row < -1 && !destinations.includes(cell)) destinations.push(cell);
    const legal = destinations.filter((cell) => canSwap(origin, cell));
    state.choice = {
      kind: 'destination',
      title: 'Griffin: choose a destination; occupied stacks trade spaces',
      sourceId: ids[0],
      rearrangeSourceId: choice.sourceId,
      optional: false,
      candidates: legal.map((cell) => `${cell.row}:${cell.col}`),
      options: legal.map((cell) => ({
        id: `${cell.row}:${cell.col}`,
        label: `${cell.row < 0 ? `Sky ${cell.row}` : cell.row === 0 ? 'Upper row' : 'Lower row'}, column ${cell.col + 1}`,
      })),
    };
    return true;
  }
  if (choice.kind === 'destination') {
    if (!choice.sourceId || !choice.rearrangeSourceId)
      throw new Error('The rearrangement source is missing.');
    const [row, col] = ids[0].split(':').map(Number);
    state.automatic.push(
      { type: 'moveStack', sourceId: choice.sourceId, row, col },
      { type: 'griffinArrange', sourceId: choice.rearrangeSourceId },
    );
    return true;
  }
  return false;
}
