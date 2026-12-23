export type GameMode = 'speed' | 'memory' | 'simon_says';

/** Phases of a single day inside the engine; menus and reports are UI state. */
export type DayPhase = 'ready' | 'playing' | 'paused' | 'blimp' | 'complete' | 'failed';

export type WaveSubPhase = 'none' | 'memorize' | 'reveal' | 'recall' | 'between';

export type CustomerArchetype =
  | 'regular_a'
  | 'regular_b'
  | 'movie_star'
  | 'banker'
  | 'monk'
  | 'gossip'
  | 'clown'
  | 'crank_caller'
  | 'thief'
  | 'graffiti_artist'
  | 'policeman';

export type CriminalArchetype = 'crank_caller' | 'thief' | 'graffiti_artist';

export type ToppingLevel = 1 | 2 | 3 | 4;

export interface ToppingTier {
  level: ToppingLevel;
  name: string;
  baseValue: number;
  maxStack: number;
}

export interface ToppingDefinition {
  id: string;
  color: string;
  funFact: string;
  isCustom?: boolean;
  tiers: readonly [ToppingTier, ToppingTier, ToppingTier, ToppingTier];
}

export interface PizzaStamp {
  toppingId: string;
  /** Normalized -1..1 on the crust. */
  x: number;
  y: number;
  rotation: number;
}

export interface CustomPizza {
  id: string;
  name: string;
  stamps: PizzaStamp[];
}

export interface Point {
  x: number;
  y: number;
}

export interface CustomerSlot extends Point {
  id: string;
}

export type LayoutTemplate = 'central_plaza' | 'twin_avenues' | 'bottom_boulevard';
export type CityTheme = 'suburb' | 'metro' | 'beach' | 'arctic' | 'moon' | 'mars';

export interface CityDefinition {
  id: string;
  index: number;
  name: string;
  theme: CityTheme;
  layoutTemplate: LayoutTemplate;
  basePatienceSec: number;
  kitchenSlots: Point[];
  policeSlot: Point | null;
  customerSlots: CustomerSlot[];
  unlockPool: string[];
  newArchetypes: CustomerArchetype[];
}

export interface DayDefinition {
  id: string;
  cityId: string;
  dayNumber: 1 | 2 | 3;
  globalDay: number;
  totalOrders: number;
  cashGoal: number;
  spawnIntervalSec: { min: number; max: number };
  maxConcurrentOrders: number;
  allowedArchetypes: CustomerArchetype[];
  criminalChance: number;
  waveSizes: number[];
}

export interface Kitchen extends Point {
  id: string;
  slotIndex: number;
  toppingId: string;
  obscuredTimer: number;
  couponCost: number;
  flashTimer: number;
}

export interface ActiveOrder {
  id: number;
  slotId: string;
  archetype: CustomerArchetype;
  isCriminal: boolean;
  toppingId: string;
  isHidden: boolean;
  /** Expected dispatch position in Simon Says; null for the Policeman and criminals. */
  sequenceIndex: number | null;
  isHighlighted: boolean;
  patience: number;
  maxPatience: number;
  isHeld: boolean;
  orderMultiplier: number;
  /** True for orders that count toward the day's quota. */
  countsTowardQuota: boolean;
  /** Seconds since the customer appeared, for pop-in animation. */
  age: number;
  /** Used for a short shake when an action is rejected. */
  shakeTimer: number;
  /** Which wave the order belongs to (wave modes). */
  wave: number;
}

export interface HeldStack {
  toppingId: string;
  isCriminal: boolean;
  orderIds: number[];
}

export interface DeliveryRoute {
  points: Point[];
  length: number;
}

/** A police car's round trip: station → criminal's house → station. */
export interface PoliceRun {
  id: number;
  slotId: string;
  archetype: CustomerArchetype;
  toppingId: string;
  route: DeliveryRoute;
  progress: number;
  duration: number;
  arrested: boolean;
}

export interface DeliveryCourier {
  id: number;
  slotId: string;
  route: DeliveryRoute;
  progress: number;
  duration: number;
  tipAmount: number;
  color: string;
}

export interface TipDrop extends Point {
  id: number;
  slotId: string;
  amount: number;
  ttl: number;
  maxTtl: number;
}

export interface BlimpDrop extends Point {
  id: number;
  targetY: number;
  amount: number;
  ttl: number;
  landed: boolean;
}

export interface BlimpState {
  x: number;
  timer: number;
  dropsLeft: number;
  dropTimer: number;
  drops: BlimpDrop[];
}

export interface WaveState {
  index: number;
  size: number;
  subPhase: WaveSubPhase;
  timer: number;
  /** Simon Says: how many customers have been revealed so far. */
  revealed: number;
  nextExpectedSequence: number;
  /** Simon Says: seconds between reveals for this wave. */
  beat: number;
  /** Orders still to appear during a Simon reveal, in sequence order. */
  pending: ActiveOrder[];
}

export interface DayStats {
  delivered: number;
  wrong: number;
  hangups: number;
  outOfOrder: number;
  criminalsReported: number;
  frenzies: number;
  tipsCollected: number;
  blimpCash: number;
  /** Legitimate orders resolved (delivered, wrong, or hung up). */
  resolved: number;
  spawned: number;
  levelUps: string[];
}

export interface GameState {
  mode: GameMode;
  phase: DayPhase;
  pausedFrom: DayPhase | null;
  city: CityDefinition;
  day: DayDefinition;
  rngState: number;
  time: number;
  phaseTimer: number;
  kitchens: Kitchen[];
  police: Point | null;
  orders: ActiveOrder[];
  held: HeldStack | null;
  couriers: DeliveryCourier[];
  policeRuns: PoliceRun[];
  tips: TipDrop[];
  blimp: BlimpState | null;
  cash: number;
  stars: number;
  comboCount: number;
  comboToppingId: string | null;
  frenzyTimer: number;
  bankerTimer: number;
  monkTimer: number;
  /** Memory / Simon Says: a delivered Monk makes the next wave's preview longer. */
  calmNextWave: boolean;
  spawnTimer: number;
  nextId: number;
  policemanQueue: string[];
  toppingLevels: Record<string, ToppingLevel>;
  toppingColors: Record<string, string>;
  wave: WaveState | null;
  stats: DayStats;
  events: GameEvent[];
}

export type GameAction =
  | { type: 'pickup'; orderId: number }
  | { type: 'cancel' }
  | { type: 'kitchen'; index: number }
  | { type: 'police' }
  | { type: 'collectTip'; tipId: number }
  | { type: 'collectBag'; bagId: number }
  | { type: 'coupon'; index: number }
  | { type: 'togglePause' };

export type GameEvent =
  | { type: 'ring'; orderId: number; criminal: boolean }
  | { type: 'pickup'; orderId: number; count: number }
  | { type: 'swap'; orderId: number }
  | { type: 'reject'; orderId: number; reason: 'stack_full' | 'mismatch' | 'locked' }
  | { type: 'cancel' }
  | { type: 'delivered'; kitchenIndex: number; count: number; amount: number; x: number; y: number }
  | { type: 'wrong'; kitchenIndex: number | null; count: number; x: number; y: number }
  | { type: 'out_of_order'; x: number; y: number }
  | { type: 'reported'; amount: number; x: number; y: number }
  | { type: 'arrested'; x: number; y: number }
  | { type: 'crank'; kitchenIndex: number; x: number; y: number }
  | { type: 'thief'; kitchenIndex: number; amount: number; x: number; y: number }
  | { type: 'graffiti'; kitchenIndex: number; x: number; y: number }
  | { type: 'hangup'; orderId: number; x: number; y: number }
  | { type: 'tip_spawn'; tipId: number }
  | { type: 'tip_collect'; amount: number; x: number; y: number; auto: boolean }
  | { type: 'tip_expire'; tipId: number }
  | { type: 'frenzy'; toppingId: string; level: ToppingLevel }
  | { type: 'combo'; count: number; toppingId: string }
  | { type: 'combo_break' }
  | { type: 'coupon'; kitchenIndex: number; cost: number; converted: number }
  | { type: 'special'; archetype: 'banker' | 'monk' | 'gossip' | 'clown'; x: number; y: number }
  | { type: 'policeman'; orderId: number }
  | { type: 'wave_start'; index: number; size: number }
  | { type: 'beat'; index: number }
  | { type: 'recall' }
  | { type: 'go' }
  | { type: 'blimp_start' }
  | { type: 'bag_collect'; amount: number; x: number; y: number }
  | { type: 'day_complete' }
  | { type: 'day_failed' };

export interface HudSnapshot {
  mode: GameMode;
  phase: DayPhase;
  cityName: string;
  dayNumber: number;
  cash: number;
  cashGoal: number;
  ordersRemaining: number;
  totalOrders: number;
  stars: number;
  comboCount: number;
  comboToppingId: string | null;
  frenzyTimer: number;
  bankerTimer: number;
  monkTimer: number;
  calmNextWave: boolean;
  heldCount: number;
  heldMaxStack: number;
  heldToppingId: string | null;
  heldIsCriminal: boolean;
  heldIsHidden: boolean;
  waveSubPhase: WaveSubPhase;
  waveTimer: number;
  waveIndex: number;
  waveCount: number;
  nextExpectedSequence: number;
  coupons: Array<{ toppingId: string; cost: number; affordable: boolean }>;
}

export interface DayResult {
  mode: GameMode;
  cityIndex: number;
  dayNumber: number;
  totalOrders: number;
  delivered: number;
  wrong: number;
  hangups: number;
  outOfOrder: number;
  accuracy: number;
  cash: number;
  cashGoal: number;
  salesBonus: number;
  satisfactionBonus: number;
  stars: number;
  perfect: boolean;
  blimpCash: number;
  criminalsReported: number;
  frenzies: number;
  total: number;
  toppingLevels: Record<string, ToppingLevel>;
  levelUps: string[];
}
