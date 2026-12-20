import { circleRectContact } from './collision';
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BASE_VX,
  BLUE_SPEED_FACTOR,
  CEILING_DAMPING,
  CEILING_MIN_VY,
  GRAVITY,
  HEX_TIERS,
  SMALLEST_HEX_TIER,
  SMALLEST_TIER,
  SPLIT_HOP_FACTOR,
  SPLIT_HOP_MAX,
  TIERS,
} from './constants';
import type {
  Balloon,
  BalloonColor,
  BalloonKind,
  BalloonSpecial,
  BalloonTier,
  Block,
  GameEvent,
} from './types';

export interface BalloonInit {
  id: number;
  kind: BalloonKind;
  tier: BalloonTier;
  color: BalloonColor;
  x: number;
  y: number;
  dirX: -1 | 1;
  dirY?: -1 | 1;
  special?: BalloonSpecial;
  vy?: number;
  enteringArena?: boolean;
}

export const balloonRadius = (kind: BalloonKind, tier: BalloonTier): number =>
  kind === 'hexagon' ? HEX_TIERS[tier].radius : TIERS[tier].radius;

export const isSmallest = (balloon: Pick<Balloon, 'kind' | 'tier'>): boolean =>
  balloon.tier >= (balloon.kind === 'hexagon' ? SMALLEST_HEX_TIER : SMALLEST_TIER);

export function horizontalSpeed(kind: BalloonKind, tier: BalloonTier, color: BalloonColor): number {
  if (kind === 'hexagon') return HEX_TIERS[tier].speed;
  return color === 'blue' ? BASE_VX * BLUE_SPEED_FACTOR : BASE_VX;
}

export function createBalloon(init: BalloonInit): Balloon {
  const radius = balloonRadius(init.kind, init.tier);
  const speed = horizontalSpeed(init.kind, init.tier, init.color);
  const vy = init.kind === 'hexagon' ? speed * (init.dirY ?? -1) : (init.vy ?? 0);
  return {
    id: init.id,
    kind: init.kind,
    special: init.special ?? 'none',
    tier: init.tier,
    color: init.color,
    x: init.x,
    y: init.y,
    prevX: init.x,
    prevY: init.y,
    vx: speed * init.dirX,
    vy,
    radius,
    rotation: 0,
    enteringArena: init.enteringArena ?? false,
  };
}

/** Keeps a circle inside the arena (the ceiling is skipped while a Panic balloon is still dropping in). */
export function clampToArena(balloon: Balloon): void {
  const r = balloon.radius;
  balloon.x = Math.min(ARENA_RIGHT - r, Math.max(ARENA_LEFT + r, balloon.x));
  if (!balloon.enteringArena) balloon.y = Math.max(ARENA_TOP + r, balloon.y);
  balloon.y = Math.min(ARENA_BOTTOM - r, balloon.y);
}

/** Pushes a circle out of every block it overlaps, without changing its velocity. */
export function pushOutOfBlocks(balloon: Balloon, blocks: readonly Block[]): void {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const block of blocks) {
      const contact = circleRectContact(balloon.x, balloon.y, balloon.radius, block);
      if (!contact) continue;
      balloon.x += contact.nx * contact.depth;
      balloon.y += contact.ny * contact.depth;
      moved = true;
    }
    if (!moved) break;
  }
  clampToArena(balloon);
}

/** Advances one balloon by `dt` seconds, bouncing off the arena and blocks. */
export function stepBalloon(balloon: Balloon, blocks: Block[], dt: number, events: GameEvent[]): void {
  const r = balloon.radius;
  const hex = balloon.kind === 'hexagon';
  balloon.x += balloon.vx * dt;
  if (hex) {
    balloon.y += balloon.vy * dt;
  } else {
    // Exact for constant gravity, so every arc peaks at the tier's bounce height.
    balloon.y += balloon.vy * dt + 0.5 * GRAVITY * dt * dt;
    balloon.vy += GRAVITY * dt;
  }
  if (hex) balloon.rotation += dt * (balloon.vx > 0 ? 2 : -2);

  if (balloon.x - r < ARENA_LEFT) {
    balloon.x = ARENA_LEFT + r;
    balloon.vx = Math.abs(balloon.vx);
  } else if (balloon.x + r > ARENA_RIGHT) {
    balloon.x = ARENA_RIGHT - r;
    balloon.vx = -Math.abs(balloon.vx);
  }

  if (balloon.enteringArena && balloon.y - r >= ARENA_TOP) balloon.enteringArena = false;
  if (!balloon.enteringArena && balloon.y - r < ARENA_TOP) {
    balloon.y = ARENA_TOP + r;
    balloon.vy = hex
      ? Math.abs(balloon.vy)
      : Math.max(Math.abs(balloon.vy) * CEILING_DAMPING, CEILING_MIN_VY);
  }

  if (balloon.y + r > ARENA_BOTTOM) {
    balloon.y = ARENA_BOTTOM - r;
    balloon.vy = hex ? -Math.abs(balloon.vy) : -TIERS[balloon.tier].bounceVy;
  }

  for (const block of blocks) {
    const contact = circleRectContact(balloon.x, balloon.y, r, block);
    if (!contact) continue;
    balloon.x += contact.nx * contact.depth;
    balloon.y += contact.ny * contact.depth;
    if (block.type === 'invisible' && !block.revealed) {
      block.revealed = true;
      events.push({ type: 'reveal', x: block.x + block.w / 2, y: block.y + block.h / 2 });
    }
    if (Math.abs(contact.nx) > Math.abs(contact.ny)) {
      balloon.vx = Math.sign(contact.nx) * Math.abs(balloon.vx);
    } else if (contact.ny < 0) {
      balloon.vy = hex ? -Math.abs(balloon.vy) : -TIERS[balloon.tier].bounceVy;
    } else {
      balloon.vy = hex
        ? Math.abs(balloon.vy)
        : Math.max(Math.abs(balloon.vy) * CEILING_DAMPING, CEILING_MIN_VY);
    }
  }
}

/** Two children one tier smaller, moving apart, or none when the balloon is already the smallest. */
export function splitBalloon(balloon: Balloon, blocks: readonly Block[], nextId: () => number): Balloon[] {
  if (isSmallest(balloon)) return [];
  const tier = (balloon.tier + 1) as BalloonTier;
  const childRadius = balloonRadius(balloon.kind, tier);
  const offset = childRadius * 0.5;
  const hopVy =
    balloon.kind === 'hexagon'
      ? undefined
      : -Math.min(TIERS[tier].bounceVy * SPLIT_HOP_FACTOR, SPLIT_HOP_MAX);
  return ([-1, 1] as const).map((dir) => {
    const child = createBalloon({
      id: nextId(),
      kind: balloon.kind,
      tier,
      color: balloon.special === 'none' ? balloon.color : 'red',
      x: balloon.x + dir * offset,
      y: balloon.y,
      dirX: dir,
      dirY: -1,
      vy: hopVy,
    });
    child.enteringArena = balloon.enteringArena;
    pushOutOfBlocks(child, blocks);
    return child;
  });
}

/** Danger weight of what's on screen: Σ(4 − tier) for balloons, Σ(3 − tier) for hexagons. */
export function balloonWeight(balloons: readonly Balloon[]): number {
  return balloons.reduce((sum, b) => sum + (b.kind === 'hexagon' ? 3 - b.tier : 4 - b.tier), 0);
}
