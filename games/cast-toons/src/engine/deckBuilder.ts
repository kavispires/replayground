import { BUTTON_CARDS, CARDS, SEASONS, STARTER_PACKS } from '../data/seasons';
import { random, shuffle } from './helpers';
import { insertMarketCard } from './marketManager';
import type { CardDefinition, CardInstance, GameState, SetupConfig } from './types';

export const DEFAULT_CONFIG: SetupConfig = {
  starterPack: 1,
  seasons: [1],
  difficulty: 'normal',
  soloRules: 'default',
  selectedCardIds: CARDS.filter(
    (card) => card.season === 1 && !card.isStarter && !card.isCameo && !card.soloExcluded,
  ).map((card) => card.id),
  seed: 1,
  buttonCardId: null,
  cameoCardIds: [],
};
function resolveButtonSelection(config: SetupConfig): SetupConfig {
  if (config.buttonCardId !== 'random') return config;
  const eligible = BUTTON_CARDS.filter(
    (card) => !card.requiredSeason || config.seasons.includes(card.requiredSeason),
  );
  const button = eligible[Math.floor(random({ rng: config.seed >>> 0 }) * eligible.length)];
  if (!button) throw new Error('No Button cards are available for the selected seasons.');
  return { ...config, buttonCardId: button.id };
}
export function poolDetails(config: SetupConfig) {
  const { buttonCardId } = resolveButtonSelection(config);
  const pool = CARDS.filter(
    (card) =>
      ((card.isButtonCard && card.id === buttonCardId) ||
        (card.isCameo && config.cameoCardIds.includes(card.id)) ||
        (card.season !== undefined &&
          !card.isCameo &&
          config.seasons.includes(card.season) &&
          config.selectedCardIds.includes(card.id))) &&
      !card.isStarter &&
      !card.soloExcluded,
  );
  const count = pool.reduce((total, card) => total + card.count, 0);
  const combined = config.seasons.length >= 2 || count > 60;
  const prices = combined ? [3, 3, 4, 7, 10, 15, 15] : [3, 4, 7, 10, 15];
  const keepAfterMarket = combined;
  const kept = { easy: 31, normal: 28, hard: 25 }[config.difficulty] + (keepAfterMarket ? prices.length : 0);
  const discard = combined
    ? Math.max(0, count - kept)
    : { easy: 17, normal: 20, hard: 23 }[config.difficulty];
  const required = combined ? kept : discard + prices.length;
  return { pool, count, combined, prices, discard, required, keepAfterMarket };
}
export function emptyState(): GameState {
  return {
    phase: 'SETUP',
    config: DEFAULT_CONFIG,
    playerDeck: [],
    grid: [],
    toonDeck: [],
    market: [],
    prices: [],
    dismissedPile: [],
    toonDiscardPile: [],
    pending: [],
    triggers: [],
    choice: null,
    round: 1,
    order: 0,
    rng: 1,
    currentFame: 0,
    spendingFame: 0,
    marketBonusFame: 0,
    hireDiscount: 0,
    dismissDiscount: 0,
    royalties: 0,
    earnedRoyalties: 0,
    rewardedIds: [],
    hibernateUntil: {},
    roundStartIds: [],
    movedIds: [],
    postGridIds: null,
    wokeByCard: {},
    dismissedThisRound: [],
    recalledForDismiss: [],
    placementHistory: [],
    marketRoyalties: {},
    spotlightDie: null,
    previousSpotlightDie: null,
    spotlightOverride: null,
    spotlightRerolled: false,
    spotlightProcessed: [],
    spotlightCardValues: {},
    spentByCard: {},
    finalScoreChecked: false,
    boxedCards: [],
    cameoUsedIds: [],
    cameoSavedIds: [],
    cameoActivationPending: null,
    persistentHeldIds: [],
    returnedByCard: {},
    buttonFaceUp: false,
    skippedButton: false,
    buttonEffect: null,
    marketResumePhase: null,
    firstPlacedSlot: null,
    fameByCard: {},
    scoreCursor: 0,
    actionsRemaining: 0,
    postMarketIds: [],
    cleanupStage: 'refill',
    resumeAfterRefill: null,
    result: null,
    log: [],
    error: null,
    seenFlipStates: [],
    automatic: [],
    revealedCardId: null,
    placementEffects: [],
    marketRefreshIds: [],
  };
}
function instances(cards: CardDefinition[], starter: boolean): CardInstance[] {
  return cards.flatMap((card) =>
    Array.from({ length: starter ? (card.soloCount ?? card.count) : card.count }, (_, i) => ({
      instanceId: `${starter ? 'starter' : 'toon'}_${card.id}_${i}`,
      cardId: card.id,
      faceUp: !starter,
      placedOrder: 0,
    })),
  );
}
export function startGame(config: SetupConfig): GameState {
  if (!['default', 'cheap-market', 'expensive-market'].includes(config.soloRules))
    throw new Error('Choose valid Solo Rules: Default, Cheap Market, or Expensive Market.');
  config = resolveButtonSelection(config);
  if (
    new Set(config.cameoCardIds).size !== config.cameoCardIds.length ||
    config.cameoCardIds.some(
      (id) =>
        !CARDS.some(
          (card) => card.id === id && card.isCameo && card.season && config.seasons.includes(card.season),
        ),
    )
  )
    throw new Error('Choose only matching Legendary Cameos for the selected seasons.');
  if (config.buttonCardId !== null && !BUTTON_CARDS.some((card) => card.id === config.buttonCardId))
    throw new Error('Select one valid rank-26 Button card, or play without the Button.');
  const button = BUTTON_CARDS.find((card) => card.id === config.buttonCardId);
  if (button?.requiredSeason && !config.seasons.includes(button.requiredSeason))
    throw new Error(`${button.name} requires Season ${button.requiredSeason}.`);
  const details = poolDetails(config);
  const starter = CARDS.filter(
    (card) => card.starterPack === config.starterPack && card.isStarter && !card.soloExcluded,
  );
  if (
    !STARTER_PACKS.some((pack) => pack.id === config.starterPack) ||
    !starter.length ||
    !config.seasons.length ||
    config.seasons.some((id) => !SEASONS.some((season) => season.id === id))
  )
    throw new Error('Select a valid starting pack and at least one market season.');
  if (details.count < details.required)
    throw new Error(
      `This pool needs at least ${details.required} cards; only ${details.count} are selected.`,
    );
  const state = emptyState();
  state.config = config;
  state.buttonFaceUp = config.buttonCardId !== null;
  state.rng = config.seed >>> 0;
  state.playerDeck = instances(starter, true);
  if (state.playerDeck.length !== 6) throw new Error('A starting pack must contain exactly six cards.');
  state.toonDeck = instances(details.pool, false);
  state.prices = details.prices;
  state.market = details.prices.map(() => null);
  shuffle(state.toonDeck, state);
  state.toonDiscardPile = state.toonDeck.splice(0, details.discard);
  for (let i = 0; i < state.prices.length; i++) {
    const card = state.toonDeck.shift();
    if (card) insertMarketCard(state, card);
  }
  shuffle(state.playerDeck, state);
  state.phase = 'FLIP';
  state.log = [`Starting Pack ${config.starterPack} ready. ${details.discard} cards discarded during setup.`];
  return state;
}
