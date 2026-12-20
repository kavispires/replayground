/** Tunable arcade numbers. Single source of truth for physics, sizes, timers and scoring. */

export const LOGICAL_WIDTH = 384;
export const LOGICAL_HEIGHT = 240;

export const ARENA_LEFT = 8;
export const ARENA_RIGHT = 376;
export const ARENA_TOP = 8;
export const ARENA_BOTTOM = 200;

export const TILE = 8;
export const GRID_COLS = 46;
export const GRID_ROWS = 24;

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;
/** Timers within this of zero count as expired, absorbing floating-point drift from repeated `-= dt`. */
export const TIMER_EPSILON = 1e-6;

export const GRAVITY = 280;
export const BASE_VX = 62;
export const BLUE_SPEED_FACTOR = 1.15;
export const SPLIT_HOP_FACTOR = 0.72;
export const SPLIT_HOP_MAX = 165;
export const CEILING_DAMPING = 0.85;
export const CEILING_MIN_VY = 40;

export interface TierSpec {
  radius: number;
  bounceHeight: number;
  /** Upward speed that reaches exactly `bounceHeight`: sqrt(2 * g * h). */
  bounceVy: number;
  points: number;
}

const tier = (radius: number, bounceHeight: number, points: number): TierSpec => ({
  radius,
  bounceHeight,
  bounceVy: Math.sqrt(2 * GRAVITY * bounceHeight),
  points,
});

/** Standard balloons: 0 = XL … 3 = Small. */
export const TIERS: readonly TierSpec[] = [
  tier(24, 150, 50),
  tier(16, 122, 100),
  tier(10, 92, 150),
  tier(5, 62, 200),
];
export const SMALLEST_TIER = 3;

/** Zero-gravity hexagons: 0 = Large … 2 = Small. */
export const HEX_TIERS: readonly { radius: number; speed: number; points: number }[] = [
  { radius: 20, speed: 52, points: 120 },
  { radius: 12, speed: 62, points: 160 },
  { radius: 6, speed: 72, points: 220 },
];
export const SMALLEST_HEX_TIER = 2;

export const PLAYER_SPEED = 115;
export const PLAYER_WIDTH = 20;
export const PLAYER_HEIGHT = 28;
export const PLAYER_BODY_HALF_WIDTH = 7;
export const HURTBOX_WIDTH = 12;
export const HURTBOX_HEIGHT = 22;
export const PLAYER_GRAVITY = 700;
export const PLAYER_MAX_FALL = 360;
export const CLIMB_SPEED = 80;
export const ICE_DRIFT_TIME = 0.25;
export const SHOOT_LOCK_TIME = 0.07;
export const LADDER_WIDTH = 16;
export const LADDER_GRAB_RANGE = 8;

export const HARPOON_SPEED = 320;
export const ROPE_HALF_WIDTH = 1.5;
export const BULLET_SPEED = 480;
export const BULLET_SPREAD_VX = 45;
export const BULLET_RADIUS = 1.5;
export const MACHINE_GUN_COOLDOWN = 0.11;
export const GRAPPLE_TIME = 3.5;
export const FIRE_COOLDOWN = 0.12;

export const SHIELD_INVULN = 1.5;
export const RESPAWN_INVULN = 2;
export const HOURGLASS_TIME = 8;
export const SLOW_FACTOR = 0.5;
export const CLOCK_TIME = 5;
export const FREEZE_WARNING = 1.5;
export const DYNAMITE_WAVE_INTERVAL = 0.25;
export const PICKUP_TTL = 6;
export const PICKUP_BLINK = 2;
export const PICKUP_GRAVITY = 220;
export const PICKUP_SIZE = 12;
export const MAX_PICKUPS = 3;
export const DROP_CHANCE = 0.14;
export const FRUIT_BASE_POINTS = 500;
export const FRUIT_MAX_POINTS = 4000;

export const READY_TIME = 1.2;
export const PLAYER_HIT_TIME = 1.2;
export const STAGE_CLEAR_TIME = 2.5;
export const STAGE_CLEAR_SKIP_AFTER = 0.6;
export const HIT_STOP_TIME = 0.04;
export const FLOATING_TEXT_TTL = 0.8;
export const STARTING_LIVES = 3;
export const TOUR_TIME_LIMIT = 99;
export const TIME_BONUS_PER_SECOND = 100;

export const COMBO_CAP = 8;
export const FIRST_LIFE_MILESTONE = 50_000;
export const SECOND_LIFE_MILESTONE = 150_000;
export const LIFE_MILESTONE_STEP = 200_000;

export const PANIC_DANGER_WEIGHT = 18;
export const PANIC_MAX_LEVEL = 99;
export const PANIC_FILL_PER_POP = 14;
export const PANIC_RESPAWN_CLEAR_RADIUS = 72;
