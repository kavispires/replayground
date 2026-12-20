import { ARENA_BOTTOM, ARENA_LEFT, ARENA_TOP, LOGICAL_WIDTH } from '../engine/constants';
import { isInDanger } from '../engine/simulation';
import type { BalloonColor, GameEvent, GameState, Theme } from '../engine/types';
import {
  BALLOON_PALETTE,
  drawBackdrop,
  drawBalloon,
  drawBalloonShadow,
  drawBlock,
  drawClouds,
  drawFrame,
  drawLadder,
  drawPickup,
  drawPlayer,
  drawProjectile,
  freezeBlinkOff,
  PICKUP_COLORS,
} from './sprites';

/** The canvas shows the arena plus its 8px frame; the HUD lives in React below it. */
export const VIEW_WIDTH = LOGICAL_WIDTH;
export const VIEW_HEIGHT = ARENA_BOTTOM + ARENA_TOP;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'dot' | 'shard' | 'ring' | 'spark';
  gravity: number;
}

const MAX_PARTICLES = 500;

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private backdrop: HTMLCanvasElement | null = null;
  private backdropKey = '';
  private shake = 0;
  private flash = 0;
  private flashColor = '#ffffff';
  private time = 0;
  private seed = 1;
  private scale = 1;
  reducedMotion = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available.');
    this.ctx = ctx;
  }

  /** Sizes the backing store for crisp vector drawing at the device pixel ratio. */
  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;
    this.canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    this.scale = this.canvas.width / VIEW_WIDTH;
    this.backdropKey = '';
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private burst(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number,
    kind: Particle['kind'] = 'dot',
  ) {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const angle = this.rand() * Math.PI * 2;
      const v = speed * (0.4 + this.rand() * 0.8);
      const life = 0.35 + this.rand() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - speed * 0.2,
        life,
        maxLife: life,
        size: kind === 'shard' ? 1.5 + this.rand() * 2 : 0.8 + this.rand() * 1.6,
        color,
        kind,
        gravity: kind === 'spark' ? 0 : 260,
      });
    }
  }

  private ring(x: number, y: number, radius: number, color: string) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.3,
      maxLife: 0.3,
      size: radius,
      color,
      kind: 'ring',
      gravity: 0,
    });
  }

  /** Turns engine events into particles, shake and flashes. */
  handleEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case 'pop': {
          const palette = BALLOON_PALETTE[event.color as BalloonColor];
          this.burst(event.x, event.y, palette.base, 8 + (3 - event.tier) * 4, 50 + event.radius * 4);
          this.burst(event.x, event.y, palette.light, 4, 40, 'spark');
          this.ring(event.x, event.y, event.radius, palette.light);
          if (event.tier === 0 && event.kind === 'standard') this.kick(1.5);
          break;
        }
        case 'block_hit':
          this.burst(event.x, event.y, '#c8f7ff', event.broken ? 18 : 6, event.broken ? 80 : 40, 'shard');
          break;
        case 'reveal':
          this.burst(event.x, event.y, '#ffffff', 10, 30, 'spark');
          break;
        case 'pickup':
          this.burst(event.x, event.y - 6, PICKUP_COLORS[event.pickup], 12, 45, 'spark');
          break;
        case 'shield_break':
          this.burst(event.x, event.y - 14, '#7df9ff', 20, 70, 'shard');
          this.kick(2);
          break;
        case 'player_hit':
          this.burst(event.x, event.y - 14, '#ffffff', 16, 60);
          this.kick(4);
          this.flashScreen('#ffffff', 0.5);
          break;
        case 'dynamite_wave':
          this.kick(3);
          this.flashScreen('#ffb347', 0.25);
          break;
        case 'freeze':
          this.flashScreen('#b8ecff', 0.35);
          break;
        case 'star':
          this.flashScreen('#fff3b0', 0.5);
          break;
        case 'level_up':
          this.flashScreen('#ff9ff3', 0.3);
          break;
        case 'stage_clear':
          for (let i = 0; i < 6; i++) {
            const colors = ['#ff4d6d', '#ffd166', '#5ee07a', '#4cc9f0', '#c4b5fd'];
            this.burst(40 + i * 60, 40, colors[i % colors.length], 14, 90, 'shard');
          }
          break;
        default:
          break;
      }
    }
  }

  private kick(amount: number) {
    if (!this.reducedMotion) this.shake = Math.max(this.shake, amount);
  }

  private flashScreen(color: string, amount: number) {
    this.flashColor = color;
    this.flash = Math.max(this.flash, this.reducedMotion ? amount * 0.35 : amount);
  }

  private backdropFor(theme: Theme): HTMLCanvasElement {
    const key = `${theme}:${this.canvas.width}x${this.canvas.height}`;
    if (this.backdrop && this.backdropKey === key) return this.backdrop;
    const cache = document.createElement('canvas');
    cache.width = this.canvas.width;
    cache.height = this.canvas.height;
    const ctx = cache.getContext('2d');
    if (ctx) {
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      drawBackdrop(ctx, theme);
    }
    this.backdrop = cache;
    this.backdropKey = key;
    return cache;
  }

  /** Draws one frame. `alpha` interpolates between the last two fixed ticks; `dt` is real seconds. */
  render(state: GameState, alpha: number, dt: number): void {
    const ctx = this.ctx;
    this.time += dt;
    const time = this.time;
    const lerp = (a: number, b: number) => a + (b - a) * alpha;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.backdropFor(state.theme), 0, 0);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    if (this.shake > 0.05) {
      ctx.translate((this.rand() - 0.5) * this.shake * 2, (this.rand() - 0.5) * this.shake * 2);
      this.shake *= Math.exp(-dt * 14);
    } else {
      this.shake = 0;
    }

    drawClouds(ctx, state.theme, time);
    for (const ladder of state.ladders) drawLadder(ctx, ladder);
    for (const block of state.blocks) drawBlock(ctx, block, state.theme, time);

    for (const balloon of state.balloons) {
      drawBalloonShadow(ctx, lerp(balloon.prevX, balloon.x), lerp(balloon.prevY, balloon.y), balloon.radius);
    }
    for (const projectile of state.projectiles) drawProjectile(ctx, projectile, time);
    for (const pickup of state.pickups) drawPickup(ctx, pickup, time);

    const { player } = state;
    drawPlayer(ctx, player, lerp(player.prevX, player.x), lerp(player.prevY, player.y), time);

    const frozen = state.freezeTimer > 0;
    const blinkOff = freezeBlinkOff(state.freezeTimer, time);
    for (const balloon of state.balloons) {
      drawBalloon(
        ctx,
        balloon,
        lerp(balloon.prevX, balloon.x),
        lerp(balloon.prevY, balloon.y),
        time,
        frozen && !blinkOff,
      );
    }

    this.drawParticles(dt);
    this.drawFloatingTexts(state);
    drawFrame(ctx, state.theme, state.iceFloor);
    this.drawOverlays(state, time, dt);
  }

  private drawParticles(dt: number) {
    const ctx = this.ctx;
    ctx.save();
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const t = p.life / p.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.4);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2 * t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + (1 - t) * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'shard') {
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 12);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.globalCompositeOperation = p.kind === 'spark' ? 'lighter' : 'source-over';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'spark' ? t : 1), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      alive.push(p);
    }
    this.particles = alive;
    ctx.restore();
  }

  private drawFloatingTexts(state: GameState) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '700 7px "Avenir Next", Avenir, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const text of state.floatingTexts) {
      ctx.globalAlpha = Math.min(1, text.ttl * 2.5);
      ctx.strokeStyle = 'rgba(18, 12, 36, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeText(text.text, text.x, text.y);
      ctx.fillStyle = text.color;
      ctx.fillText(text.text, text.x, text.y);
    }
    ctx.restore();
  }

  private drawOverlays(state: GameState, time: number, dt: number) {
    const ctx = this.ctx;
    if (state.freezeTimer > 0) {
      ctx.fillStyle = 'rgba(150, 210, 255, 0.10)';
      ctx.fillRect(ARENA_LEFT, ARENA_TOP, 368, 192);
    }
    if (state.slowTimer > 0) {
      ctx.fillStyle = 'rgba(196, 181, 253, 0.08)';
      ctx.fillRect(ARENA_LEFT, ARENA_TOP, 368, 192);
    }
    if (isInDanger(state)) {
      const pulse = this.reducedMotion ? 0.5 : 0.5 + Math.sin(time * 8) * 0.5;
      const vignette = ctx.createRadialGradient(192, 104, 120, 192, 104, 230);
      vignette.addColorStop(0, 'rgba(255, 40, 80, 0)');
      vignette.addColorStop(1, `rgba(255, 40, 80, ${0.18 + pulse * 0.22})`);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      ctx.strokeStyle = `rgba(255, 77, 109, ${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(7, 7, 370, 194);
    }
    if (this.flash > 0.01) {
      ctx.globalAlpha = this.flash;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      ctx.globalAlpha = 1;
      this.flash *= Math.exp(-dt * 8);
    } else {
      this.flash = 0;
    }
    if (state.phase === 'paused' || state.phase === 'game_over' || state.phase === 'victory') {
      ctx.fillStyle = 'rgba(10, 6, 24, 0.45)';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
  }
}
