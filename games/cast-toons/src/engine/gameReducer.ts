import { produce } from 'immer';
import { definition } from '../data/seasons';
import { postMarketHandlers, resolveEvent, resolvePostMarket } from './abilityRegistry';
import { activateButton, buttonPowers, buttonRules, buttonStep } from './buttonManager';
import { emptyState, startGame } from './deckBuilder';
import { finalRoyaltyStep, resolveEconomyChoice, spotlightStep } from './economySpotlight';
import { calculateFame, lowFameHireDiscount, minimumTurnFame } from './fameCalculator';
import { flipStep } from './flipResolver';
import {
  canSwap,
  collectGrid,
  discardMarketCard,
  dismissCard,
  faceUpCards,
  gridCards,
  hireCard,
  locate,
  marketDismissible,
  moveCard,
  note,
  returnCard,
  shuffle,
} from './helpers';
import { boxUsedCameo, resolveLegendaryChoice } from './legendaryMechanics';
import { dismissCost, forcedHireTarget, hireCost, refillOne } from './marketManager';
import { availableMoney, hibernate, lowFameStep, pay, postGridStep } from './roundMechanics';
import { resolveSkyChoice } from './skyAndRecall';
import { emit } from './telemetry';
import type { GameAction, GameState } from './types';

function requireRule(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function beginRefill(state: GameState) {
  state.resumeAfterRefill = state.phase;
}
function beginMarket(state: GameState) {
  if (lowFameStep(state)) {
    state.phase = 'CHECK_FAME';
    return;
  }
  const discount = lowFameHireDiscount(state);
  state.hireDiscount += discount;
  state.spendingFame = state.currentFame + state.marketBonusFame;
  state.marketBonusFame = 0;
  state.actionsRemaining += 2;
  state.phase = 'MARKET';
  note(
    state,
    `${state.currentFame} fame earned. Take up to two market actions.${discount ? ` Firefly discounted your next Hire by ${discount} fame.` : ''}`,
  );
}
function buyFromMarket(state: GameState, id: string) {
  const index = state.market.findIndex((card) => card?.instanceId === id);
  const card = state.market[index];
  requireRule(!!card, 'This card is no longer available.');
  requireRule(state.actionsRemaining > 0, 'No market actions remain. End the market phase.');
  const cost = hireCost(state, index);
  requireRule(availableMoney(state) >= cost, 'Not enough fame to hire this card.');
  pay(state, cost);
  state.hireDiscount = 0;
  state.actionsRemaining--;
  state.market[index] = null;
  emit(state, { type: 'marketAction', action: 'hire', cardId: card.cardId, instanceId: card.instanceId });
  hireCard(state, card);
}
function chooseTargets(state: GameState, ids: string[]) {
  const choice = state.choice;
  requireRule(!!choice, 'There is no pending choice.');
  requireRule(
    new Set(ids).size === ids.length && ids.every((id) => choice.candidates.includes(id)),
    'Select only legal, distinct targets.',
  );
  requireRule(
    choice.kind === 'refresh' || ids.length <= (choice.maxTargets ?? 1),
    `Select at most ${choice.maxTargets ?? 1} targets.`,
  );
  requireRule(choice.optional || ids.length > 0, 'This effect requires a target.');
  emit(state, {
    type: 'choice',
    sourceId: choice.sourceId,
    declined: !ids.length || (choice.optionAction === 'cameo' && ids[0] === '0'),
  });
  state.choice = null;
  if (resolveLegendaryChoice(state, choice, ids)) return;
  if (!ids.length && choice.optional && choice.kind !== 'refresh') return;
  if (resolveEconomyChoice(state, choice, ids)) return;
  if (choice.kind === 'flipSelected') {
    for (const id of ids)
      state.automatic.push({ type: 'flipCard', sourceId: choice.sourceId ?? id, targetId: id });
    return;
  }
  if (resolveSkyChoice(state, choice, ids)) return;
  if (choice.kind === 'stack') {
    const source = choice.sourceId && locate(state, choice.sourceId);
    const target = gridCards(state).find((card) => card.instanceId === ids[0]);
    requireRule(!!source && !!target, 'The stack source or target is missing.');
    moveCard(state, target, source);
    return;
  }
  if (choice.kind === 'hibernate') {
    for (const id of ids) {
      const card = gridCards(state).find((card) => card.instanceId === id);
      requireRule(!!card, 'The hibernation target is missing.');
      hibernate(state, card);
      if (choice.persistent && !state.persistentHeldIds.includes(id)) state.persistentHeldIds.push(id);
    }
    return;
  }
  if (choice.kind === 'refresh') {
    state.marketRefreshIds = [...ids];
    beginRefill(state);
    return;
  }
  if (choice.kind === 'swap' || choice.kind === 'flipSwap') {
    if (choice.pairFirst) {
      const source = locate(state, ids[0]);
      requireRule(!!source, 'The first swap stack is missing.');
      state.choice = {
        ...choice,
        pairFirst: false,
        sourceId: ids[0],
        optional: false,
        title: 'Choose the second stack to swap',
        candidates: gridCards(state)
          .filter((card) => {
            const target = locate(state, card.instanceId);
            return target && canSwap(source, target);
          })
          .map((card) => card.instanceId),
      };
      return;
    }
    requireRule(!!choice.sourceId, 'The swap source is missing.');
    const targetId = ids[0];
    requireRule(!!targetId && !!locate(state, targetId), 'The selected swap target is unavailable.');
    if (choice.kind === 'flipSwap')
      state.automatic.push({ type: 'flipCard', sourceId: choice.sourceId, targetId });
    state.automatic.push({ type: 'swapSlots', sourceId: choice.sourceId, targetId });
    return;
  }
  for (const id of ids) {
    if (choice.kind === 'dismiss' || choice.kind === 'return') {
      const card = gridCards(state).find((c) => c.instanceId === id);
      requireRule(!!card, 'The target is no longer in the grid.');
      if (choice.kind === 'dismiss') {
        requireRule(dismissCard(state, card, { allowFaceDown: true }), 'This card cannot be dismissed.');
      } else {
        const cell = locate(state, id);
        requireRule(returnCard(state, card), 'This card cannot be returned.');
        const mover = gridCards(state).find((c) => c.instanceId === choice.takeSpace);
        if (mover && cell) moveCard(state, mover, cell);
      }
    } else if (choice.kind === 'hireDismissed') {
      const card = state.dismissedPile.find((c) => c.instanceId === id);
      requireRule(!!card, 'That dismissed card is unavailable.');
      state.dismissedPile = state.dismissedPile.filter((c) => c.instanceId !== id);
      hireCard(state, card);
    } else {
      const index = state.market.findIndex((c) => c?.instanceId === id);
      const card = state.market[index];
      requireRule(!!card, 'That market card is unavailable.');
      state.market[index] = null;
      hireCard(state, card);
    }
  }
  if (choice.refill && ids.length) beginRefill(state);
}
function step(state: GameState) {
  if (state.choice || state.phase === 'SETUP' || state.phase === 'GAME_OVER') return;
  const refreshId = state.marketRefreshIds.shift();
  if (refreshId) {
    const index = state.market.findIndex((card) => card?.instanceId === refreshId);
    const card = state.market[index];
    requireRule(!!card, 'A selected market-refresh card is unavailable.');
    state.market[index] = null;
    discardMarketCard(state, card);
    note(state, `${definition(card).name} left the market.`);
    return;
  }
  if (state.resumeAfterRefill) {
    if (refillOne(state)) {
      state.resumeAfterRefill = null;
    }
    return;
  }
  if (state.phase !== 'FLIP' && (state.automatic.length || state.revealedCardId)) {
    flipStep(state);
    return;
  }
  if (state.phase !== 'FLIP' && state.triggers.length) {
    const trigger = state.triggers.shift();
    requireRule(!!trigger, 'The pending trigger is missing.');
    resolveEvent(
      state,
      { instanceId: trigger.instanceId, cardId: trigger.cardId, faceUp: true, placedOrder: 0 },
      trigger.event,
    );
    return;
  }
  switch (state.phase) {
    case 'FLIP':
      flipStep(state);
      break;
    case 'POST_FLIP_TRIGGERS':
      if (state.automatic.length) {
        flipStep(state);
        break;
      }
      if (postGridStep(state)) break;
      if (spotlightStep(state)) break;
      state.phase = 'CHECK_FAME';
      state.finalScoreChecked = false;
      state.fameByCard = calculateFame(state);
      state.currentFame = 0;
      state.scoreCursor = 0;
      note(state, 'The cast is ready. Counting fame...');
      break;
    case 'CHECK_FAME': {
      const cards = faceUpCards(state);
      const card = cards[state.scoreCursor++];
      const minimum = card ? 0 : minimumTurnFame(state);
      if (card) state.currentFame += state.fameByCard[card.instanceId] ?? 0;
      else if (state.currentFame < minimum) {
        state.currentFame = minimum;
        note(state, `Skunk raised this turn's scored fame to ${minimum}.`);
      } else if (finalRoyaltyStep(state)) {
        break;
      } else if (state.currentFame >= 30) {
        state.phase = 'GAME_OVER';
        state.result = 'victory';
        note(state, '30 fame! Your cast is a hit.');
      } else if (state.config.buttonCardId && state.buttonFaceUp && !state.skippedButton) {
        state.phase = 'BUTTON';
        note(state, 'Choose whether to activate your Button before the Market.');
      } else beginMarket(state);
      break;
    }
    case 'BUTTON':
      buttonStep(state);
      break;
    case 'MARKET': {
      const forced = forcedHireTarget(state);
      if (forced) buyFromMarket(state, forced.instanceId);
      break;
    }
    case 'POST_MARKET_DISMISS': {
      if (boxUsedCameo(state)) break;
      const id = state.postMarketIds.shift();
      if (id) {
        const card = gridCards(state).find((c) => c.instanceId === id);
        if (card?.faceUp) resolvePostMarket(state, card);
      } else {
        const recalledId = state.recalledForDismiss.shift();
        if (recalledId) {
          const target = [...gridCards(state), ...state.playerDeck].find(
            (card) => card.instanceId === recalledId,
          );
          if (target) dismissCard(state, target, { allowFaceDown: true });
        } else {
          state.phase = 'CLEANUP';
          state.cleanupStage = 'refill';
        }
      }
      break;
    }
    case 'CLEANUP':
      if (state.cleanupStage === 'refill' || state.cleanupStage === 'refillAfterChurn') {
        if (refillOne(state)) state.cleanupStage = state.cleanupStage === 'refill' ? 'churnFirst' : 'collect';
      } else if (state.cleanupStage === 'churnFirst' || state.cleanupStage === 'churnSecond') {
        const lastIndex = state.market.length - 1;
        const indices = {
          default: [0, lastIndex],
          'cheap-market': [0, 1],
          'expensive-market': [lastIndex, lastIndex - 1],
        }[state.config.soloRules];
        const index = indices[state.cleanupStage === 'churnFirst' ? 0 : 1];
        const card = state.market[index];
        if (card) {
          discardMarketCard(state, card);
          state.market[index] = null;
          note(state, `${definition(card).name} discarded from the market.`);
        }
        state.cleanupStage = state.cleanupStage === 'churnFirst' ? 'churnSecond' : 'refillAfterChurn';
      } else {
        if (state.cleanupStage === 'collect') {
          collectGrid(state, true);
          state.cleanupStage = 'shuffle';
        } else {
          state.currentFame = 0;
          state.spendingFame = 0;
          state.marketBonusFame = 0;
          state.actionsRemaining = 0;
          state.hireDiscount = 0;
          state.dismissDiscount = 0;
          state.royalties += state.earnedRoyalties;
          state.earnedRoyalties = 0;
          state.rewardedIds = [];
          state.postGridIds = null;
          state.roundStartIds = gridCards(state).map((card) => card.instanceId);
          state.movedIds = [];
          state.wokeByCard = {};
          state.dismissedThisRound = [];
          state.marketResumePhase = null;
          state.firstPlacedSlot = null;
          state.fameByCard = {};
          state.pending = [];
          state.seenFlipStates = [];
          state.order = Math.max(0, ...gridCards(state).map((card) => card.placedOrder));
          state.round++;
          state.placementHistory = [];
          state.returnedByCard = {};
          state.spotlightDie = null;
          state.previousSpotlightDie = null;
          state.spotlightOverride = null;
          state.spotlightRerolled = false;
          state.spotlightProcessed = [];
          state.spotlightCardValues = {};
          state.spentByCard = {};
          state.finalScoreChecked = false;
          state.skippedButton = false;
          shuffle(state.playerDeck, state);
          state.phase = 'FLIP';
          note(state, `Round ${state.round}: your cast shuffled for the next flip.`);
        }
      }
      break;
  }
}
// UI calls use Immer drafts; headless simulations own an isolated mutable state.
export function applyGameAction(draft: GameState, action: Exclude<GameAction, { type: 'START' | 'RESET' }>) {
  if (draft.events) draft.events = [];
  draft.error = null;
  if (action.type === 'STEP') {
    step(draft);
    return;
  }
  if (action.type === 'CHOOSE') {
    chooseTargets(draft, action.ids);
    return;
  }
  if (action.type === 'USE_BUTTON' || action.type === 'SKIP_BUTTON') {
    requireRule(
      draft.phase === 'BUTTON' &&
        !!draft.config.buttonCardId &&
        draft.buttonFaceUp &&
        !draft.buttonEffect &&
        !draft.choice &&
        !draft.triggers.length &&
        !draft.resumeAfterRefill,
      'The Button can only be activated after fame counting and before the Market.',
    );
    if (action.type === 'SKIP_BUTTON') {
      requireRule(!buttonRules(draft).mustRefreshMarket, 'Tasmania Devil requires a Button market refresh.');
      draft.skippedButton = true;
      beginMarket(draft);
    } else {
      requireRule(buttonPowers(draft).includes(action.power), 'This Button power is not available.');
      activateButton(draft, action.power);
    }
    return;
  }
  requireRule(
    draft.phase === 'MARKET' && !draft.choice && !draft.triggers.length && !draft.resumeAfterRefill,
    'Wait until the current ability finishes.',
  );
  const forced = forcedHireTarget(draft);
  if (forced)
    requireRule(
      action.type === 'HIRE' && action.id === forced.instanceId,
      `${definition(forced).name} must be hired before taking another market action.`,
    );
  if (action.type === 'END_MARKET') {
    if (draft.marketResumePhase) {
      draft.phase = draft.marketResumePhase;
      draft.marketResumePhase = null;
      draft.actionsRemaining = 0;
      return;
    }
    draft.phase = 'POST_MARKET_DISMISS';
    draft.postMarketIds = faceUpCards(draft)
      .filter((card) => {
        const ability = definition(card).ability;
        return ability && postMarketHandlers[ability.type];
      })
      .map((card) => card.instanceId);
    return;
  }
  requireRule(draft.actionsRemaining > 0, 'No market actions remain. End the market phase.');
  if (action.type === 'HIRE') {
    buyFromMarket(draft, action.id);
  } else if (action.type === 'DISMISS') {
    const card = gridCards(draft).find((c) => c.instanceId === action.id);
    requireRule(!!card && marketDismissible(card), 'Choose a face-up card that can be dismissed.');
    requireRule(
      draft.playerDeck.length + gridCards(draft).length >= 4,
      'You must retain at least three cards in your cast.',
    );
    const cost = dismissCost(draft, card);
    requireRule(availableMoney(draft) >= cost, 'Not enough fame to dismiss this card.');
    pay(draft, cost);
    draft.dismissDiscount = 0;
    draft.actionsRemaining--;
    requireRule(dismissCard(draft, card, { paid: true }), 'This card cannot be dismissed.');
    emit(draft, {
      type: 'marketAction',
      action: 'dismiss',
      cardId: card.cardId,
      instanceId: card.instanceId,
    });
  }
}
export function gameReducer(state: GameState, action: GameAction): GameState {
  try {
    if (action.type === 'RESET') return emptyState();
    if (action.type === 'START') return startGame(action.config);
    return produce(state, (draft) => applyGameAction(draft, action));
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    return { ...state, error: error.message };
  }
}
export function isAutomatic(state: GameState) {
  return (
    !state.choice &&
    !state.error &&
    state.phase !== 'SETUP' &&
    state.phase !== 'GAME_OVER' &&
    (state.phase !== 'BUTTON' ||
      !!state.buttonEffect ||
      (buttonRules(state).mustRefreshMarket && !buttonRules(state).allowBoth)) &&
    (state.phase !== 'MARKET' ||
      state.triggers.length > 0 ||
      !!state.resumeAfterRefill ||
      !!forcedHireTarget(state))
  );
}
