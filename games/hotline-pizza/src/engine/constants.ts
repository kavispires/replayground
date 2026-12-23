/** Tunable numbers for Hotline Pizza. Everything gameplay-relevant lives here. */

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 600;
export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 510;
export const TOP_BAR_HEIGHT = 50;
export const BOTTOM_BAR_HEIGHT = 40;

/** Safe area for map nodes, in map coordinates. */
export const SAFE_MARGIN = { minX: 70, maxX: 890, minY: 85, maxY: 455 } as const;
export const MIN_SLOT_SPACING = 105;
export const MIN_KITCHEN_SPACING = 120;
export const MIN_SLOT_TO_KITCHEN = 115;
export const LAYOUT_JITTER = 10;

export const MAX_FRAME_DT = 0.05;

/** Day generation. Wave modes earn less per order (no fast-tip pressure, fewer Frenzies), so their goal is lower. */
export const GOAL_FACTOR = { speed: 0.85, memory: 0.42, simon_says: 0.4 } as const;
export const SPAWN_MIN_BASE = 2.5;
export const SPAWN_MIN_SLOPE = 0.04;
export const SPAWN_MIN_FLOOR = 1.35;
export const SPAWN_MAX_BASE = 3.6;
export const SPAWN_MAX_SLOPE = 0.05;
export const MAX_CONCURRENT_ORDERS = 7;

/** Value and pickup capacity for topping levels 1..4. */
export const LEVEL_CURVE = [
  { baseValue: 10, maxStack: 1 },
  { baseValue: 20, maxStack: 2 },
  { baseValue: 35, maxStack: 3 },
  { baseValue: 50, maxStack: 4 },
] as const;
export const MAX_LEVEL = 4;

/** When true, picking up a different topping returns the held stack and swaps; when false it is rejected. */
export const SWAP_ON_MISMATCH = true;

export const STARTING_STARS = 5;
export const MAX_STARS = 5;
export const STAR_GAIN_FAST_DELIVERY = 0.25;
export const FAST_DELIVERY_PATIENCE_FRACTION = 0.5;
export const STAR_GAIN_FRENZY = 0.5;
export const STAR_LOSS_WRONG = 1;
export const STAR_LOSS_HANGUP = 1;
export const STAR_LOSS_POLICEMAN_HANGUP = 0.5;
export const STAR_LOSS_THIEF = 0.5;
export const STAR_LOSS_GRAFFITI = 0.5;
export const STAR_LOSS_OUT_OF_ORDER = 1;

export const FRENZY_THRESHOLD = 5;
export const FRENZY_DURATION = 10;
export const FRENZY_MULTIPLIER = 2;

export const COURIER_SPEED = 680;
/** Policemen place their orders from the station instead of a house. */
export const POLICE_SLOT_ID = 'police';
export const MIN_POLICE_RUN = 1.5;
export const MAX_POLICE_RUN = 3;
export const MIN_COURIER_DURATION = 0.75;
export const MAX_COURIER_DURATION = 1.65;
export const TIP_TTL = 6;
export const TIP_BLINK_TIME = 2;
export const MOVIE_STAR_TIP = 500;

export const BANKER_DURATION = 10;
export const MONK_DURATION = 8;
export const MONK_SLOWDOWN = 0.5;
export const MONK_WAVE_PREVIEW_SCALE = 1.5;

export const CRIMINAL_REWARD = 500;
export const THIEF_STEAL = 150;
export const GRAFFITI_DURATION = 5;

export const COUPON_BASE_COST = 200;
export const COUPON_STEP_COST = 100;

export const READY_DURATION = 1.6;
export const SPAWN_RETRY_DELAY = 0.5;
export const KITCHEN_FLASH = 0.35;

export const MEMORIZE_BASE = 2;
export const MEMORIZE_PER_CUSTOMER = 0.9;
export const SIMON_BEAT = 0.85;
export const SIMON_REVEAL_TAIL = 0.6;
export const WAVE_GAP = 0.9;
export const WAVE_CRIMINAL_CHANCE_SCALE = 1.5;

export const BLIMP_DURATION = 8;
export const BLIMP_BAGS = 8;
export const BLIMP_BAG_VALUE = 30;
export const BLIMP_BAG_TTL = 3.5;
export const BLIMP_BAG_FALL_SPEED = 160;

export const SATISFACTION_BONUS_PER_HALF_STAR = 250;
export const SALES_BONUS_RATE = 0.25;
export const MASTER_CHEF_BONUS = 2000;

export const BONUS_ROUND_SECONDS = 60;
export const BONUS_PIZZAS = 5;
export const BONUS_CRUST_RADIUS = 150;
export const BONUS_PERFECT_RADIUS = 18;
export const BONUS_PARTIAL_RADIUS = 32;
export const BONUS_PERFECT_POINTS = 100;
export const BONUS_PARTIAL_POINTS = 50;
export const BONUS_EXTRA_PENALTY = 25;
export const BONUS_POINTS_PER_SECOND = 100;

export const DESIGNER_UNLOCK_TOPPINGS = 5;
export const STARTING_TOPPINGS = ['cheese', 'pepperoni', 'mushroom', 'sausage'] as const;
