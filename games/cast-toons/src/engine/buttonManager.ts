import { definition } from '../data/seasons';
import { optionChoice } from './economySpotlight';
import { collectGrid, discardMarketCard, faceUpCards, gainRoyalties, note, shuffle } from './helpers';
import { refillOne } from './marketManager';
import type { ButtonPower, GameState } from './types';

export function buttonRules(state: GameState) {
  const cards = faceUpCards(state);
  return {
    allowBoth: cards.some((card) => definition(card).ability?.params.allowBoth === true),
    mustRefreshMarket: cards.some((card) => definition(card).ability?.params.mustRefreshMarket === true),
    allowRoyalties: cards.some((card) => definition(card).ability?.params.allowRoyalties === true),
  };
}

export function buttonPowers(state: GameState): ButtonPower[] {
  const rules = buttonRules(state);
  const powers: ButtonPower[] = rules.mustRefreshMarket ? ['market'] : ['market', 'recast'];
  if (rules.allowBoth) powers.push('both');
  if (rules.allowRoyalties && !rules.mustRefreshMarket) powers.push('royalties');
  return powers;
}

export function activateButton(state: GameState, power: ButtonPower) {
  state.buttonFaceUp = false;
  if (power === 'royalties') {
    gainRoyalties(state, 2);
    optionChoice(state, 'Echidna: choose your Spotlight value', 'echidna', [1, 2, 3, 4, 5, 6]);
    note(state, 'Echidna used the Button instead of refreshing or recasting.');
    return;
  }
  state.buttonEffect = { power, stage: power === 'recast' ? 'collectCast' : 'discardMarket' };
  note(
    state,
    `Button activated: ${power === 'both' ? 'refresh market and recast' : power === 'market' ? 'refresh market' : 'recast'}.`,
  );
}

export function buttonStep(state: GameState) {
  const effect = state.buttonEffect;
  if (!effect) {
    const rules = buttonRules(state);
    if (rules.mustRefreshMarket && !rules.allowBoth) activateButton(state, 'market');
    return;
  }
  if (effect.stage === 'discardMarket') {
    for (const card of state.market) if (card) discardMarketCard(state, card);
    state.market = state.prices.map(() => null);
    effect.stage = 'refillMarket';
    note(state, 'The entire casting call was discarded.');
  } else if (effect.stage === 'refillMarket') {
    if (refillOne(state)) {
      if (effect.power === 'both') effect.stage = 'collectCast';
      else {
        state.buttonEffect = null;
        state.phase = 'POST_FLIP_TRIGGERS';
        note(state, 'Market refreshed. Counting fame again.');
      }
    }
  } else if (effect.stage === 'collectCast') {
    collectGrid(state);
    effect.stage = 'shuffleCast';
    note(state, 'The entire studio returned to your deck for a recast.');
  } else {
    shuffle(state.playerDeck, state);
    state.currentFame = 0;
    state.spendingFame = 0;
    state.fameByCard = {};
    state.scoreCursor = 0;
    state.pending = [];
    state.automatic = [];
    state.revealedCardId = null;
    state.placementEffects = [];
    state.firstPlacedSlot = null;
    state.postGridIds = null;
    state.seenFlipStates = [];
    state.order = 0;
    state.buttonEffect = null;
    state.phase = 'FLIP';
    note(state, `Round ${state.round}: your cast shuffled for a recast.`);
  }
}
