export type GameMode = 'tour' | 'panic';
export type GamePhase =
  'ready' | 'playing' | 'paused' | 'player_hit' | 'stage_clear' | 'game_over' | 'victory';

export type WeaponType = 'single' | 'double' | 'grapple' | 'machine_gun';
export type PickupType =
  Exclude<WeaponType, 'single'> | 'shield' | 'hourglass' | 'clock' | 'dynamite' | 'fruit' | 'extra_life';

export type BalloonTier = 0 | 1 | 2 | 3;
export type BalloonKind = 'standard' | 'hexagon';
export type BalloonSpecial = 'none' | 'clock' | 'star';
export type BalloonColor = 'red' | 'blue' | 'green' | 'gold';
export type BlockType = 'solid' | 'breakable' | 'invisible' | 'ice';
export type Theme = 'sunset' | 'night' | 'temple' | 'glacier' | 'city';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  /** Edge-triggered: true only on the tick the button went down. */
  firePressed: boolean;
  fireHeld: boolean;
  pausePressed: boolean;
}

export interface Player {
  /** Horizontal center. */
  x: number;
  /** Feet (bottom edge). */
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  state: 'idle' | 'run' | 'climb' | 'shoot' | 'fall' | 'hit';
  shootLockTimer: number;
  fireCooldown: number;
  weapon: WeaponType;
  hasShield: boolean;
  invulnTimer: number;
  onIce: boolean;
  /** Index into `GameState.ladders` while climbing, otherwise -1. */
  ladder: number;
}

export interface Balloon {
  id: number;
  kind: BalloonKind;
  special: BalloonSpecial;
  tier: BalloonTier;
  color: BalloonColor;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  enteringArena: boolean;
}

export interface Projectile {
  id: number;
  kind: 'harpoon' | 'grapple' | 'bullet';
  x: number;
  /** Where the rope is anchored (the shooter's feet). Unused by bullets. */
  baseY: number;
  /** Top of the rope, or the bullet's position. */
  tipY: number;
  vx: number;
  vy: number;
  anchored: boolean;
  anchorTimer: number;
}

export interface Pickup {
  id: number;
  type: PickupType;
  /** Horizontal center. */
  x: number;
  /** Bottom edge. */
  y: number;
  vy: number;
  ttl: number;
}

/** A rectangle of blocks in pixel space. Multi-tile breakables break as one piece. */
export interface Block {
  id: number;
  type: BlockType;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  revealed: boolean;
  hiddenPickup?: PickupType;
}

export interface Ladder {
  x: number;
  top: number;
  bottom: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
}

export interface StageDefinition {
  id: number;
  code: string;
  name: string;
  hint: string;
  theme: Theme;
  timeLimit: number;
  iceFloor?: boolean;
  /** Tile-grid rectangles (46 × 24 cells inside the arena). */
  blocks: Array<{
    col: number;
    row: number;
    w: number;
    h: number;
    type: BlockType;
    hp?: number;
    hiddenPickup?: PickupType;
  }>;
  /** Ladders are two tiles wide; `row` is the top tile and `h` the height in tiles. */
  ladders?: Array<{ col: number; row: number; h: number }>;
  /** Feet position: column center and the row whose top edge the player stands on (24 = arena floor). */
  playerSpawn: { col: number; row: number };
  balloons: Array<{
    kind: BalloonKind;
    tier: BalloonTier;
    color: BalloonColor;
    /** Center in tile units (fractions allowed). */
    col: number;
    row: number;
    dirX: -1 | 1;
    dirY?: -1 | 1;
  }>;
}

export type GameEvent =
  | {
      type: 'pop';
      x: number;
      y: number;
      tier: BalloonTier;
      kind: BalloonKind;
      color: BalloonColor;
      radius: number;
      multiplier: number;
    }
  | { type: 'fire'; weapon: WeaponType }
  | { type: 'block_hit'; x: number; y: number; broken: boolean }
  | { type: 'reveal'; x: number; y: number }
  | { type: 'pickup'; pickup: PickupType; x: number; y: number }
  | { type: 'shield_break'; x: number; y: number }
  | { type: 'player_hit'; x: number; y: number; reason: 'balloon' | 'time' }
  | { type: 'life_up' }
  | { type: 'freeze' }
  | { type: 'star'; count: number }
  | { type: 'dynamite_wave' }
  | { type: 'stage_clear'; bonus: number }
  | { type: 'level_up'; level: number }
  | { type: 'game_over' }
  | { type: 'victory' }
  | { type: 'ready' };

export interface PanicState {
  level: number;
  /** Pops-worth of fill toward the next level. */
  progress: number;
  spawnTimer: number;
}

export interface GameState {
  mode: GameMode;
  phase: GamePhase;
  phaseTimer: number;
  tick: number;
  rngState: number;
  stageIndex: number;
  theme: Theme;
  timeRemaining: number;
  iceFloor: boolean;
  score: number;
  lives: number;
  nextLifeScore: number;
  player: Player;
  balloons: Balloon[];
  projectiles: Projectile[];
  pickups: Pickup[];
  blocks: Block[];
  ladders: Ladder[];
  floatingTexts: FloatingText[];
  nextId: number;
  comboKey: string;
  comboCount: number;
  freezeTimer: number;
  slowTimer: number;
  hitStopTimer: number;
  dynamiteWaves: number;
  dynamiteTimer: number;
  fruitStreak: number;
  missedThisStage: boolean;
  panic: PanicState;
  /** Things that happened since the last frame; the renderer and audio drain this. */
  events: GameEvent[];
}

export interface HudSnapshot {
  mode: GameMode;
  phase: GamePhase;
  score: number;
  lives: number;
  weapon: WeaponType;
  hasShield: boolean;
  stageIndex: number;
  stageCode: string;
  stageName: string;
  timeRemaining: number;
  comboMultiplier: 1 | 2 | 4 | 8;
  panicLevel: number;
  panicGauge: number;
  inDanger: boolean;
  freezeTimer: number;
  slowTimer: number;
}
