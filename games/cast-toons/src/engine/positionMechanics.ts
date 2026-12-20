import { definition } from '../data/seasons';
import { adjacent, canSwap, gridCards, hibernate, locate, note, previousCard } from './helpers';
import { wakeChoice } from './skyAndRecall';
import type { Ability, CardInstance, GameState } from './types';

type Handler = (state: GameState, card: CardInstance, ability: Ability) => void;

function chooseHibernate(state: GameState, source: CardInstance) {
  state.choice = {
    kind: 'hibernate',
    title: `${definition(source).name}: choose any card and its stack to hibernate`,
    sourceId: source.instanceId,
    candidates: gridCards(state).map((card) => card.instanceId),
    optional: false,
  };
}

export function swapChoice(
  state: GameState,
  source: CardInstance,
  options: { adjacentOnly?: boolean; optional?: boolean; anyPair?: boolean } = {},
) {
  const origin = locate(state, source.instanceId);
  if (!origin) return;
  const candidates = (options.adjacentOnly ? adjacent(state, source.instanceId) : gridCards(state)).filter(
    (target) => {
      const cell = locate(state, target.instanceId);
      return (
        cell &&
        (options.anyPair
          ? state.grid.some((other) => other.stack.length && canSwap(other, cell))
          : canSwap(origin, cell))
      );
    },
  );
  if (!candidates.length) {
    note(state, `${definition(source).name}: no legal swap targets.`);
    return;
  }
  state.choice = {
    kind: 'swap',
    title: `${definition(source).name}: ${options.anyPair ? 'choose the first stack to swap' : 'choose a stack to swap with'}`,
    candidates: candidates.map((card) => card.instanceId),
    sourceId: source.instanceId,
    optional: options.optional ?? false,
    pairFirst: options.anyPair,
  };
}

export const positionPlaceHandlers: Record<string, Handler> = {
  SWAP_PREVIOUS: (s, c) => {
    const previous = previousCard(s, c);
    if (previous)
      s.automatic.push({ type: 'swapSlots', sourceId: c.instanceId, targetId: previous.instanceId });
  },
  HIBERNATE_NEXT: (s, c) => {
    s.pending.push({ type: 'hibernate', sourceId: c.instanceId });
  },
  HIBERNATE_PREVIOUS: (s, c) => {
    const previous = previousCard(s, c);
    if (previous) hibernate(s, previous);
    else note(s, `${definition(c).name} has no previous card to hibernate.`);
  },
  HIBERNATE_ANY: chooseHibernate,
  OPTIONAL_STACK_LOWER_NEXT: (s, c) => {
    s.pending.push({ type: 'conditionalStack', sourceId: c.instanceId });
  },
  WAKE_AND_REVEAL: (s, c) => wakeChoice(s, c, false, true),
};

export const positionPostGridHandlers = {
  SWAP_ADJACENT_REQUIRED: (s: GameState, c: CardInstance) => swapChoice(s, c, { adjacentOnly: true }),
  SWAP_ANY_PAIR: (s: GameState, c: CardInstance) => swapChoice(s, c, { anyPair: true }),
};
