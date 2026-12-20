import { ROPE_HALF_WIDTH } from './constants';
import type { Balloon, Block } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Contact {
  /** Unit normal pointing from the rectangle toward the circle center. */
  nx: number;
  ny: number;
  depth: number;
}

/** Circle vs. axis-aligned box using the closest point on the box (the spec's MTV rule). */
export function circleRectContact(cx: number, cy: number, r: number, rect: Rect): Contact | null {
  const px = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const py = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - px;
  const dy = cy - py;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) return null;
  if (distSq > 1e-9) {
    const dist = Math.sqrt(distSq);
    return { nx: dx / dist, ny: dy / dist, depth: r - dist };
  }
  // Center is inside the box: leave through the nearest face.
  const left = cx - rect.x;
  const right = rect.x + rect.w - cx;
  const top = cy - rect.y;
  const bottom = rect.y + rect.h - cy;
  const min = Math.min(left, right, top, bottom);
  if (min === top) return { nx: 0, ny: -1, depth: top + r };
  if (min === bottom) return { nx: 0, ny: 1, depth: bottom + r };
  if (min === left) return { nx: -1, ny: 0, depth: left + r };
  return { nx: 1, ny: 0, depth: right + r };
}

export function circleOverlapsRect(cx: number, cy: number, r: number, rect: Rect): boolean {
  const px = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const py = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  return (cx - px) ** 2 + (cy - py) ** 2 < r * r;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** The whole vertical shaft, from tip to base, is the hitbox. */
export function ropeHitsBalloon(x: number, tipY: number, baseY: number, balloon: Balloon): boolean {
  return circleOverlapsRect(balloon.x, balloon.y, balloon.radius, {
    x: x - ROPE_HALF_WIDTH,
    y: tipY,
    w: ROPE_HALF_WIDTH * 2,
    h: Math.max(0, baseY - tipY),
  });
}

/** Lowest block whose bottom edge the rising tip crossed this tick (between `prevTip` and `tip`). */
export function firstBlockAbove(
  blocks: readonly Block[],
  x: number,
  prevTip: number,
  tip: number,
  baseY: number,
): Block | null {
  let found: Block | null = null;
  for (const block of blocks) {
    if (x < block.x || x > block.x + block.w) continue;
    const bottom = block.y + block.h;
    if (bottom > baseY) continue;
    const crossed = tip <= bottom && prevTip >= block.y;
    if (!crossed) continue;
    if (!found || bottom > found.y + found.h) found = block;
  }
  return found;
}
