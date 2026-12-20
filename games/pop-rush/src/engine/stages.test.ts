import { describe, expect, it } from 'vitest';
import { circleRectContact } from './collision';
import { ARENA_BOTTOM, ARENA_LEFT, ARENA_RIGHT, ARENA_TOP, GRID_COLS, GRID_ROWS, TILE } from './constants';
import { balloonRadius } from './physics';
import { STAGES } from './stages';

const px = (col: number) => ARENA_LEFT + col * TILE;
const py = (row: number) => ARENA_TOP + row * TILE;

describe.each(STAGES.map((stage) => [stage.code, stage] as const))('stage %s', (_code, stage) => {
  const blocks = stage.blocks.map((b) => ({ x: px(b.col), y: py(b.row), w: b.w * TILE, h: b.h * TILE }));

  it('keeps every block and ladder on the grid', () => {
    for (const b of stage.blocks) {
      expect(b.col).toBeGreaterThanOrEqual(0);
      expect(b.row).toBeGreaterThanOrEqual(0);
      expect(b.col + b.w).toBeLessThanOrEqual(GRID_COLS);
      expect(b.row + b.h).toBeLessThanOrEqual(GRID_ROWS);
      if (b.hiddenPickup) expect(b.type).toBe('breakable');
    }
    for (const l of stage.ladders ?? []) {
      expect(l.col + 2).toBeLessThanOrEqual(GRID_COLS);
      expect(l.row + l.h).toBeLessThanOrEqual(GRID_ROWS);
    }
  });

  it('spawns balloons inside the arena and clear of blocks', () => {
    for (const b of stage.balloons) {
      const r = balloonRadius(b.kind, b.tier);
      const x = px(b.col);
      const y = py(b.row);
      expect(x - r).toBeGreaterThanOrEqual(ARENA_LEFT);
      expect(x + r).toBeLessThanOrEqual(ARENA_RIGHT);
      expect(y - r).toBeGreaterThanOrEqual(ARENA_TOP);
      expect(y + r).toBeLessThanOrEqual(ARENA_BOTTOM);
      for (const block of blocks) expect(circleRectContact(x, y, r, block)).toBeNull();
    }
  });

  it('starts the player on the floor or a platform, outside any block', () => {
    const x = px(stage.playerSpawn.col);
    const y = py(stage.playerSpawn.row);
    const onFloor = y === ARENA_BOTTOM;
    const onBlock = blocks.some((b) => b.y === y && x > b.x && x < b.x + b.w);
    expect(onFloor || onBlock).toBe(true);
    for (const b of blocks)
      expect(x > b.x - 7 && x < b.x + b.w + 7 && y > b.y && y - 28 < b.y + b.h).toBe(false);
  });

  it('roots every ladder on a surface with a platform at the top', () => {
    for (const l of stage.ladders ?? []) {
      const top = py(l.row);
      const bottom = py(l.row + l.h);
      const left = px(l.col);
      const right = left + 2 * TILE;
      const touchesTop = blocks.some((b) => b.y === top && (b.x + b.w === left || b.x === right));
      expect(touchesTop).toBe(true);
      const rooted =
        bottom === ARENA_BOTTOM || blocks.some((b) => b.y === bottom && b.x < right && b.x + b.w > left);
      expect(rooted).toBe(true);
    }
  });
});

it('has ten stages that together cover every mechanic', () => {
  expect(STAGES).toHaveLength(10);
  const types = new Set(STAGES.flatMap((s) => s.blocks.map((b) => b.type)));
  expect([...types].sort()).toEqual(['breakable', 'ice', 'invisible', 'solid']);
  expect(STAGES.some((s) => s.ladders?.length)).toBe(true);
  expect(STAGES.some((s) => s.iceFloor)).toBe(true);
  expect(STAGES.some((s) => s.balloons.some((b) => b.kind === 'hexagon'))).toBe(true);
  expect(STAGES.some((s) => s.blocks.some((b) => b.hiddenPickup === 'dynamite'))).toBe(true);
});
