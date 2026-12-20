import type { EngineEvent } from './telemetry';

export type GamePhase =
  | 'SETUP'
  | 'FLIP'
  | 'POST_FLIP_TRIGGERS'
  | 'CHECK_FAME'
  | 'BUTTON'
  | 'MARKET'
  | 'POST_MARKET_DISMISS'
  | 'CLEANUP'
  | 'GAME_OVER';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type SoloRules = 'default' | 'cheap-market' | 'expensive-market';
export interface Ability {
  trigger?: string;
  type: string;
  params: Partial<Record<string, string | number | boolean | string[]>>;
  onHire?: Ability;
  onDismiss?: Ability;
  onPlace?: Ability;
  onPostGrid?: Ability;
}
export interface CardDefinition {
  id: string;
  imageId: string;
  name: string;
  season?: number;
  starterPack?: number;
  rank: number;
  count: number;
  soloCount?: number;
  isStarter: boolean;
  isButtonCard?: boolean;
  isCameo?: boolean;
  requiredSeason?: number;
  persistentHibernate?: boolean;
  soloExcluded: boolean;
  baseFame: number;
  tags: string[];
  flags: {
    cannotBeFlipped: boolean;
    cannotBeDismissed: boolean;
    cannotBeReturned: boolean;
    cannotBeMoved?: boolean;
    requiresFameDismissal?: boolean;
    mustBeHired?: boolean;
  };
  specialEffectText: string | null;
  abilityText: string | null;
  shortAbilityText?: string;
  ability: Ability | null;
}
export interface CardInstance {
  instanceId: string;
  cardId: string;
  faceUp: boolean;
  placedOrder: number;
}
export interface GridCell {
  row: number;
  col: number;
  stack: CardInstance[];
}
export interface SetupConfig {
  starterPack: number;
  seasons: number[];
  difficulty: Difficulty;
  soloRules: SoloRules;
  selectedCardIds: string[];
  seed: number;
  buttonCardId: string | null;
  cameoCardIds: string[];
}
export interface PendingEffect {
  type: 'stack' | 'flip' | 'return' | 'above' | 'below' | 'slot' | 'swap' | 'hibernate' | 'conditionalStack';
  sourceId: string;
  maxRank?: number;
  row?: number;
  col?: number;
}
export interface Choice {
  kind:
    | 'dismiss'
    | 'hireDismissed'
    | 'hireMarket'
    | 'refresh'
    | 'return'
    | 'swap'
    | 'flipSwap'
    | 'hibernate'
    | 'recall'
    | 'wake'
    | 'stack'
    | 'option'
    | 'marketCoin'
    | 'flipSelected'
    | 'cameoDismiss'
    | 'cameoReturn'
    | 'griffinWake'
    | 'rearrange'
    | 'destination';
  title: string;
  candidates: string[];
  optional: boolean;
  sourceId?: string;
  refill?: boolean;
  takeSpace?: string;
  destination?: 'top' | 'bottom' | 'stack' | 'next' | 'sky';
  drawAfter?: boolean;
  temporary?: boolean;
  activateReveal?: boolean;
  maxTargets?: number;
  pairFirst?: boolean;
  stackSource?: string;
  options?: { id: string; label: string }[];
  optionAction?: 'rerollValue' | 'dieForCard' | 'spend' | 'finalScore' | 'echidna' | 'cameo';
  persistent?: boolean;
  rearrangeSourceId?: string;
}
export interface Trigger {
  cardId: string;
  instanceId: string;
  event: 'ON_HIRE' | 'ON_DISMISS';
}
export type AutomaticEffect =
  | {
      type: 'dismissTop' | 'dismissBottom' | 'drawStack' | 'drawDeck' | 'phoenixRecall' | 'griffinArrange';
      sourceId: string;
    }
  | {
      type:
        | 'flipCard'
        | 'swapSlots'
        | 'flipFaceUp'
        | 'dismissGrid'
        | 'stackOnCard'
        | 'dismissAny'
        | 'cameoReturn';
      sourceId: string;
      targetId: string;
    }
  | { type: 'drawReplacement'; sourceId: string; row: number; col: number; stackIndex: number }
  | { type: 'moveStack'; sourceId: string; row: number; col: number };
export type ButtonPower = 'market' | 'recast' | 'both' | 'royalties';
export interface ButtonEffect {
  power: ButtonPower;
  stage: 'discardMarket' | 'refillMarket' | 'collectCast' | 'shuffleCast';
}
export interface GameState {
  events?: EngineEvent[];
  phase: GamePhase;
  config: SetupConfig;
  playerDeck: CardInstance[];
  grid: GridCell[];
  toonDeck: CardInstance[];
  market: (CardInstance | null)[];
  prices: number[];
  dismissedPile: CardInstance[];
  toonDiscardPile: CardInstance[];
  pending: PendingEffect[];
  triggers: Trigger[];
  choice: Choice | null;
  round: number;
  order: number;
  rng: number;
  currentFame: number;
  spendingFame: number;
  marketBonusFame: number;
  hireDiscount: number;
  dismissDiscount: number;
  royalties: number;
  earnedRoyalties: number;
  rewardedIds: string[];
  hibernateUntil: Record<string, number>;
  roundStartIds: string[];
  movedIds: string[];
  postGridIds: string[] | null;
  wokeByCard: Record<string, number>;
  dismissedThisRound: string[];
  recalledForDismiss: string[];
  placementHistory: { instanceId: string; rank: number }[];
  marketRoyalties: Record<string, number>;
  spotlightDie: number | null;
  previousSpotlightDie: number | null;
  spotlightOverride: number | null;
  spotlightRerolled: boolean;
  spotlightProcessed: string[];
  spotlightCardValues: Record<string, number>;
  spentByCard: Record<string, number>;
  finalScoreChecked: boolean;
  boxedCards: CardInstance[];
  cameoUsedIds: string[];
  cameoSavedIds: string[];
  cameoActivationPending: string | null;
  persistentHeldIds: string[];
  returnedByCard: Record<string, number>;
  buttonFaceUp: boolean;
  skippedButton: boolean;
  buttonEffect: ButtonEffect | null;
  marketResumePhase: 'POST_MARKET_DISMISS' | null;
  firstPlacedSlot: { row: number; col: number } | null;
  fameByCard: Record<string, number>;
  scoreCursor: number;
  actionsRemaining: number;
  postMarketIds: string[];
  cleanupStage: 'refill' | 'churnFirst' | 'churnSecond' | 'refillAfterChurn' | 'collect' | 'shuffle';
  resumeAfterRefill: GamePhase | null;
  result: 'victory' | 'defeat' | null;
  log: string[];
  error: string | null;
  seenFlipStates: string[];
  automatic: AutomaticEffect[];
  revealedCardId: string | null;
  placementEffects: PendingEffect[];
  marketRefreshIds: string[];
}
export type GameAction =
  | { type: 'USE_BUTTON'; power: ButtonPower }
  | { type: 'SKIP_BUTTON' }
  | { type: 'START'; config: SetupConfig }
  | { type: 'STEP' }
  | { type: 'HIRE'; id: string }
  | { type: 'DISMISS'; id: string }
  | { type: 'CHOOSE'; ids: string[] }
  | { type: 'END_MARKET' }
  | { type: 'RESET' };
