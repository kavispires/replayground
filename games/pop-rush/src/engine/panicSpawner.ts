import { ARENA_LEFT, ARENA_RIGHT, ARENA_TOP, PANIC_FILL_PER_POP, PANIC_MAX_LEVEL } from './constants';
import { balloonRadius, balloonWeight, createBalloon } from './physics';
import { random, randomRange, weightedPick } from './prng';
import type {
  Balloon,
  BalloonColor,
  BalloonKind,
  BalloonSpecial,
  BalloonTier,
  GameState,
  Theme,
} from './types';

const COLORS: readonly BalloonColor[] = ['red', 'blue', 'green'];
const THEMES: readonly Theme[] = ['night', 'sunset', 'city', 'glacier', 'temple'];

export const panicSpawnInterval = (level: number): number => Math.max(0.9, 3 - level * 0.08);
/** Spawning pauses while the screen holds at least this much balloon weight. */
export const panicMaxWeight = (level: number): number => Math.min(10 + level * 0.8, 30);
export const panicLevelCapacity = (level: number): number => 100 + level * 6;
export const panicTheme = (level: number): Theme => THEMES[Math.floor((level - 1) / 5) % THEMES.length];

function standardTierWeights(level: number): readonly (readonly [BalloonTier, number])[] {
  return [
    [0, Math.max(0, level - 2) * 0.5],
    [1, 2 + level * 0.15],
    [2, 3],
    [3, Math.max(0.5, 2 - level * 0.1)],
  ];
}

const HEX_TIER_WEIGHTS: readonly (readonly [BalloonTier, number])[] = [
  [0, 2],
  [1, 3],
  [2, 1],
];

/** Picks the next Panic balloon from the level's mix; Clock and Star balloons are rare and gold. */
export function rollPanicBalloon(state: GameState, id: number): Balloon {
  const level = state.panic.level;
  let special: BalloonSpecial = 'none';
  const specialRoll = random(state);
  if (level >= 2 && specialRoll < 0.03) special = 'clock';
  else if (level >= 3 && specialRoll < 0.05) special = 'star';

  const hexChance = level >= 4 ? Math.min(0.08 + level * 0.01, 0.3) : 0;
  const kind: BalloonKind = special === 'none' && random(state) < hexChance ? 'hexagon' : 'standard';
  const tier =
    special !== 'none'
      ? 2
      : weightedPick(state, kind === 'hexagon' ? HEX_TIER_WEIGHTS : standardTierWeights(level));
  const color: BalloonColor = special === 'none' ? COLORS[Math.floor(random(state) * COLORS.length)] : 'gold';
  const radius = balloonRadius(kind, tier);
  return createBalloon({
    id,
    kind,
    tier,
    color,
    special,
    x: randomRange(state, ARENA_LEFT + radius, ARENA_RIGHT - radius),
    y: ARENA_TOP - radius - 1,
    dirX: random(state) < 0.5 ? -1 : 1,
    dirY: 1,
    vy: 40,
    enteringArena: true,
  });
}

/** Drops balloons in from above the ceiling, faster and heavier as the level climbs. */
export function stepPanicSpawner(state: GameState, dt: number, nextId: () => number): void {
  const panic = state.panic;
  panic.spawnTimer -= dt;
  if (state.balloons.length === 0) panic.spawnTimer = Math.min(panic.spawnTimer, 0.6);
  if (panic.spawnTimer > 0) return;
  panic.spawnTimer = panicSpawnInterval(panic.level);
  if (balloonWeight(state.balloons) >= panicMaxWeight(panic.level)) return;
  state.balloons.push(rollPanicBalloon(state, nextId()));
}

/** Adds one pop's worth to the rainbow gauge; returns the new level when it fills up. */
export function addPanicProgress(state: GameState): number | null {
  const panic = state.panic;
  if (panic.level >= PANIC_MAX_LEVEL) return null;
  panic.progress += PANIC_FILL_PER_POP;
  const capacity = panicLevelCapacity(panic.level);
  if (panic.progress < capacity) return null;
  panic.progress -= capacity;
  panic.level += 1;
  state.theme = panicTheme(panic.level);
  return panic.level;
}
