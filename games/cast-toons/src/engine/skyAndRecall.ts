import { definition } from '../data/seasons';
import {
  adjacent,
  bonusCell,
  cellAt,
  dismissCard,
  dismissible,
  gridCards,
  locate,
  moveCard,
  note,
  previousCard,
  recordPlacement,
} from './helpers';
import { markCameoUsed } from './legendaryMechanics';
import { emit } from './telemetry';
import type { Ability, CardInstance, Choice, GameState } from './types';

type Handler = (state: GameState, card: CardInstance, ability: Ability) => void;
export const skyCards = (state: GameState) =>
  state.grid.filter((cell) => cell.row < 0).flatMap((cell) => cell.stack);

export function resolveSkyChoice(state: GameState, choice: Choice, ids: string[]) {
  if (choice.kind === 'wake') {
    const target = gridCards(state).find((card) => card.instanceId === ids[0]);
    if (!target || !choice.sourceId) throw new Error('The wake target or source is missing.');
    wake(state, target, choice.sourceId);
    if (choice.activateReveal) {
      if (definition(target).isCameo) markCameoUsed(state, target);
      state.revealedCardId = target.instanceId;
    }
    return true;
  }
  if (choice.kind !== 'recall') return false;
  for (const id of ids) {
    const target = state.dismissedPile.find((card) => card.instanceId === id);
    if (!target) throw new Error('The recalled card is unavailable.');
    state.dismissedPile = state.dismissedPile.filter((card) => card.instanceId !== target.instanceId);
    const destination = choice.destination;
    target.faceUp = destination !== 'top' && destination !== 'bottom';
    if (destination === 'top') state.playerDeck.unshift(target);
    else if (destination === 'bottom') state.playerDeck.push(target);
    else {
      const source = choice.sourceId && locate(state, choice.sourceId);
      const next = Array.from({ length: 6 }, (_, index) =>
        cellAt(state, Math.floor(index / 3), index % 3),
      ).find((cell) => !cell.stack.length);
      const cell =
        destination === 'sky'
          ? bonusCell(state, source ? source.col : 0, 'above')
          : destination === 'next'
            ? next
            : source;
      if (!cell) {
        target.faceUp = false;
        state.playerDeck.unshift(target);
        note(state, 'No grid space remains; the recalled card goes on top of the deck.');
      } else {
        recordPlacement(state, target);
        cell.stack.push(target);
      }
    }
    if (choice.temporary) state.recalledForDismiss.push(target.instanceId);
    note(state, `${definition(target).name} was recalled without hiring or repeating its reveal power.`);
  }
  if (choice.drawAfter && choice.sourceId)
    state.automatic.push({ type: 'drawDeck', sourceId: choice.sourceId });
  return true;
}

export function fly(state: GameState, card: CardInstance, ignoreLimit = false) {
  const origin = locate(state, card.instanceId);
  if (!origin) throw new Error('A flying card has no origin.');
  if (origin.row < 0) return true;
  state.pending.push({ type: 'slot', sourceId: card.instanceId, row: origin.row, col: origin.col });
  const sparrow =
    definition(card).name === 'Sparrow'
      ? skyCards(state).find((other) => other.faceUp && definition(other).name === 'Sparrow')
      : undefined;
  if (sparrow) {
    const target = locate(state, sparrow.instanceId);
    if (!target) throw new Error('Missing Sparrow sky stack.');
    moveCard(state, card, target);
    emit(state, { type: 'fly', sourceId: card.instanceId, overflow: false });
    return true;
  }
  const occupied = state.grid.filter((cell) => cell.row < 0 && cell.stack.length).length;
  if (occupied >= 3 && !ignoreLimit) {
    emit(state, { type: 'fly', sourceId: card.instanceId, overflow: true });
    dismissCard(state, card);
    note(state, 'The Sky Row is full. The arriving FLY card was dismissed without its reveal power.');
    return false;
  }
  const normal = [0, 1, 2].map((col) => cellAt(state, -1, col)).find((cell) => !cell.stack.length);
  moveCard(state, card, normal ?? bonusCell(state, origin.col, 'above'));
  emit(state, { type: 'fly', sourceId: card.instanceId, overflow: false });
  note(state, `${definition(card).name} flew into the Sky Row.`);
  return true;
}

export function wake(state: GameState, target: CardInstance, sourceId: string) {
  emit(state, { type: 'wake', sourceId, targetId: target.instanceId, success: !target.faceUp });
  if (target.faceUp) return false;
  target.faceUp = true;
  state.wokeByCard[sourceId] = (state.wokeByCard[sourceId] ?? 0) + 1;
  note(state, `${definition(target).name} woke without repeating its reveal power.`);
  return true;
}

export function recallChoice(
  state: GameState,
  source: CardInstance,
  destination: NonNullable<Choice['destination']>,
  options: {
    maxRank?: number;
    highest?: boolean;
    optional?: boolean;
    drawAfter?: boolean;
    temporary?: boolean;
  } = {},
) {
  let candidates = state.dismissedPile.filter(
    (card) => definition(card).rank <= (options.maxRank ?? Infinity),
  );
  if (options.highest) {
    const max = Math.max(...candidates.map((card) => definition(card).rank));
    candidates = candidates.filter((card) => definition(card).rank === max);
  }
  emit(state, { type: 'recallOpportunity', sourceId: source.instanceId, candidates: candidates.length });
  if (!candidates.length) {
    note(state, `${definition(source).name}: no dismissed cards can be recalled.`);
    if (options.drawAfter) state.automatic.push({ type: 'drawDeck', sourceId: source.instanceId });
    return;
  }
  state.choice = {
    kind: 'recall',
    title: `${definition(source).name}: recall a dismissed card`,
    candidates: candidates.map((card) => card.instanceId),
    sourceId: source.instanceId,
    destination,
    optional: options.optional ?? false,
    drawAfter: options.drawAfter,
    temporary: options.temporary,
  };
}

export function wakeChoice(
  state: GameState,
  source: CardInstance,
  adjacentOnly = true,
  activateReveal = false,
) {
  const candidates = (adjacentOnly ? adjacent(state, source.instanceId) : gridCards(state)).filter(
    (card) => !card.faceUp,
  );
  emit(state, { type: 'wakeOpportunity', sourceId: source.instanceId, candidates: candidates.length });
  if (!candidates.length) {
    note(state, `${definition(source).name}: no face-down cards can be woken.`);
    return;
  }
  state.choice = {
    kind: 'wake',
    title: `${definition(source).name}: wake a face-down card`,
    candidates: candidates.map((card) => card.instanceId),
    sourceId: source.instanceId,
    optional: false,
    activateReveal,
  };
}

export const skyPlaceHandlers: Record<string, Handler> = {
  FLY_ONLY: () => {},
  RECALL_BOTTOM: (s, c) => recallChoice(s, c, 'bottom'),
  WAKE_ADJACENT: (s, c) => wakeChoice(s, c),
  WAKE_PREVIOUS: (s, c) => {
    const previous = previousCard(s, c);
    emit(s, {
      type: 'wakeOpportunity',
      sourceId: c.instanceId,
      candidates: previous && !previous.faceUp ? 1 : 0,
    });
    if (previous) wake(s, previous, c.instanceId);
  },
  RECALL_LOW_STACK: (s, c) => recallChoice(s, c, 'stack', { maxRank: 10 }),
  DISMISS_PREVIOUS: (s, c) => {
    const previous = previousCard(s, c);
    if (previous && dismissible(previous))
      s.automatic.push({ type: 'dismissGrid', sourceId: c.instanceId, targetId: previous.instanceId });
  },
  RECALL_NEXT_TEMPORARY: (s, c) => recallChoice(s, c, 'next', { temporary: true }),
  RECALL_HIGHEST_STACK: (s, c) => recallChoice(s, c, 'stack', { highest: true }),
};

export const skyEventHandlers: Record<string, Handler> = {
  RECALL_TOP: (s, c) => recallChoice(s, c, 'top'),
};
