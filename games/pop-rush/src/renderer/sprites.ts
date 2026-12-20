import { ARENA_BOTTOM, FREEZE_WARNING, LADDER_WIDTH, PICKUP_BLINK, PICKUP_SIZE } from '../engine/constants';
import type {
  Balloon,
  BalloonColor,
  Block,
  Ladder,
  Pickup,
  PickupType,
  Player,
  Projectile,
  Theme,
} from '../engine/types';

type Ctx = CanvasRenderingContext2D;

export const BALLOON_PALETTE: Record<BalloonColor, { base: string; dark: string; light: string }> = {
  red: { base: '#ff4d6d', dark: '#a4133c', light: '#ffd6de' },
  blue: { base: '#4cc9f0', dark: '#1b5fa8', light: '#e0f7ff' },
  green: { base: '#5ee07a', dark: '#1a7f37', light: '#ddffe2' },
  gold: { base: '#ffd166', dark: '#b7791f', light: '#fff8dc' },
};

export interface ThemePalette {
  sky: [string, string, string];
  far: string;
  mid: string;
  near: string;
  glow: string;
  stone: [string, string];
  frame: string;
  accent: string;
}

export const THEMES: Record<Theme, ThemePalette> = {
  sunset: {
    sky: ['#2b1650', '#d9576b', '#ffc37a'],
    far: '#a2486a',
    mid: '#6b2f5a',
    near: '#3a1a3f',
    glow: '#ffe29a',
    stone: ['#8a5a7a', '#4a2848'],
    frame: '#251238',
    accent: '#ff9e7a',
  },
  night: {
    sky: ['#05071c', '#16205a', '#3b3d8c'],
    far: '#26306e',
    mid: '#1a1f4f',
    near: '#0d1030',
    glow: '#dfe8ff',
    stone: ['#46508f', '#232a5a'],
    frame: '#0a0c26',
    accent: '#8ea2ff',
  },
  temple: {
    sky: ['#2f7f8c', '#8fd0bf', '#f2e4b4'],
    far: '#7aa59a',
    mid: '#5b7f6f',
    near: '#3c5246',
    glow: '#fff7d6',
    stone: ['#b59a72', '#6e5634'],
    frame: '#2b2a22',
    accent: '#ffd38a',
  },
  glacier: {
    sky: ['#3d7fc4', '#a8dcff', '#eefaff'],
    far: '#c6e6fb',
    mid: '#90c6ea',
    near: '#5d9cc9',
    glow: '#ffffff',
    stone: ['#cfeaff', '#7fb3dc'],
    frame: '#1a3e62',
    accent: '#bdf0ff',
  },
  city: {
    sky: ['#120b33', '#5b1f73', '#ff5f9e'],
    far: '#3a1a63',
    mid: '#261247',
    near: '#140a2a',
    glow: '#ffb3d9',
    stone: ['#5d4b9a', '#2c2260'],
    frame: '#0d0820',
    accent: '#ff5f9e',
  },
};

/** Deterministic pseudo-random for decorative layouts (not game logic). */
function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function silhouette(
  ctx: Ctx,
  color: string,
  baseY: number,
  seed: number,
  draw: (x: number, i: number) => void,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 208);
  for (let i = 0, x = -10; x < 400; i++) {
    draw(x, seed + i);
    x += 24 + hash(seed + i) * 40;
  }
  ctx.lineTo(400, baseY);
  ctx.lineTo(400, 208);
  ctx.closePath();
  ctx.fill();
}

/** Static backdrop for a theme, drawn once into a cache canvas. */
export function drawBackdrop(ctx: Ctx, theme: Theme): void {
  const p = THEMES[theme];
  const sky = ctx.createLinearGradient(0, 0, 0, 208);
  sky.addColorStop(0, p.sky[0]);
  sky.addColorStop(0.6, p.sky[1]);
  sky.addColorStop(1, p.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 384, 208);

  const orbX = theme === 'night' ? 300 : theme === 'city' ? 192 : 90;
  const orbY = theme === 'city' ? 150 : 60;
  const orb = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, 90);
  orb.addColorStop(0, `${p.glow}ee`);
  orb.addColorStop(0.18, `${p.glow}aa`);
  orb.addColorStop(0.22, `${p.glow}44`);
  orb.addColorStop(1, `${p.glow}00`);
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, 384, 208);

  if (theme === 'night' || theme === 'city') {
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + hash(i) * 0.6})`;
      const s = hash(i + 9) < 0.15 ? 1.4 : 0.8;
      ctx.fillRect(hash(i + 1) * 384, hash(i + 2) * 120, s, s);
    }
  }

  if (theme === 'city') {
    ctx.strokeStyle = '#ff5f9e55';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 150 + i * i * 1.2);
      ctx.lineTo(384, 150 + i * i * 1.2);
      ctx.stroke();
    }
  }

  // Far layer.
  silhouette(ctx, p.far, 140, 1, (x, i) => {
    if (theme === 'city') {
      const h = 50 + hash(i) * 70;
      ctx.lineTo(x, 208 - h);
      ctx.lineTo(x + 22, 208 - h);
    } else if (theme === 'glacier') {
      ctx.lineTo(x + 14, 208 - 70 - hash(i) * 60);
      ctx.lineTo(x + 30, 150);
    } else {
      ctx.quadraticCurveTo(x + 18, 120 - hash(i) * 40, x + 36, 140);
    }
  });

  // Mid layer: themed landmarks.
  silhouette(ctx, p.mid, 168, 20, (x, i) => {
    const r = hash(i);
    if (theme === 'temple') {
      const w = 12 + r * 6;
      const h = 60 + r * 55;
      ctx.lineTo(x, 168);
      ctx.lineTo(x + 2, 208 - h + 10);
      ctx.quadraticCurveTo(x + w / 2, 208 - h - 6, x + w - 2, 208 - h + 10);
      ctx.lineTo(x + w, 168);
    } else if (theme === 'sunset') {
      ctx.lineTo(x, 170);
      ctx.lineTo(x + 6, 150 - r * 20);
      ctx.lineTo(x + 10, 120 - r * 30);
      ctx.lineTo(x + 14, 150 - r * 20);
      ctx.lineTo(x + 20, 170);
    } else if (theme === 'city') {
      const h = 40 + r * 60;
      ctx.lineTo(x, 208 - h);
      ctx.lineTo(x + 18, 208 - h);
      ctx.lineTo(x + 18, 175);
    } else {
      ctx.lineTo(x + 12, 160 - r * 40);
      ctx.lineTo(x + 26, 172);
    }
  });

  if (theme === 'city') {
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = hash(i + 40) < 0.5 ? '#ffd16688' : '#7df9ff66';
      ctx.fillRect(hash(i + 41) * 384, 120 + hash(i + 42) * 70, 1.2, 1.6);
    }
  }

  // Near layer.
  silhouette(ctx, p.near, 188, 50, (x, i) => {
    ctx.quadraticCurveTo(x + 15, 176 - hash(i) * 14, x + 30, 188);
  });

  const haze = ctx.createLinearGradient(0, 150, 0, 208);
  haze.addColorStop(0, `${p.sky[2]}00`);
  haze.addColorStop(1, `${p.sky[2]}55`);
  ctx.fillStyle = haze;
  ctx.fillRect(0, 150, 384, 58);
}

export function drawClouds(ctx: Ctx, theme: Theme, time: number): void {
  if (theme === 'city') return;
  ctx.save();
  ctx.globalAlpha = theme === 'night' ? 0.08 : 0.22;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const x = ((hash(i + 70) * 480 + time * (4 + i * 2)) % 480) - 60;
    const y = 24 + hash(i + 71) * 60;
    ctx.beginPath();
    ctx.ellipse(x, y, 34, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 14, y - 3, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Arena border: dark glass bricks with a lit inner edge. */
export function drawFrame(ctx: Ctx, theme: Theme, iceFloor: boolean): void {
  const p = THEMES[theme];
  ctx.fillStyle = p.frame;
  ctx.fillRect(0, 0, 384, 8);
  ctx.fillRect(0, 0, 8, 208);
  ctx.fillRect(376, 0, 8, 208);
  ctx.fillRect(0, 200, 384, 8);
  ctx.fillStyle = `${p.accent}33`;
  for (let x = 0; x < 384; x += 24) {
    ctx.fillRect(x + 1, 1, 22, 2);
    ctx.fillRect(x + 1, 201, 22, 2);
  }
  for (let y = 8; y < 200; y += 24) {
    ctx.fillRect(1, y + 1, 2, 22);
    ctx.fillRect(377, y + 1, 2, 22);
  }
  ctx.strokeStyle = `${p.accent}aa`;
  ctx.lineWidth = 0.75;
  ctx.strokeRect(7.6, 7.6, 368.8, 192.8);
  if (iceFloor) {
    const ice = ctx.createLinearGradient(0, 200, 0, 208);
    ice.addColorStop(0, '#f4fdff');
    ice.addColorStop(1, '#8fd3ff');
    ctx.fillStyle = ice;
    ctx.fillRect(8, 200, 368, 8);
    ctx.fillStyle = '#ffffffaa';
    for (let x = 14; x < 376; x += 37) ctx.fillRect(x, 201.5, 12, 0.8);
  }
}

export function drawBlock(ctx: Ctx, block: Block, theme: Theme, time: number): void {
  const { x, y, w, h } = block;
  if (block.type === 'invisible' && !block.revealed) return;
  ctx.save();
  if (block.type === 'breakable') {
    const glass = ctx.createLinearGradient(x, y, x + w, y + h);
    glass.addColorStop(0, 'rgba(160, 240, 255, 0.55)');
    glass.addColorStop(1, 'rgba(80, 170, 255, 0.35)');
    ctx.fillStyle = glass;
    roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 1.5);
    ctx.fill();
    ctx.strokeStyle = '#d8fbff';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    for (let sx = x + 4; sx < x + w; sx += 14) {
      ctx.beginPath();
      ctx.moveTo(sx, y + h - 1.5);
      ctx.lineTo(Math.min(sx + h, x + w - 1), y + 1.5);
      ctx.stroke();
    }
    if (block.hp < block.maxHp) {
      ctx.strokeStyle = 'rgba(20, 40, 80, 0.8)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y);
      ctx.lineTo(x + w * 0.45, y + h * 0.6);
      ctx.lineTo(x + w * 0.38, y + h);
      ctx.moveTo(x + w * 0.45, y + h * 0.6);
      ctx.lineTo(x + w * 0.62, y + h * 0.4);
      ctx.stroke();
    }
  } else if (block.type === 'ice') {
    const ice = ctx.createLinearGradient(x, y, x, y + h);
    ice.addColorStop(0, '#f6feff');
    ice.addColorStop(1, '#7cc4f0');
    ctx.fillStyle = ice;
    roundRect(ctx, x, y, w, h, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(x + 2, y + 1, w - 4, 1);
  } else {
    const [light, dark] = THEMES[theme].stone;
    const stone = ctx.createLinearGradient(x, y, x, y + h);
    stone.addColorStop(0, light);
    stone.addColorStop(1, dark);
    ctx.fillStyle = stone;
    if (block.type === 'invisible') {
      ctx.globalAlpha = 0.65 + Math.sin(time * 6) * 0.15;
    }
    roundRect(ctx, x, y, w, h, 1.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 1, y + 0.5, w - 2, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let sx = x + 8; sx < x + w; sx += 8) ctx.fillRect(sx, y + 1.5, 0.5, h - 2);
    for (let sy = y + 8; sy < y + h; sy += 8) ctx.fillRect(x + 0.5, sy, w - 1, 0.5);
    if (block.type === 'invisible') {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = `rgba(255,255,255,${0.5 + Math.sin(time * 6) * 0.3})`;
      ctx.setLineDash([2, 2]);
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }
  ctx.restore();
}

export function drawLadder(ctx: Ctx, ladder: Ladder): void {
  const { x, top, bottom } = ladder;
  ctx.save();
  ctx.strokeStyle = '#f2c46d';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 2.5, top);
  ctx.lineTo(x + 2.5, bottom);
  ctx.moveTo(x + LADDER_WIDTH - 2.5, top);
  ctx.lineTo(x + LADDER_WIDTH - 2.5, bottom);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#d99a3e';
  for (let y = top + 4; y < bottom; y += 6) {
    ctx.beginPath();
    ctx.moveTo(x + 2.5, y);
    ctx.lineTo(x + LADDER_WIDTH - 2.5, y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBalloonShadow(ctx: Ctx, x: number, y: number, r: number): void {
  const height = ARENA_BOTTOM - (y + r);
  const spread = Math.max(0.25, 1 - height / 180);
  ctx.fillStyle = `rgba(0,0,0,${0.22 * spread})`;
  ctx.beginPath();
  ctx.ellipse(x, ARENA_BOTTOM - 1, r * 0.9 * spread + 2, 1.6 * spread + 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBalloon(
  ctx: Ctx,
  balloon: Balloon,
  x: number,
  y: number,
  time: number,
  frozen: boolean,
): void {
  const r = balloon.radius;
  const palette = BALLOON_PALETTE[balloon.color];
  ctx.save();
  if (balloon.special !== 'none') {
    const pulse = 0.5 + Math.sin(time * 10) * 0.5;
    const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.8);
    halo.addColorStop(0, `rgba(255, 220, 120, ${0.5 * pulse})`);
    halo.addColorStop(1, 'rgba(255, 220, 120, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (balloon.kind === 'hexagon') {
    drawHexagonBody(ctx, x, y, r, balloon.rotation, palette);
  } else {
    const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    body.addColorStop(0, palette.light);
    body.addColorStop(0.35, palette.base);
    body.addColorStop(1, palette.dark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = Math.max(0.5, r * 0.05);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.38, y - r * 0.45, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(x + r * 0.35, y + r * 0.4, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  if (balloon.special === 'clock') drawClockIcon(ctx, x, y, r * 0.55, '#7a4b00');
  if (balloon.special === 'star') drawStarIcon(ctx, x, y, r * 0.6, '#fffbe6');
  if (frozen) {
    ctx.fillStyle = 'rgba(180, 230, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHexagonBody(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  rotation: number,
  palette: { base: string; dark: string; light: string },
) {
  const points = Array.from({ length: 6 }, (_, i) => {
    const angle = rotation + (i * Math.PI) / 3;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r] as const;
  });
  const body = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  body.addColorStop(0, palette.light);
  body.addColorStop(0.45, palette.base);
  body.addColorStop(1, palette.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  for (const [i, [px, py]] of points.entries()) {
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(0.5, r * 0.06);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  for (const [px, py] of points) {
    ctx.moveTo(x, y);
    ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawClockIcon(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.6, r * 0.18);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - r * 0.7);
  ctx.moveTo(x, y);
  ctx.lineTo(x + r * 0.5, y);
  ctx.stroke();
}

function drawStarIcon(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawProjectile(ctx: Ctx, projectile: Projectile, time: number): void {
  ctx.save();
  if (projectile.kind === 'bullet') {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255, 200, 90, 0.35)';
    ctx.beginPath();
    ctx.ellipse(
      projectile.x,
      projectile.tipY,
      2.6,
      4.5,
      Math.atan2(projectile.vx, -projectile.vy),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.fillStyle = '#fff4d0';
    ctx.beginPath();
    ctx.ellipse(
      projectile.x,
      projectile.tipY,
      1,
      2.6,
      Math.atan2(projectile.vx, -projectile.vy),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
    return;
  }
  const { x, tipY, baseY } = projectile;
  const grapple = projectile.kind === 'grapple';
  const color = grapple ? '#ffd166' : '#7df9ff';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = grapple ? 'rgba(255, 209, 102, 0.3)' : 'rgba(125, 249, 255, 0.3)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x, tipY);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (grapple) {
    ctx.moveTo(x - 0.8, baseY);
    ctx.lineTo(x - 0.8, tipY);
    ctx.moveTo(x + 0.8, baseY);
    ctx.lineTo(x + 0.8, tipY);
  } else {
    const phase = time * 40;
    ctx.moveTo(x, baseY);
    for (let y = baseY; y > tipY + 3; y -= 3) {
      ctx.lineTo(x + Math.sin(y * 0.9 + phase) * 1.2, y);
    }
    ctx.lineTo(x, tipY + 3);
  }
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  if (grapple) {
    ctx.moveTo(x - 3.5, tipY + 4);
    ctx.lineTo(x, tipY);
    ctx.lineTo(x + 3.5, tipY + 4);
    ctx.lineTo(x + 2, tipY + 4);
    ctx.lineTo(x, tipY + 2);
    ctx.lineTo(x - 2, tipY + 4);
  } else {
    ctx.moveTo(x, tipY);
    ctx.lineTo(x - 2.5, tipY + 5);
    ctx.lineTo(x + 2.5, tipY + 5);
  }
  ctx.closePath();
  ctx.fill();
  if (grapple && projectile.anchored && projectile.anchorTimer < 1) {
    ctx.globalAlpha = Math.sin(time * 30) > 0 ? 0.4 : 0;
    ctx.fillRect(x - 2, tipY, 4, baseY - tipY);
  }
  ctx.restore();
}

export function drawPlayer(ctx: Ctx, player: Player, x: number, y: number, time: number): void {
  ctx.save();
  if (player.invulnTimer > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.35;
  const f = player.facing;
  const climbing = player.state === 'climb';
  const shooting = player.state === 'shoot' || player.shootLockTimer > 0;
  const hit = player.state === 'hit';
  const running = player.state === 'run';
  const step = running ? Math.sin(time * 18) : 0;
  const climbStep = climbing ? Math.sin(y * 0.5) : 0;

  ctx.translate(x, y);
  if (hit) {
    ctx.rotate(-0.5 * f);
    ctx.translate(-4 * f, -2);
  }

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, -0.5, 7, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs.
  ctx.fillStyle = '#26315f';
  roundRect(ctx, -5 + step * 1.2, -8, 4, 8, 1.5);
  ctx.fill();
  roundRect(ctx, 1 - step * 1.2, -8, 4, 8, 1.5);
  ctx.fill();
  ctx.fillStyle = '#ff7b54';
  roundRect(ctx, -6 + step * 1.2, -2.2, 5.5, 2.4, 1);
  ctx.fill();
  roundRect(ctx, 0.5 - step * 1.2, -2.2, 5.5, 2.4, 1);
  ctx.fill();

  // Body.
  const suit = ctx.createLinearGradient(-7, -20, 7, -7);
  suit.addColorStop(0, '#5aa9ff');
  suit.addColorStop(1, '#2b5fd9');
  ctx.fillStyle = suit;
  roundRect(ctx, -7, -19, 14, 12, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-7, -10.5, 14, 1.6);

  // Arms.
  ctx.strokeStyle = '#3d7cf0';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (climbing) {
    ctx.moveTo(-5, -16);
    ctx.lineTo(-6, -23 - climbStep * 2);
    ctx.moveTo(5, -16);
    ctx.lineTo(6, -23 + climbStep * 2);
  } else if (shooting) {
    ctx.moveTo(2 * f, -16);
    ctx.lineTo(1 * f, -24);
    ctx.moveTo(-5 * f, -15);
    ctx.lineTo(-7 * f, -11);
  } else {
    ctx.moveTo(-6, -16);
    ctx.lineTo(-7 - step, -10);
    ctx.moveTo(6, -16);
    ctx.lineTo(7 + step, -10);
  }
  ctx.stroke();

  // Head + helmet.
  ctx.fillStyle = '#ffe0c2';
  ctx.beginPath();
  ctx.arc(0, -23, 5.2, 0, Math.PI * 2);
  ctx.fill();
  const helmet = ctx.createLinearGradient(0, -29, 0, -22);
  helmet.addColorStop(0, '#ff6b8b');
  helmet.addColorStop(1, '#d6336c');
  ctx.fillStyle = helmet;
  ctx.beginPath();
  ctx.arc(0, -23.5, 5.8, Math.PI, 0);
  ctx.lineTo(5.8 + 1.5 * f, -23);
  ctx.lineTo(-5.8, -23);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-2 * f, -27, 1.2, 0, Math.PI * 2);
  ctx.fill();
  if (!climbing) {
    ctx.fillStyle = '#1b1b2f';
    ctx.fillRect(1.2 * f - 0.6, -22.5, 1.2, 1.8);
    ctx.fillRect(3.4 * f - 0.6, -22.5, 1.2, 1.8);
  }
  ctx.restore();

  if (player.hasShield) {
    ctx.save();
    const pulse = 0.6 + Math.sin(time * 5) * 0.15;
    const bubble = ctx.createRadialGradient(x, y - 14, 6, x, y - 14, 17);
    bubble.addColorStop(0, 'rgba(125, 249, 255, 0)');
    bubble.addColorStop(0.8, `rgba(125, 249, 255, ${0.18 * pulse})`);
    bubble.addColorStop(1, `rgba(200, 255, 255, ${0.65 * pulse})`);
    ctx.fillStyle = bubble;
    ctx.beginPath();
    ctx.arc(x, y - 14, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawPickup(ctx: Ctx, pickup: Pickup, time: number): void {
  if (pickup.ttl < PICKUP_BLINK && Math.floor(time * 10) % 2 === 0) return;
  const s = PICKUP_SIZE;
  const x = pickup.x - s / 2;
  const y = pickup.y - s;
  const cx = pickup.x;
  const cy = pickup.y - s / 2;
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, s);
  glow.addColorStop(0, 'rgba(255,255,255,0.35)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
  ctx.fillStyle = 'rgba(18, 12, 36, 0.85)';
  roundRect(ctx, x, y, s, s, 3);
  ctx.fill();
  ctx.strokeStyle = PICKUP_COLORS[pickup.type];
  ctx.lineWidth = 1;
  ctx.stroke();
  drawPickupIcon(ctx, pickup.type, cx, cy);
  ctx.restore();
}

export const PICKUP_COLORS: Record<PickupType, string> = {
  double: '#7df9ff',
  grapple: '#ffd166',
  machine_gun: '#ff9f43',
  shield: '#5eead4',
  hourglass: '#c4b5fd',
  clock: '#93c5fd',
  dynamite: '#ff4d6d',
  fruit: '#ff6b8b',
  extra_life: '#ff4d8d',
};

export function drawPickupIcon(ctx: Ctx, type: PickupType, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const color = PICKUP_COLORS[type];
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  switch (type) {
    case 'double':
      for (const dx of [-1.8, 1.8]) {
        ctx.moveTo(dx, 3.5);
        ctx.lineTo(dx, -3);
        ctx.moveTo(dx - 1.5, -1.5);
        ctx.lineTo(dx, -3.5);
        ctx.lineTo(dx + 1.5, -1.5);
      }
      ctx.stroke();
      break;
    case 'grapple':
      ctx.moveTo(0, 3.5);
      ctx.lineTo(0, -3);
      ctx.moveTo(-2.5, -0.5);
      ctx.lineTo(0, -3.5);
      ctx.lineTo(2.5, -0.5);
      ctx.moveTo(-2.5, 3.5);
      ctx.lineTo(2.5, 3.5);
      ctx.stroke();
      break;
    case 'machine_gun':
      for (const [dx, dy] of [
        [-2.5, -1],
        [0, -3],
        [2.5, -1],
        [-1.2, 2],
        [1.2, 2],
      ]) {
        ctx.moveTo(dx + 0.9, dy);
        ctx.arc(dx, dy, 0.9, 0, Math.PI * 2);
      }
      ctx.fill();
      break;
    case 'shield':
      ctx.moveTo(0, -3.8);
      ctx.lineTo(3.2, -2.5);
      ctx.quadraticCurveTo(3, 2, 0, 3.8);
      ctx.quadraticCurveTo(-3, 2, -3.2, -2.5);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'hourglass':
      ctx.moveTo(-2.8, -3.5);
      ctx.lineTo(2.8, -3.5);
      ctx.lineTo(-2.8, 3.5);
      ctx.lineTo(2.8, 3.5);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'clock':
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -2.4);
      ctx.moveTo(0, 0);
      ctx.lineTo(1.8, 0.6);
      ctx.stroke();
      break;
    case 'dynamite':
      ctx.fillRect(-1.6, -2, 3.2, 5.5);
      ctx.moveTo(0, -2);
      ctx.quadraticCurveTo(1.5, -3.5, 2.5, -3.8);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(2.6, -3.9, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'fruit':
      ctx.arc(-1.6, 1.6, 1.9, 0, Math.PI * 2);
      ctx.moveTo(3.5, 1.2);
      ctx.arc(1.8, 1.2, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5ee07a';
      ctx.beginPath();
      ctx.moveTo(-1.4, 0);
      ctx.quadraticCurveTo(0, -3, 2.2, -3.6);
      ctx.moveTo(1.8, -0.5);
      ctx.lineTo(2.2, -3.6);
      ctx.stroke();
      break;
    case 'extra_life':
      ctx.moveTo(0, 3.5);
      ctx.bezierCurveTo(-5, -0.5, -2.5, -4.5, 0, -1.8);
      ctx.bezierCurveTo(2.5, -4.5, 5, -0.5, 0, 3.5);
      ctx.fill();
      break;
  }
  ctx.restore();
}

export function freezeBlinkOff(freezeTimer: number, time: number): boolean {
  return freezeTimer > 0 && freezeTimer < FREEZE_WARNING && Math.floor(time * 8) % 2 === 0;
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
