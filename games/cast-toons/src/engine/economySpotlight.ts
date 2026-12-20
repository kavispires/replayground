import { definition } from '../data/seasons';
import { faceUpCards, gridCards, note, numberParam, random, unicornActive } from './helpers';
import { gainRoyalties, rewardOnce } from './roundMechanics';
import { emit } from './telemetry';
import type { Ability, CardInstance, Choice, GameState } from './types';

type Handler = (state: GameState, card: CardInstance, ability: Ability) => void;
const rollDie = (state: GameState) => Math.floor(random(state) * 6) + 1;
export function spotlightValue(state: GameState, card: CardInstance) {
  if (state.spotlightDie === null && state.spotlightOverride === null)
    throw new Error('Spotlight must be resolved before scoring a Spotlight card.');
  if (unicornActive(state) && state.spotlightCardValues[card.instanceId] !== undefined)
    return state.spotlightCardValues[card.instanceId];
  const value = state.spotlightOverride ?? state.spotlightCardValues[card.instanceId] ?? state.spotlightDie;
  if (value === null) throw new Error('Spotlight has no resolved value.');
  return value;
}
export function optionChoice(
  state: GameState,
  title: string,
  action: NonNullable<Choice['optionAction']>,
  values: number[],
  sourceId?: string,
  labels?: string[],
) {
  if (!values.length) throw new Error('A numeric choice needs at least one valid option.');
  state.choice = {
    kind: 'option',
    title,
    optionAction: action,
    sourceId,
    optional: false,
    candidates: values.map(String),
    options: values.map((value, index) => ({ id: String(value), label: labels?.[index] ?? String(value) })),
  };
}
export function spendRoyalty(state: GameState, amount: number) {
  if (!Number.isInteger(amount) || amount < 0 || state.royalties < amount)
    throw new Error('Not enough spendable Royalties.');
  state.royalties -= amount;
}
export function putMarketCoin(state: GameState, source: CardInstance) {
  const candidates = state.market.filter((card) => card !== null);
  if (!state.royalties || !candidates.length) {
    note(state, `${definition(source).name}: no spendable Royalty or available Market card.`);
    return;
  }
  state.choice = {
    kind: 'marketCoin',
    title: `${definition(source).name}: place one spendable Royalty on a Market card`,
    sourceId: source.instanceId,
    candidates: candidates.map((card) => card.instanceId),
    optional: false,
  };
}
export const economyPlaceHandlers: Record<string, Handler> = {
  GAIN_ROYALTIES: (s, c, a) =>
    rewardOnce(s, `reveal:${c.instanceId}`, () => gainRoyalties(s, numberParam(a, 'amount'))),
  GAIN_AND_PLACE_MARKET_ROYALTY: (s, c) =>
    rewardOnce(s, `reveal:${c.instanceId}`, () => {
      gainRoyalties(s, 2);
      putMarketCoin(s, c);
    }),
  PAY_OR_FLIP: (s, c) => {
    if (s.royalties > 0) spendRoyalty(s, 1);
    else {
      c.faceUp = false;
      emit(s, { type: 'selfFlip', cardId: c.cardId, instanceId: c.instanceId });
      note(s, 'Ocelot cannot pay a spendable Royalty and turned face down.');
    }
  },
  FLIP_ANY: (s, c) => {
    const candidates = gridCards(s).filter(
      (card) => card.instanceId !== c.instanceId && card.faceUp && !definition(card).flags.cannotBeFlipped,
    );
    if (candidates.length)
      s.choice = {
        kind: 'flipSelected',
        title: 'Jellyfish: flip any number of other cards',
        candidates: candidates.map((card) => card.instanceId),
        optional: true,
        maxTargets: candidates.length,
      };
  },
  WAKE_ALL: (s, c) => {
    emit(s, {
      type: 'wakeOpportunity',
      sourceId: c.instanceId,
      candidates: gridCards(s).filter((card) => !card.faceUp).length,
    });
    s.automatic.push(
      ...gridCards(s)
        .filter((card) => !card.faceUp)
        .map((card) => ({ type: 'flipFaceUp' as const, sourceId: c.instanceId, targetId: card.instanceId })),
    );
  },
  SPEND_FOR_FAME: (s, c) =>
    rewardOnce(s, `spend:${c.instanceId}`, () => {
      optionChoice(
        s,
        'Mandrill: spend Royalties for +2 fame each',
        'spend',
        Array.from({ length: s.royalties + 1 }, (_, index) => index),
        c.instanceId,
      );
    }),
};

export const economyEventHandlers: Record<string, Handler> = {
  GAIN_ROYALTIES: (s, _c, a) => gainRoyalties(s, numberParam(a, 'amount')),
};

export function spotlightStep(state: GameState) {
  const cards = faceUpCards(state).filter((card) => definition(card).tags.includes('SPOTLIGHT'));
  if (!cards.length) return false;
  if (state.spotlightDie === null) {
    state.spotlightDie = rollDie(state);
    note(state, `Spotlight rolled ${state.spotlightDie}.`);
    return true;
  }
  for (const card of cards) {
    const type = definition(card).ability?.type;
    if (state.spotlightProcessed.includes(card.instanceId)) continue;
    state.spotlightProcessed.push(card.instanceId);
    if (type === 'SPOTLIGHT_REROLL') {
      if (!state.spotlightRerolled) {
        state.previousSpotlightDie = state.spotlightDie;
        state.spotlightDie = rollDie(state);
        state.spotlightRerolled = true;
        state.spotlightCardValues = {};
        state.spotlightProcessed = state.spotlightProcessed.filter((id) => !id.startsWith('unicorn:'));
        note(
          state,
          `${definition(card).name} rerolled Spotlight from ${state.previousSpotlightDie} to ${state.spotlightDie}.`,
        );
      }
      optionChoice(
        state,
        `${definition(card).name}: choose its old or new fame value`,
        'rerollValue',
        [...new Set([state.previousSpotlightDie ?? state.spotlightDie, state.spotlightDie])],
        card.instanceId,
      );
      return true;
    }
  }
  if (unicornActive(state)) {
    for (const card of faceUpCards(state)) {
      const key = `unicorn:${card.instanceId}`;
      if (state.spotlightProcessed.includes(key)) continue;
      state.spotlightProcessed.push(key);
      optionChoice(
        state,
        `${definition(card).name}: choose its Spotlight die`,
        'dieForCard',
        [1, 2, 3, 4, 5, 6],
        card.instanceId,
      );
      return true;
    }
  }
  return false;
}

export function finalRoyaltyStep(state: GameState) {
  if (state.finalScoreChecked) return false;
  state.finalScoreChecked = true;
  const limit = unicornActive(state) ? state.royalties : Math.min(3, state.royalties);
  if (limit < 1 || state.currentFame + limit < 30) return false;
  const values = [
    0,
    ...Array.from({ length: limit }, (_, index) => index + 1).filter(
      (amount) => state.currentFame + amount >= 30,
    ),
  ];
  optionChoice(
    state,
    'Final score: contribute spendable Royalties?',
    'finalScore',
    values,
    undefined,
    values.map((amount) =>
      amount ? `Spend ${amount}: ${state.currentFame + amount} final fame` : 'Keep Royalties',
    ),
  );
  return true;
}

export function resolveEconomyChoice(state: GameState, choice: Choice, ids: string[]) {
  if (choice.kind === 'marketCoin') {
    const target = state.market.find((card) => card?.instanceId === ids[0]);
    if (!target) throw new Error('The market coin target is unavailable.');
    spendRoyalty(state, 1);
    state.marketRoyalties[target.instanceId] = (state.marketRoyalties[target.instanceId] ?? 0) + 1;
    note(state, `Placed one spendable Royalty on ${definition(target).name}.`);
    return true;
  }
  if (choice.kind !== 'option') return false;
  const value = Number(ids[0]);
  if (!Number.isInteger(value)) throw new Error('Choose a valid numeric option.');
  switch (choice.optionAction) {
    case 'rerollValue':
    case 'dieForCard':
      if (!choice.sourceId) throw new Error('The die choice source is missing.');
      state.spotlightCardValues[choice.sourceId] = value;
      break;
    case 'spend':
      if (!choice.sourceId) throw new Error('The Royalty spending source is missing.');
      spendRoyalty(state, value);
      state.spentByCard[choice.sourceId] = (state.spentByCard[choice.sourceId] ?? 0) + value;
      break;
    case 'finalScore':
      spendRoyalty(state, value);
      state.currentFame += value;
      break;
    case 'echidna':
      state.spotlightDie ??= value;
      state.spotlightOverride = value;
      state.spotlightCardValues = {};
      state.spotlightProcessed = state.spotlightProcessed.filter((key) => !key.startsWith('unicorn:'));
      state.phase = 'POST_FLIP_TRIGGERS';
      break;
    default:
      throw new Error('Unsupported numeric choice.');
  }
  note(state, `${choice.title}: ${value}.`);
  return true;
}
