import { definition } from '../data/seasons';
import { economyEventHandlers, economyPlaceHandlers } from './economySpotlight';
import {
  adjacent,
  bonusCell,
  canSwap,
  cellAt,
  dismissCard,
  dismissible,
  faceUpCards,
  flipCard,
  gridCards,
  locate,
  moveCard,
  note,
  numberParam,
  previousCard,
  returnable,
  returnCard,
  stringParam,
  swapSlots,
} from './helpers';
import { cameoReveal, legendaryPlaceHandlers } from './legendaryMechanics';
import { positionPlaceHandlers } from './positionMechanics';
import { gainRoyalties, rewardOnce } from './roundMechanics';
import { fly, skyEventHandlers, skyPlaceHandlers } from './skyAndRecall';
import { emit, observeAbility } from './telemetry';
import type { Ability, CardInstance, Choice, GameState } from './types';

type Handler = (state: GameState, card: CardInstance, ability: Ability) => void;
function choose(state: GameState, choice: Choice) {
  if (choice.candidates.length || choice.kind === 'refresh') state.choice = choice;
  else note(state, `${choice.title}: no legal targets.`);
}
function stackPrevious(state: GameState, card: CardInstance) {
  const previous = previousCard(state, card);
  const cell = previous && locate(state, previous.instanceId);
  if (cell) {
    moveCard(state, card, cell);
    note(state, `${definition(card).name} stacked on the previous card.`);
  }
}
export const placeHandlers: Record<string, Handler> = {
  ...legendaryPlaceHandlers,
  ...economyPlaceHandlers,
  ...positionPlaceHandlers,
  ...skyPlaceHandlers,
  GAIN_ROYALTY: (s, c) => rewardOnce(s, `reveal:${c.instanceId}`, () => gainRoyalties(s, 1)),
  STACK_ON_ABOVE_IF_LOWER: (s, c) => {
    const origin = locate(s, c.instanceId);
    if (origin?.row !== 1) return;
    const above = cellAt(s, 0, origin.col);
    if (!above.stack.length) {
      note(s, 'Mole has no card above it to stack on.');
      return;
    }
    moveCard(s, c, above);
    note(s, 'Mole stacked on the card above.');
  },
  FLIP_PREVIOUS_AND_STACK: (s, c) => {
    const previous = previousCard(s, c);
    if (!previous) {
      note(s, 'Starfish was placed first: its ability is ignored.');
      return;
    }
    s.automatic.push(
      { type: 'flipCard', sourceId: c.instanceId, targetId: previous.instanceId },
      { type: 'stackOnCard', sourceId: c.instanceId, targetId: previous.instanceId },
    );
  },
  FLIP_SELF_AND_STACK_PREVIOUS: (s, c) => {
    const previous = previousCard(s, c);
    s.automatic.push({ type: 'flipCard', sourceId: c.instanceId, targetId: c.instanceId });
    if (previous)
      s.automatic.push({ type: 'stackOnCard', sourceId: c.instanceId, targetId: previous.instanceId });
    else note(s, `${definition(c).name} has no previous card to stack on.`);
  },
  FLIP_PREVIOUS_AND_NEXT: (s, c) => {
    const previous = previousCard(s, c);
    if (previous)
      s.automatic.push({ type: 'flipCard', sourceId: c.instanceId, targetId: previous.instanceId });
    s.pending.push({ type: 'flip', sourceId: c.instanceId });
  },
  SWAP_WITH_FIRST_SLOT: (s, c) => {
    const origin = locate(s, c.instanceId);
    const first = s.firstPlacedSlot ?? { row: 0, col: 0 };
    if (origin) swapSlots(s, origin, cellAt(s, first.row, first.col));
  },
  SWAP_WITH_ABOVE_IF_LOWER: (s, c) => {
    const origin = locate(s, c.instanceId);
    if (origin?.row === 1) swapSlots(s, origin, cellAt(s, 0, origin.col));
  },
  FLIP_ALL_FACEUP: (s, c) => {
    s.automatic.push(
      ...gridCards(s)
        .filter((card) => !card.faceUp)
        .map((card) => ({ type: 'flipFaceUp' as const, sourceId: c.instanceId, targetId: card.instanceId })),
    );
  },
  SWAP_WITH_NEXT: (s, c) => {
    s.pending.push({ type: 'swap', sourceId: c.instanceId });
  },
  SWAP_WITH_HIGHEST_RANK: (s, c) => {
    const cards = faceUpCards(s);
    const maxRank = Math.max(...cards.map((card) => definition(card).rank));
    const origin = locate(s, c.instanceId);
    if (!origin) return;
    const slots = new Set<string>();
    const targets = cards.filter((card) => {
      const cell = locate(s, card.instanceId);
      if (!cell || definition(card).rank !== maxRank || !canSwap(origin, cell)) return false;
      const key = `${cell.row}:${cell.col}`;
      if (slots.has(key)) return false;
      slots.add(key);
      return true;
    });
    if (targets.length === 1)
      s.automatic.push({ type: 'swapSlots', sourceId: c.instanceId, targetId: targets[0].instanceId });
    else
      choose(s, {
        kind: 'swap',
        title: 'Cheetah: choose a highest-rank slot to swap with',
        candidates: targets.map((card) => card.instanceId),
        sourceId: c.instanceId,
        optional: false,
      });
  },
  STACK_NEXT_ON_SELF: (s, c) => {
    s.pending.push({ type: 'stack', sourceId: c.instanceId });
  },
  FLIP_NEXT_CARD: (s, c) => {
    s.pending.push({ type: 'flip', sourceId: c.instanceId });
  },
  RETURN_NEXT_IF_MAX_RANK: (s, c, a) => {
    s.pending.push({ type: 'return', sourceId: c.instanceId, maxRank: numberParam(a, 'maxRank') });
  },
  STACK_ON_PREVIOUS: stackPrevious,
  STACK_PREVIOUS_IF_MIN_RANK: (s, c, a) => {
    const previous = previousCard(s, c);
    if (previous && definition(previous).rank >= numberParam(a, 'minRank')) stackPrevious(s, c);
  },
  FLIP_SELF: (s, c) => {
    s.automatic.push({ type: 'flipCard', sourceId: c.instanceId, targetId: c.instanceId });
  },
  STACK_ON_PREVIOUS_AND_DISMISS_DISCOUNT: stackPrevious,
  STACK_ON_FIRST_NAME_OR_FACEDOWN: (s, c, a) => {
    const target = gridCards(s).find(
      (other) =>
        other.instanceId !== c.instanceId &&
        (!other.faceUp || definition(other).name === stringParam(a, 'targetName')),
    );
    const cell = target && locate(s, target.instanceId);
    if (cell) moveCard(s, c, cell);
  },
  FLIP_PREVIOUS_CARD: (s, c) => {
    const previous = previousCard(s, c);
    if (previous && flipCard(s, previous)) {
      note(s, `${definition(c).name} flipped the previous card.`);
    }
  },
  MOVE_SELF_ABOVE_UPPER_ROW: (s, c) => {
    const origin = locate(s, c.instanceId);
    if (origin?.row === 0) {
      s.pending.push({ type: 'slot', sourceId: c.instanceId, row: origin.row, col: origin.col });
      moveCard(s, c, bonusCell(s, origin.col, 'above'));
      note(s, 'Monkey moved above the upper row.');
    }
  },
  PLACE_NEXT_IN_ROW_ABOVE: (s, c) => {
    if (locate(s, c.instanceId)?.row === 0) s.pending.push({ type: 'above', sourceId: c.instanceId });
  },
  DISMISS_TOP_DECK_AND_STACK_FROM_TOON_DECK: (s, c) => {
    s.automatic.push(
      { type: 'dismissTop', sourceId: c.instanceId },
      { type: 'drawStack', sourceId: c.instanceId },
    );
  },
  DISMISS_BOTTOM_DECK_AND_DRAW_FROM_TOON_DECK: (s, c) => {
    s.automatic.push(
      { type: 'dismissBottom', sourceId: c.instanceId },
      { type: 'drawDeck', sourceId: c.instanceId },
    );
  },
  DISMISS_TOP_DECK_AND_DRAW_FROM_TOON_DECK: (s, c) => {
    s.automatic.push(
      { type: 'dismissTop', sourceId: c.instanceId },
      { type: 'drawDeck', sourceId: c.instanceId },
    );
  },
  RETURN_PREVIOUS_OR_STACK: (s, c) => {
    const previous = previousCard(s, c);
    if (!previous) return;
    if (returnable(previous)) {
      returnCard(s, previous);
    } else stackPrevious(s, c);
  },
  RETURN_SELF_IF_COLUMN: (s, c, a) => {
    if (locate(s, c.instanceId)?.col === numberParam(a, 'col')) {
      const onlyCrabs = s.playerDeck.every(
        (item) => definition(item).ability?.type === 'RETURN_SELF_IF_COLUMN',
      );
      returnCard(s, c);
      if (onlyCrabs) {
        s.phase = 'POST_FLIP_TRIGGERS';
        note(s, 'Only Crabs remain: the flip ends.');
      }
    }
  },
  RETURN_LOWEST_RANK_AND_TAKE_SPACE: (s, c) => {
    const candidates = faceUpCards(s).filter((item) => item.instanceId !== c.instanceId);
    const min = Math.min(...candidates.map((item) => definition(item).rank));
    const targets = candidates.filter((item) => definition(item).rank === min && returnable(item));
    choose(s, {
      kind: 'return',
      title: 'Zebra: return a lowest-rank card',
      candidates: targets.map((item) => item.instanceId),
      optional: false,
      takeSpace: c.instanceId,
    });
  },
};
export const eventHandlers: Record<string, Handler> = {
  ...economyEventHandlers,
  ...skyEventHandlers,
  OPTIONAL_DISMISS_BY_NAME: (s, _c, a) =>
    choose(s, {
      kind: 'dismiss',
      title: `Dismiss a ${stringParam(a, 'targetName')} for free?`,
      candidates: faceUpCards(s)
        .filter((c) => dismissible(c) && definition(c).name === stringParam(a, 'targetName'))
        .map((c) => c.instanceId),
      optional: true,
    }),
  REFRESH_SELECTED_MARKET_CARDS: (s, c) =>
    choose(s, {
      kind: 'refresh',
      title: `${definition(c).name}: choose any market cards to discard and refill`,
      candidates: s.market.filter((c): c is CardInstance => c !== null).map((c) => c.instanceId),
      optional: true,
    }),
  GAIN_FAME_AND_ACTION: (s, c, a) => {
    const fame = numberParam(a, 'fame');
    const actions = numberParam(a, 'actions');
    if (['FLIP', 'POST_FLIP_TRIGGERS', 'CHECK_FAME', 'BUTTON'].includes(s.phase)) s.marketBonusFame += fame;
    else s.spendingFame += fame;
    if (s.phase === 'POST_MARKET_DISMISS' && actions > 0) {
      s.marketResumePhase = 'POST_MARKET_DISMISS';
      s.phase = 'MARKET';
      s.actionsRemaining = actions;
    } else s.actionsRemaining += actions;
    note(
      s,
      `${definition(c).name} granted ${fame} fame${actions ? ` and ${actions} bonus market action` : ''}.`,
    );
  },
  DISCOUNT_NEXT_HIRE: (s, c, a) => {
    s.hireDiscount += numberParam(a, 'discount');
    note(s, `${definition(c).name} discounted your next Hire action by ${numberParam(a, 'discount')}.`);
  },
  RECHARGE_BUTTON: (s, c) => {
    if (!s.config.buttonCardId)
      throw new Error('Cannot recharge a Button that was not selected during setup.');
    s.buttonFaceUp = true;
    note(s, `${definition(c).name} flipped your Button face up.`);
  },
  OPTIONAL_HIRE_FROM_DISMISSED_FREE: (s) =>
    choose(s, {
      kind: 'hireDismissed',
      title: 'Raccoon: hire a dismissed card for free?',
      candidates: s.dismissedPile.map((c) => c.instanceId),
      optional: true,
    }),
  MANDATORY_DISMISS_GRID_FREE: (s, c) =>
    choose(s, {
      kind: 'dismiss',
      title: `${definition(c).name}: dismiss a face-up card for free`,
      candidates: faceUpCards(s)
        .filter(dismissible)
        .map((c) => c.instanceId),
      optional: false,
    }),
  OPTIONAL_HIRE_MARKET_FREE_AND_REFILL: (s) =>
    choose(s, {
      kind: 'hireMarket',
      title: 'Crow: hire a market card for free and refill?',
      candidates: s.market.filter((c): c is CardInstance => c !== null).map((c) => c.instanceId),
      optional: true,
      refill: true,
    }),
};
const dismissIfRow: Handler = (s, c, a) => {
  const row = stringParam(a, 'row') === 'LOWER' ? 1 : 0;
  if (locate(s, c.instanceId)?.row === row) dismissCard(s, c);
};
export const postMarketHandlers: Record<string, Handler> = {
  BONUS_IF_ROW_AND_DISMISS_AFTER_MARKET: dismissIfRow,
  DISMISS_SELF_IF_ROW: dismissIfRow,
  DISMISS_SELF_IF_FIRST_OR_LAST_SLOT: (s, c) => {
    const cards = gridCards(s);
    const cell = locate(s, c.instanceId);
    const first = cards[0] && locate(s, cards[0].instanceId);
    const lastCard = cards.at(-1);
    const last = lastCard && locate(s, lastCard.instanceId);
    if (cell === first || cell === last) dismissCard(s, c);
  },
  DISMISS_ADJACENT_CARD: (s, c) =>
    choose(s, {
      kind: 'dismiss',
      title: `${definition(c).name}: dismiss an adjacent card`,
      candidates: adjacent(s, c.instanceId)
        .filter(dismissible)
        .map((item) => item.instanceId),
      optional: false,
    }),
  DISMISS_LOWEST_RANK_IN_GRID: (s, c) => {
    const cards = faceUpCards(s);
    const min = Math.min(...cards.map((c) => definition(c).rank));
    choose(s, {
      kind: 'dismiss',
      title: `${definition(c).name}: dismiss a lowest-rank card`,
      candidates: cards.filter((c) => definition(c).rank === min && dismissible(c)).map((c) => c.instanceId),
      optional: false,
    });
  },
};
function placeCard(state: GameState, card: CardInstance) {
  if (!card.faceUp) return;
  const data = definition(card);
  if (data.isCameo && !cameoReveal(state, card)) {
    if (state.cameoUsedIds.includes(card.instanceId) && data.tags.includes('FLY')) fly(state, card, true);
    return;
  }
  if (data.tags.includes('FLY') && !fly(state, card, !!data.isCameo)) return;
  const root = definition(card).ability;
  const ability = root?.onPlace ?? (root?.trigger === 'ON_PLACE' ? root : undefined);
  if (!ability) return;
  const handler = placeHandlers[ability.type];
  if (!handler) throw new Error(`Unsupported placement ability: ${ability.type}`);
  handler(state, card, ability);
}
export function resolvePlacement(state: GameState, card: CardInstance) {
  const data = definition(card);
  const ability = data.ability?.onPlace ?? (data.ability?.trigger === 'ON_PLACE' ? data.ability : null);
  if (!ability && !data.tags.includes('FLY') && !data.isCameo) return;
  if (
    data.isCameo &&
    (!state.cameoUsedIds.includes(card.instanceId) || (!ability && !data.tags.includes('FLY')))
  ) {
    placeCard(state, card);
    return;
  }
  const type = ability?.type ?? (data.isCameo ? 'CAMEO' : 'FLY');
  if (!card.faceUp) {
    emit(state, {
      type: 'ability',
      cardId: card.cardId,
      instanceId: card.instanceId,
      ability: type,
      outcome: 'suppressed',
    });
    return;
  }
  observeAbility(state, card, type, () => placeCard(state, card));
}
export function resolveEvent(state: GameState, card: CardInstance, event: string) {
  const ability = definition(card).ability;
  const effect =
    event === 'ON_HIRE' && ability?.onHire
      ? ability.onHire
      : event === 'ON_DISMISS' && ability?.onDismiss
        ? ability.onDismiss
        : ability?.trigger === event
          ? ability
          : null;
  if (!effect) return;
  const handler = eventHandlers[effect.type];
  if (!handler) throw new Error(`Unsupported triggered ability: ${effect.type}`);
  observeAbility(state, card, effect.type, () => handler(state, card, effect));
}
export function resolvePostMarket(state: GameState, card: CardInstance) {
  const ability = definition(card).ability;
  if (ability && postMarketHandlers[ability.type])
    observeAbility(state, card, ability.type, () => postMarketHandlers[ability.type](state, card, ability));
}
