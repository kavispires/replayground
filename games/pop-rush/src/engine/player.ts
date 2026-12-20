import type { Rect } from './collision';
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  CLIMB_SPEED,
  HURTBOX_HEIGHT,
  HURTBOX_WIDTH,
  ICE_DRIFT_TIME,
  LADDER_GRAB_RANGE,
  LADDER_WIDTH,
  PLAYER_BODY_HALF_WIDTH,
  PLAYER_GRAVITY,
  PLAYER_HEIGHT,
  PLAYER_MAX_FALL,
  PLAYER_SPEED,
} from './constants';
import type { GameState, InputState, Ladder, Player, WeaponType } from './types';

const EPS = 0.5;
const HALF = PLAYER_BODY_HALF_WIDTH;

export function createPlayer(x: number, y: number, weapon: WeaponType): Player {
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    facing: 1,
    state: 'idle',
    shootLockTimer: 0,
    fireCooldown: 0,
    weapon,
    hasShield: false,
    invulnTimer: 0,
    onIce: false,
    ladder: -1,
  };
}

export const ladderCenter = (ladder: Ladder): number => ladder.x + LADDER_WIDTH / 2;

export function hurtbox(player: Player): Rect {
  return {
    x: player.x - HURTBOX_WIDTH / 2,
    y: player.y - HURTBOX_HEIGHT,
    w: HURTBOX_WIDTH,
    h: HURTBOX_HEIGHT,
  };
}

export function bodyRect(player: Player): Rect {
  return { x: player.x - HALF, y: player.y - PLAYER_HEIGHT, w: HALF * 2, h: PLAYER_HEIGHT };
}

interface Surface {
  top: number;
  left: number;
  right: number;
  ice: boolean;
}

/** Everything the player (or a pickup) can stand on: the floor, block tops, and ladder tops (one-way). */
export function surfaces(state: Pick<GameState, 'blocks' | 'ladders' | 'iceFloor'>): Surface[] {
  const list: Surface[] = [{ top: ARENA_BOTTOM, left: ARENA_LEFT, right: ARENA_RIGHT, ice: state.iceFloor }];
  for (const block of state.blocks) {
    list.push({ top: block.y, left: block.x, right: block.x + block.w, ice: block.type === 'ice' });
  }
  for (const ladder of state.ladders) {
    list.push({ top: ladder.top, left: ladder.x, right: ladder.x + LADDER_WIDTH, ice: false });
  }
  return list;
}

/** The surface directly under feet at (x, y), if any. */
export function supportAt(
  state: Pick<GameState, 'blocks' | 'ladders' | 'iceFloor'>,
  x: number,
  y: number,
  halfWidth = HALF,
): Surface | null {
  for (const surface of surfaces(state)) {
    if (Math.abs(surface.top - y) < EPS && x + halfWidth > surface.left && x - halfWidth < surface.right) {
      return surface;
    }
  }
  return null;
}

/** Highest surface crossed while falling from `fromY` to `toY`. */
export function landingSurface(
  state: Pick<GameState, 'blocks' | 'ladders' | 'iceFloor'>,
  x: number,
  fromY: number,
  toY: number,
  halfWidth = HALF,
): number | null {
  let best: number | null = null;
  for (const surface of surfaces(state)) {
    if (x + halfWidth <= surface.left || x - halfWidth >= surface.right) continue;
    if (fromY <= surface.top + 0.01 && toY >= surface.top && (best === null || surface.top < best)) {
      best = surface.top;
    }
  }
  return best;
}

const approach = (value: number, target: number, step: number): number =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step);

function grabLadder(state: GameState, input: InputState): number {
  const { player } = state;
  for (let i = 0; i < state.ladders.length; i++) {
    const ladder = state.ladders[i];
    if (Math.abs(player.x - ladderCenter(ladder)) > LADDER_GRAB_RANGE) continue;
    const below = player.y > ladder.top + EPS && player.y <= ladder.bottom + EPS;
    if (input.up && !input.down && below) return i;
    if (input.down && !input.up && Math.abs(player.y - ladder.top) < EPS) return i;
  }
  return -1;
}

function climb(state: GameState, input: InputState, dt: number): void {
  const { player } = state;
  const ladder = state.ladders[player.ladder];
  player.x = ladderCenter(ladder);
  player.vx = 0;
  player.vy = 0;
  player.state = 'climb';
  if (input.up && !input.down) {
    player.y -= CLIMB_SPEED * dt;
    if (player.y <= ladder.top) {
      player.y = ladder.top;
      player.ladder = -1;
      player.state = 'idle';
    }
  } else if (input.down && !input.up) {
    player.y += CLIMB_SPEED * dt;
    if (player.y >= ladder.bottom) {
      player.y = ladder.bottom;
      player.ladder = -1;
      player.state = 'idle';
    }
  } else if ((input.left || input.right) && supportAt(state, player.x, player.y)) {
    player.ladder = -1;
  }
}

/** Moves the player one tick: walking (with ice drift), ladders, falling off ledges, blocked by block sides. */
export function stepPlayer(state: GameState, input: InputState, dt: number): void {
  const { player } = state;
  player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  player.shootLockTimer = Math.max(0, player.shootLockTimer - dt);

  if (player.ladder < 0) {
    const grabbed = grabLadder(state, input);
    if (grabbed >= 0) {
      player.ladder = grabbed;
      if (input.down) player.y += 1;
    }
  }
  if (player.ladder >= 0) {
    climb(state, input, dt);
    if (player.ladder >= 0) return;
  }

  const support = supportAt(state, player.x, player.y);
  player.onIce = support?.ice ?? false;

  const dir = player.shootLockTimer > 0 ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir !== 0) player.facing = dir > 0 ? 1 : -1;
  const target = dir * PLAYER_SPEED;
  player.vx = player.onIce ? approach(player.vx, target, (PLAYER_SPEED / ICE_DRIFT_TIME) * dt) : target;

  let x = player.x + player.vx * dt;
  x = Math.min(ARENA_RIGHT - HALF, Math.max(ARENA_LEFT + HALF, x));
  for (const block of state.blocks) {
    const overlapsVertically = block.y < player.y - EPS && block.y + block.h > player.y - PLAYER_HEIGHT;
    if (!overlapsVertically || x + HALF <= block.x || x - HALF >= block.x + block.w) continue;
    x = player.x <= block.x + block.w / 2 ? block.x - HALF : block.x + block.w + HALF;
    player.vx = 0;
  }
  player.x = x;

  if (supportAt(state, player.x, player.y)) {
    player.vy = 0;
  } else {
    player.vy = Math.min(PLAYER_MAX_FALL, player.vy + PLAYER_GRAVITY * dt);
    const nextY = player.y + player.vy * dt;
    const landing = landingSurface(state, player.x, player.y, nextY);
    if (landing !== null) {
      player.y = landing;
      player.vy = 0;
    } else {
      player.y = nextY;
    }
  }

  if (player.vy > 0) player.state = 'fall';
  else if (player.shootLockTimer > 0) player.state = 'shoot';
  else player.state = Math.abs(player.vx) > 1 ? 'run' : 'idle';
}
