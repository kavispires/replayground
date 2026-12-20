import { definition } from '../data/seasons';
import { spotlightValue } from './economySpotlight';
import {
  adjacent,
  diagonal,
  faceUpCards,
  gridCards,
  locate,
  numberParam,
  stringParam,
  stringsParam,
  surrounding,
  tagWeight,
} from './helpers';
import { skyCards } from './skyAndRecall';
import type { Ability, CardInstance, GameState } from './types';

type ScoreHandler = (state: GameState, card: CardInstance, ability: Ability) => number;
const sameName = (cards: CardInstance[], name: string) =>
  cards.filter((c) => c.faceUp && definition(c).name === name).length;
export const fameHandlers: Record<string, ScoreHandler> = {
  KRAKEN_FAME: (s, c) => (s.returnedByCard[c.instanceId] ?? 0) * 3 + s.playerDeck.length,
  SPOTLIGHT_FAME: (s, c) => spotlightValue(s, c),
  SPOTLIGHT_REROLL: (s, c) => spotlightValue(s, c),
  SPOTLIGHT_LOSE: (s, c) => -spotlightValue(s, c),
  BONUS_FACEDOWN: (s) => gridCards(s).filter((card) => !card.faceUp).length * 2,
  BONUS_WOKEN: (s, c) => (s.wokeByCard[c.instanceId] ?? 0) * 2,
  BONUS_ROYALTIES_SPENT: (s, c) => (s.spentByCard[c.instanceId] ?? 0) * 2,
  BONUS_SLOT_ONE: (s, c) => {
    const cell = locate(s, c.instanceId);
    return cell?.row === 0 && cell.col === 0 ? 5 : 0;
  },
  BONUS_SLOT_SIX: (s, c) => {
    const cell = locate(s, c.instanceId);
    return cell?.row === 1 && cell.col === 2 ? 6 : 0;
  },
  BONUS_COLUMN_PARITY: (s, c) => {
    const col = locate(s, c.instanceId)?.col;
    return gridCards(s)
      .filter((other) => locate(s, other.instanceId)?.col === col)
      .every((other) => other.faceUp && definition(other).rank % 2 === definition(c).rank % 2)
      ? 3
      : 0;
  },
  BONUS_MOVED_CARDS: (s) => gridCards(s).filter((card) => s.movedIds.includes(card.instanceId)).length * 2,
  BONUS_RETAINED_CARDS: (s) =>
    gridCards(s).filter((card) => s.roundStartIds.includes(card.instanceId)).length * 3,
  BONUS_RANK_ASCENDING: (s) =>
    gridCards(s).filter((card) => {
      const index = s.placementHistory.map((item) => item.instanceId).lastIndexOf(card.instanceId);
      const current = s.placementHistory[index];
      const next = s.placementHistory[index + 1];
      return current && next && current.rank < next.rank;
    }).length * 2,
  BONUS_BELOW_SKY: (s, c) => {
    const cell = locate(s, c.instanceId);
    return cell?.row === 0 && skyCards(s).some((card) => locate(s, card.instanceId)?.col === cell.col)
      ? 4
      : 0;
  },
  BONUS_RANK_SIX_TO_EIGHTEEN: (s) =>
    faceUpCards(s).filter((card) => definition(card).rank >= 6 && definition(card).rank <= 18).length,
  BONUS_IF_WOKE: (s, c) => ((s.wokeByCard[c.instanceId] ?? 0) > 0 ? 2 : 0),
  BONUS_ADJACENT_FACEDOWN: (s, c) => (adjacent(s, c.instanceId).some((card) => !card.faceUp) ? 2 : 0),
  BONUS_PER_SKY_FLY: (s) =>
    skyCards(s).filter((card) => card.faceUp && definition(card).tags.includes('FLY')).length * 2,
  BONUS_PER_ROUND_DISMISSAL: (s) => s.dismissedThisRound.length * 2,
  BONUS_PER_GRID_CARD: (s) => gridCards(s).length,
  BONUS_IF_FIRST_OR_SIXTH: (s, c, a) => {
    const cell = locate(s, c.instanceId);
    return cell && ((cell.row === 0 && cell.col === 0) || (cell.row === 1 && cell.col === 2))
      ? numberParam(a, 'bonus')
      : 0;
  },
  BONUS_IF_BUTTON_USED: (s, _c, a) =>
    s.config.buttonCardId && !s.buttonFaceUp ? numberParam(a, 'bonus') : 0,
  BONUS_PER_MIN_RANK: (s, c, a) =>
    faceUpCards(s).filter(
      (card) =>
        definition(card).rank >= numberParam(a, 'minRank') &&
        (a.params.includeSelf || card.instanceId !== c.instanceId),
    ).length * numberParam(a, 'bonus'),
  BONUS_PER_ADJACENT_ODD_RANK: (s, c, a) =>
    adjacent(s, c.instanceId).filter((card) => card.faceUp && definition(card).rank % 2 === 1).length *
    numberParam(a, 'bonus'),
  BONUS_IF_MIN_GRID_SIZE: (s, _c, a) =>
    (a.params.faceUpOnly ? faceUpCards(s) : gridCards(s)).length >= numberParam(a, 'minCards')
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_IF_ADJACENT_SAME_PARITY: (s, c, a) =>
    adjacent(s, c.instanceId).some(
      (card) => card.faceUp && definition(card).rank % 2 === definition(c).rank % 2,
    )
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_PER_UNIQUE_RANK: (s, _c, a) =>
    new Set(faceUpCards(s).map((card) => definition(card).rank)).size * numberParam(a, 'bonus'),
  BONUS_PER_DISMISSED_STARTER: (s, _c, a) =>
    s.dismissedPile.filter((card) => definition(card).isStarter).length * numberParam(a, 'bonus'),
  BONUS_IF_ADJACENT_MAX_RANK: (s, c, a) =>
    adjacent(s, c.instanceId).every(
      (card) => card.faceUp && definition(card).rank <= numberParam(a, 'maxRank'),
    )
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_IF_ALL_FACEUP_UNIQUE: (s, _c, a) => {
    const cards = faceUpCards(s);
    return new Set(cards.map((card) => definition(card).name)).size === cards.length
      ? numberParam(a, 'bonus')
      : 0;
  },
  BONUS_PER_DIAGONAL_CARD: (s, c, a) => diagonal(s, c.instanceId).length * numberParam(a, 'bonus'),
  BONUS_PER_UNIQUE_DIAGONAL: (s, c, a) =>
    new Set(
      diagonal(s, c.instanceId)
        .filter((card) => card.faceUp)
        .map((card) => definition(card).name),
    ).size * numberParam(a, 'bonus'),
  BONUS_PER_EXACT_RANK: (s, _c, a) =>
    faceUpCards(s).filter((card) => definition(card).rank === numberParam(a, 'rank')).length *
    numberParam(a, 'bonus'),
  BONUS_IF_ADJACENT_TAG: (s, c, a) =>
    adjacent(s, c.instanceId).some(
      (card) => card.faceUp && definition(card).tags.includes(stringParam(a, 'tag')),
    )
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_PER_TAG_IN_GRID_OR_MARKET: (s, c, a) =>
    [...faceUpCards(s), ...s.market.filter((card): card is CardInstance => card !== null)].filter(
      (card) =>
        card.instanceId !== c.instanceId &&
        card.faceUp &&
        definition(card).tags.includes(stringParam(a, 'tag')),
    ).length * numberParam(a, 'bonus'),
  BONUS_IF_CORE_CORNER: (s, c, a) => {
    const cell = locate(s, c.instanceId);
    return cell && (cell.row === 0 || cell.row === 1) && (cell.col === 0 || cell.col === 2)
      ? numberParam(a, 'bonus')
      : 0;
  },
  BONUS_PER_EVEN_RANK_IN_ROW: (s, c, a) =>
    faceUpCards(s).filter(
      (card) =>
        locate(s, card.instanceId)?.row === locate(s, c.instanceId)?.row && definition(card).rank % 2 === 0,
    ).length * numberParam(a, 'bonus'),
  BONUS_PER_ADJACENT_TAG: (s, c, a) =>
    adjacent(s, c.instanceId).filter(
      (card) => card.faceUp && definition(card).tags.includes(stringParam(a, 'tag')),
    ).length * numberParam(a, 'bonus'),
  BONUS_IF_ANY_NAME_IN_GRID_OR_MARKET: (s, _c, a) =>
    [...faceUpCards(s), ...s.market.filter((card): card is CardInstance => card !== null)].some(
      (card) => card.faceUp && stringsParam(a, 'names').includes(definition(card).name),
    )
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_PER_SURROUNDING_CARD: (s, c, a) => surrounding(s, c.instanceId).length * numberParam(a, 'bonus'),
  BONUS_IF_MIN_DISMISSED: (s, _c, a) =>
    s.dismissedPile.length >= numberParam(a, 'minCards') ? numberParam(a, 'bonus') : 0,
  BONUS_PER_ANY_TAG: (s, _c, a) =>
    faceUpCards(s).filter((card) =>
      definition(card).tags.some((tag) => stringsParam(a, 'tags').includes(tag)),
    ).length * numberParam(a, 'bonus'),
  BONUS_PER_ADJACENT_EVEN_RANK: (s, c, a) =>
    adjacent(s, c.instanceId).filter((card) => card.faceUp && definition(card).rank % 2 === 0).length *
    numberParam(a, 'bonus'),
  BONUS_PER_CARD_IN_COLUMN: (s, c, a) =>
    s.grid
      .filter((cell) => cell.col === locate(s, c.instanceId)?.col)
      .reduce((count, cell) => count + cell.stack.length, 0) * numberParam(a, 'bonus'),
  BONUS_PER_UNIQUE_ADJACENT: (s, c, a) =>
    new Set(
      adjacent(s, c.instanceId)
        .filter((c) => c.faceUp)
        .map((c) => definition(c).name),
    ).size * numberParam(a, 'bonus'),
  BONUS_IF_NAME_IN_MARKET: (s, _c, a) =>
    sameName(
      s.market.filter((c): c is CardInstance => c !== null),
      stringParam(a, 'targetName'),
    ) > 0
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_IF_ROW: (s, c, a) =>
    locate(s, c.instanceId)?.row === (stringParam(a, 'row') === 'UPPER' ? 0 : 1)
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_IF_ROW_AND_DISMISS_AFTER_MARKET: (s, c, a) => fameHandlers.BONUS_IF_ROW(s, c, a),
  BONUS_IF_COLUMN: (s, c, a) =>
    locate(s, c.instanceId)?.col === numberParam(a, 'col') ? numberParam(a, 'bonus') : 0,
  BONUS_IF_MOST_OR_TIED_NAME_VS_MARKET: (s, _c, a) =>
    sameName(faceUpCards(s), stringParam(a, 'targetName')) >=
    sameName(
      s.market.filter((c): c is CardInstance => c !== null),
      stringParam(a, 'targetName'),
    )
      ? numberParam(a, 'bonus')
      : 0,
  BONUS_PER_MAX_RANK: (s, c, a) =>
    faceUpCards(s).filter(
      (item) =>
        definition(item).rank <= numberParam(a, 'maxRank') &&
        (a.params.includeSelf || item.instanceId !== c.instanceId),
    ).length * numberParam(a, 'bonus'),
  BONUS_IF_ANY_FACEDOWN: (s, _c, a) => (gridCards(s).some((c) => !c.faceUp) ? numberParam(a, 'bonus') : 0),
  BONUS_PER_DISMISSED_CARD: (s, _c, a) => s.dismissedPile.length * numberParam(a, 'bonus'),
  BONUS_PER_FACEUP_IN_GRID: (s, _c, a) => faceUpCards(s).length * numberParam(a, 'bonus'),
  BONUS_PER_CARD_IN_COLUMN_DIRECTION: (s, c, a) => {
    const origin = locate(s, c.instanceId);
    if (!origin) return 0;
    const below = stringParam(a, 'direction') === 'BELOW';
    const stackIndex = origin.stack.findIndex((card) => card.instanceId === c.instanceId);
    const inStack = below ? stackIndex : origin.stack.length - stackIndex - 1;
    const inColumn = s.grid
      .filter((cell) => cell.col === origin.col && (below ? cell.row > origin.row : cell.row < origin.row))
      .reduce((sum, cell) => sum + cell.stack.length, 0);
    return (inStack + inColumn) * numberParam(a, 'bonus');
  },
  BONUS_PER_TAG: (s, c, a) =>
    faceUpCards(s)
      .filter((item) => a.params.includeSelf || item.instanceId !== c.instanceId)
      .reduce((count, item) => count + tagWeight(s, item, stringParam(a, 'tag')), 0) *
    numberParam(a, 'bonus'),
  BONUS_PER_DISMISSED_PAIR: (s, _c, a) => {
    const counts = new Map<string, number>();
    for (const card of s.dismissedPile) counts.set(card.cardId, (counts.get(card.cardId) ?? 0) + 1);
    return (
      [...counts.values()].reduce((sum, count) => sum + Math.floor(count / 2), 0) * numberParam(a, 'bonus')
    );
  },
  BONUS_IF_MIN_DECK_SIZE: (s, _c, a) =>
    s.playerDeck.length >= numberParam(a, 'minCards') ? numberParam(a, 'bonus') : 0,
  BONUS_PER_REMAINING_DECK_CARD: (s, _c, a) => s.playerDeck.length * numberParam(a, 'bonus'),
};
function isCopyCard(card: CardInstance) {
  const type = definition(card).ability?.type;
  return type === 'COPY_HIGHEST_ADJACENT_FAME' || type === 'COPY_HIGHEST_DIAGONAL_FAME_PLUS_BONUS';
}
function copyFame(
  state: GameState,
  card: CardInstance,
  scores: Record<string, number>,
  visited: Set<string>,
): number {
  const ability = definition(card).ability;
  if (!ability) throw new Error('A copy card is missing its ability.');
  const chameleon = ability.type === 'COPY_HIGHEST_DIAGONAL_FAME_PLUS_BONUS';
  const nextVisited = new Set([...visited, card.instanceId]);
  // Ignore cyclic copy edges while retaining reachable non-copy fame.
  const targets = (chameleon ? diagonal(state, card.instanceId) : adjacent(state, card.instanceId)).filter(
    (target) => target.faceUp && !nextVisited.has(target.instanceId),
  );
  if (!targets.length) return 0;
  const highest = Math.max(
    ...targets.map((target) =>
      isCopyCard(target) ? copyFame(state, target, scores, nextVisited) : (scores[target.instanceId] ?? 0),
    ),
  );
  return highest + (chameleon ? numberParam(ability, 'bonus') : 0);
}
export function calculateFame(state: GameState): Record<string, number> {
  const scores: Record<string, number> = {};
  const copies: CardInstance[] = [];
  for (const card of faceUpCards(state)) {
    const data = definition(card);
    const ability = data.ability;
    if (data.isCameo && !state.cameoUsedIds.includes(card.instanceId)) {
      scores[card.instanceId] = data.baseFame;
      continue;
    }
    if (isCopyCard(card)) {
      copies.push(card);
      continue;
    }
    let bonus = 0;
    if (ability?.trigger === 'CHECK_FAME') {
      const handler = fameHandlers[ability.type];
      if (!handler) throw new Error(`Unsupported fame ability: ${ability.type}`);
      bonus = handler(state, card, ability);
    }
    scores[card.instanceId] = data.baseFame + bonus;
  }
  for (const card of copies) scores[card.instanceId] = copyFame(state, card, scores, new Set());
  return scores;
}

export function minimumTurnFame(state: GameState): number {
  return faceUpCards(state).reduce((minimum, card) => {
    const ability = definition(card).ability;
    return ability?.type === 'MINIMUM_TURN_FAME'
      ? Math.max(minimum, numberParam(ability, 'minimum'))
      : minimum;
  }, 0);
}

export function lowFameHireDiscount(state: GameState): number {
  return faceUpCards(state).reduce((discount, card) => {
    const ability = definition(card).ability;
    if (
      ability?.type !== 'HIRE_DISCOUNT_IF_LOW_FAME' ||
      state.currentFame >= numberParam(ability, 'threshold')
    )
      return discount;
    return discount + numberParam(ability, 'discount');
  }, 0);
}
