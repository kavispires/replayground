import { describe, expect, it } from 'vitest';
import { circleRectContact } from './collision';
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_TOP,
  FIXED_DT,
  SPLIT_HOP_FACTOR,
  SPLIT_HOP_MAX,
  TIERS,
} from './constants';
import { balloonWeight, createBalloon, splitBalloon, stepBalloon } from './physics';
import type { Balloon, BalloonTier, Block, GameEvent } from './types';

let ids = 0;
const nextId = () => ++ids;

function balloon(overrides: Partial<Parameters<typeof createBalloon>[0]> = {}): Balloon {
  return createBalloon({
    id: nextId(),
    kind: 'standard',
    tier: 0,
    color: 'red',
    x: 100,
    y: 100,
    dirX: 1,
    ...overrides,
  });
}

function block(x: number, y: number, w: number, h: number, type: Block['type'] = 'solid'): Block {
  return { id: nextId(), type, x, y, w, h, hp: 1, maxHp: 1, revealed: type !== 'invisible' };
}

/** Highest point (smallest y) reached after the first floor bounce. */
function apexAfterBounce(b: Balloon, blocks: Block[] = [], seconds = 6): number {
  const events: GameEvent[] = [];
  let bounced = false;
  let apex = Number.POSITIVE_INFINITY;
  for (let t = 0; t < seconds; t += FIXED_DT) {
    const before = b.vy;
    stepBalloon(b, blocks, FIXED_DT, events);
    if (before > 0 && b.vy < 0) bounced = true;
    if (bounced) apex = Math.min(apex, b.y);
  }
  return apex;
}

describe('standard balloon bounce', () => {
  it.each([0, 1, 2, 3] as BalloonTier[])('tier %i always peaks at its exact bounce height', (tier) => {
    const { radius, bounceHeight } = TIERS[tier];
    const floorCenter = ARENA_BOTTOM - radius;
    const expectedApex = floorCenter - bounceHeight;
    for (const startY of [60, 120, floorCenter - 1]) {
      const b = balloon({ tier, x: 190, y: Math.max(startY, ARENA_TOP + radius) });
      expect(apexAfterBounce(b)).toBeCloseTo(Math.max(expectedApex, ARENA_TOP + radius), 0);
    }
  });

  it('bounces off a platform top with the same fixed speed', () => {
    const platform = block(140, 150, 100, 8);
    const b = balloon({ tier: 2, x: 190, y: 120 });
    const events: GameEvent[] = [];
    for (let i = 0; i < 120 && b.vy >= 0; i++) stepBalloon(b, [platform], FIXED_DT, events);
    expect(b.vy).toBeCloseTo(-TIERS[2].bounceVy, 5);
    expect(b.y + b.radius).toBeLessThanOrEqual(platform.y + 0.001);
  });

  it('reflects horizontally off a block side and pushes out', () => {
    const wall = block(110, 60, 16, 140);
    const b = balloon({ tier: 2, x: 99, y: 150, dirX: 1 });
    const events: GameEvent[] = [];
    stepBalloon(b, [wall], FIXED_DT, events);
    expect(b.vx).toBeLessThan(0);
    expect(circleRectContact(b.x, b.y, b.radius, wall)).toBeNull();
  });

  it('reveals invisible blocks on contact', () => {
    const hidden = block(110, 60, 16, 140, 'invisible');
    const events: GameEvent[] = [];
    stepBalloon(balloon({ tier: 2, x: 99, y: 150 }), [hidden], FIXED_DT, events);
    expect(hidden.revealed).toBe(true);
    expect(events).toContainEqual(expect.objectContaining({ type: 'reveal' }));
  });

  it('skips the ceiling while entering the arena, then bounces off it', () => {
    const b = balloon({ tier: 2, x: 190, y: ARENA_TOP - 12, vy: 40, enteringArena: true });
    stepBalloon(b, [], FIXED_DT, []);
    expect(b.y).toBeLessThan(ARENA_TOP);
    for (let i = 0; i < 60 && b.enteringArena; i++) stepBalloon(b, [], FIXED_DT, []);
    expect(b.enteringArena).toBe(false);
    b.vy = -200;
    for (let i = 0; i < 30; i++) stepBalloon(b, [], FIXED_DT, []);
    expect(b.y - b.radius).toBeGreaterThanOrEqual(ARENA_TOP - 0.001);
  });
});

describe('hexagons', () => {
  it('ignore gravity and reflect with the same speed', () => {
    const hex = createBalloon({
      id: nextId(),
      kind: 'hexagon',
      tier: 0,
      color: 'green',
      x: 190,
      y: 150,
      dirX: 1,
      dirY: 1,
    });
    const speed = Math.hypot(hex.vx, hex.vy);
    for (let i = 0; i < 600; i++) {
      stepBalloon(hex, [], FIXED_DT, []);
      expect(Math.hypot(hex.vx, hex.vy)).toBeCloseTo(speed, 5);
    }
  });

  it('split into two smaller hexagons moving apart', () => {
    const hex = createBalloon({
      id: nextId(),
      kind: 'hexagon',
      tier: 0,
      color: 'green',
      x: 190,
      y: 100,
      dirX: 1,
      dirY: 1,
    });
    const [a, b] = splitBalloon(hex, [], nextId);
    expect([a.tier, b.tier]).toEqual([1, 1]);
    expect(Math.sign(a.vx)).toBe(-Math.sign(b.vx));
    expect(splitBalloon({ ...hex, tier: 2 }, [], nextId)).toEqual([]);
  });
});

describe('splitting', () => {
  it('spawns two next-tier children moving apart with a capped hop', () => {
    const children = splitBalloon(balloon({ tier: 0, x: 190, y: 100 }), [], nextId);
    expect(children).toHaveLength(2);
    const hop = -Math.min(TIERS[1].bounceVy * SPLIT_HOP_FACTOR, SPLIT_HOP_MAX);
    for (const child of children) {
      expect(child.tier).toBe(1);
      expect(child.vy).toBeCloseTo(hop, 5);
    }
    expect(children[0].vx).toBeLessThan(0);
    expect(children[1].vx).toBeGreaterThan(0);
  });

  it('destroys the smallest tier without children', () => {
    expect(splitBalloon(balloon({ tier: 3 }), [], nextId)).toEqual([]);
  });

  it('clamps children inside the arena near walls', () => {
    const children = splitBalloon(balloon({ tier: 0, x: ARENA_LEFT + 24, y: ARENA_TOP + 24 }), [], nextId);
    for (const child of children) {
      expect(child.x - child.radius).toBeGreaterThanOrEqual(ARENA_LEFT);
      expect(child.y - child.radius).toBeGreaterThanOrEqual(ARENA_TOP);
    }
  });

  it('never spawns a child inside a block', () => {
    const platform = block(170, 100, 40, 8);
    const children = splitBalloon(balloon({ tier: 1, x: 190, y: 92 }), [platform], nextId);
    for (const child of children)
      expect(circleRectContact(child.x, child.y, child.radius, platform)).toBeNull();
  });

  it('turns a popped special into normal red children', () => {
    const children = splitBalloon(balloon({ tier: 1, color: 'gold', special: 'clock' }), [], nextId);
    expect(children.map((c) => [c.color, c.special])).toEqual([
      ['red', 'none'],
      ['red', 'none'],
    ]);
  });
});

describe('balloonWeight', () => {
  it('counts 4 − tier for balloons and 3 − tier for hexagons', () => {
    const hex = createBalloon({
      id: nextId(),
      kind: 'hexagon',
      tier: 0,
      color: 'green',
      x: 50,
      y: 50,
      dirX: 1,
    });
    expect(balloonWeight([balloon({ tier: 0 }), balloon({ tier: 3 }), hex])).toBe(4 + 1 + 3);
  });
});
