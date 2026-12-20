import { definition } from '../data/seasons';
import {
  adjacent,
  canSwap,
  faceUpCards,
  gainRoyalties,
  gridCards,
  locate,
  note,
  numberParam,
  rewardOnce,
} from './helpers';
import { legendaryPostGridHandlers } from './legendaryMechanics';
import { positionPostGridHandlers } from './positionMechanics';
import { observeAbility } from './telemetry';
import type { CardInstance, GameState } from './types';

type RoundHandler = (state: GameState, card: CardInstance) => void;
export const lowFameHandlers: Record<string, RoundHandler> = {
  LOW_FAME_DISMISS: (state) => {
    state.marketBonusFame++;
    state.dismissDiscount += 2;
    note(state, 'Wasp granted 1 fame and discounted the next Dismiss by 2.');
  },
  LOW_FAME_HIBERNATE: (state) => {
    state.marketBonusFame++;
    state.choice = {
      kind: 'hibernate',
      title: 'Cockroach: choose a stack to hibernate next round',
      candidates: gridCards(state).map((card) => card.instanceId),
      optional: false,
    };
  },
  LOW_FAME_ROYALTIES: (state) => gainRoyalties(state, 2),
};
export const postGridHandlers: Record<string, RoundHandler> = {
  ...legendaryPostGridHandlers,
  ...positionPostGridHandlers,
  SWAP_ADJACENT: (state, card) => {
    const origin = locate(state, card.instanceId);
    if (!origin) return;
    state.choice = {
      kind: 'swap',
      title: `${definition(card).name}: swap with an adjacent stack?`,
      candidates: adjacent(state, card.instanceId)
        .filter((target) => {
          const cell = locate(state, target.instanceId);
          return cell && canSwap(origin, cell);
        })
        .map((card) => card.instanceId),
      optional: true,
      sourceId: card.instanceId,
    };
    if (!state.choice.candidates.length) state.choice = null;
  },
};

export function availableMoney(state: GameState) {
  return Math.max(0, state.spendingFame) + state.royalties;
}

export function pay(state: GameState, cost: number) {
  if (cost < 0 || availableMoney(state) < cost) throw new Error('Not enough fame or spendable Royalties.');
  const fame = Math.min(Math.max(0, state.spendingFame), cost);
  state.spendingFame -= fame;
  state.royalties -= cost - fame;
}

export { gainRoyalties, hibernate, rewardOnce } from './helpers';

export function postGridStep(state: GameState) {
  state.postGridIds ??= faceUpCards(state)
    .filter((card) => !definition(card).isCameo || state.cameoUsedIds.includes(card.instanceId))
    .filter(
      (card) => definition(card).ability?.trigger === 'POST_GRID' || definition(card).ability?.onPostGrid,
    )
    .map((card) => card.instanceId);
  const id = state.postGridIds.shift();
  if (!id) return false;
  const card = gridCards(state).find((card) => card.instanceId === id && card.faceUp);
  if (!card || state.rewardedIds.includes(`post:${id}`)) return true;
  const root = definition(card).ability;
  const type = root?.onPostGrid?.type ?? root?.type;
  const handler = type && postGridHandlers[type];
  if (!handler) throw new Error(`Unsupported post-grid ability: ${type}`);
  rewardOnce(state, `post:${id}`, () => observeAbility(state, card, type, () => handler(state, card)));
  return true;
}

export function lowFameStep(state: GameState) {
  for (const card of faceUpCards(state)) {
    const ability = definition(card).ability;
    if (ability?.trigger !== 'LOW_FAME' || state.currentFame >= numberParam(ability, 'threshold')) continue;
    const key = `low:${card.instanceId}`;
    if (state.rewardedIds.includes(key)) continue;
    const handler = lowFameHandlers[ability.type];
    if (!handler) throw new Error(`Unsupported low-fame ability: ${ability.type}`);
    rewardOnce(state, key, () => observeAbility(state, card, ability.type, () => handler(state, card)));
    return true;
  }
  return false;
}
