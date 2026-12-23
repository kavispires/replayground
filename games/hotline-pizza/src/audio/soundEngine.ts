import type { GameEvent } from '../engine/types';

type Wave = OscillatorType;

/** Each sound may only play this often, and at most this many copies at once. */
const LIMITS: Record<string, { cooldown: number; voices: number }> = {
  ring: { cooldown: 0.12, voices: 2 },
  pickup: { cooldown: 0.06, voices: 2 },
  deliver: { cooldown: 0.06, voices: 2 },
  tip: { cooldown: 0.06, voices: 3 },
  error: { cooldown: 0.15, voices: 1 },
  beat: { cooldown: 0.1, voices: 1 },
  ui: { cooldown: 0.05, voices: 2 },
};

/** Tiny Web Audio synthesizer. No asset files. */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastPlayed = new Map<string, number>();
  private active = new Map<string, number>();
  muted = false;

  /** Browsers only allow audio after a user gesture; call this from one. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.3;
    this.master.connect(this.ctx.destination);
  }

  private allow(key: string, duration: number): boolean {
    if (!this.ctx) return false;
    const limit = LIMITS[key] ?? LIMITS.ui;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(key) ?? -1) < limit.cooldown) return false;
    if ((this.active.get(key) ?? 0) >= limit.voices) return false;
    this.lastPlayed.set(key, now);
    this.active.set(key, (this.active.get(key) ?? 0) + 1);
    window.setTimeout(
      () => this.active.set(key, Math.max(0, (this.active.get(key) ?? 1) - 1)),
      duration * 1000 + 30,
    );
    return true;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    wave: Wave = 'triangle',
    volume = 0.2,
    delay = 0,
  ) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private notes(key: string, notes: number[], step: number, wave: Wave = 'triangle', volume = 0.18) {
    if (!this.allow(key, notes.length * step + step)) return;
    notes.forEach((note, i) => {
      this.tone(note, note, step * 1.5, wave, volume, i * step);
    });
  }

  play(events: readonly GameEvent[], comboCount = 0): void {
    if (!this.ctx || this.muted) return;
    const pitch = 1 + Math.min(comboCount, 5) * 0.06;
    for (const event of events) {
      switch (event.type) {
        case 'ring':
          this.notes('ring', event.criminal ? [700, 560, 700] : [1320, 1180, 1320], 0.05, 'square', 0.06);
          break;
        case 'pickup':
          this.notes('pickup', [520 * (1 + event.count * 0.12)], 0.06, 'sine', 0.18);
          break;
        case 'swap':
        case 'cancel':
          this.notes('ui', [440, 330], 0.04, 'sine', 0.12);
          break;
        case 'reject':
          this.notes('error', [220, 180], 0.06, 'square', 0.08);
          break;
        case 'delivered':
          this.notes('deliver', [660 * pitch, 880 * pitch, 990 * pitch], 0.055, 'triangle', 0.18);
          break;
        case 'wrong':
        case 'out_of_order':
        case 'hangup':
          this.notes('error', [300, 200, 150], 0.09, 'sawtooth', 0.1);
          break;
        case 'tip_collect':
          this.notes('tip', [1568, 2093], 0.045, 'sine', event.auto ? 0.08 : 0.14);
          break;
        case 'bag_collect':
          this.notes('tip', [1046, 1568, 2093], 0.04, 'sine', 0.14);
          break;
        case 'frenzy':
          this.notes('fanfare', [523, 659, 784, 1046, 1318], 0.08, 'square', 0.1);
          break;
        case 'reported':
          this.notes('siren', [880, 660, 880, 660], 0.12, 'sawtooth', 0.07);
          break;
        case 'arrested':
          this.notes('siren', [660, 880], 0.1, 'square', 0.06);
          break;
        case 'thief':
        case 'graffiti':
        case 'crank':
          this.notes('error', [180, 140], 0.12, 'sawtooth', 0.12);
          break;
        case 'coupon':
          this.notes('ui', [784, 988, 1175], 0.05, 'triangle', 0.14);
          break;
        case 'special':
          this.notes('special', [988, 1318, 988, 1318], 0.05, 'sine', 0.12);
          break;
        case 'beat': {
          const scale = [523, 587, 659, 698, 784, 880, 988, 1046, 1175];
          this.notes('beat', [scale[Math.max(0, event.index) % scale.length]], 0.14, 'triangle', 0.2);
          break;
        }
        case 'recall':
          this.notes('ui', [880, 660], 0.08, 'sine', 0.14);
          break;
        case 'go':
        case 'wave_start':
          this.notes('ui', [523, 784], 0.07, 'triangle', 0.14);
          break;
        case 'blimp_start':
        case 'day_complete':
          this.notes('fanfare', [523, 659, 784, 1046], 0.1, 'triangle', 0.16);
          break;
        case 'day_failed':
          this.notes('fanfare', [392, 330, 262, 196], 0.14, 'triangle', 0.16);
          break;
        default:
          break;
      }
    }
  }

  stamp(): void {
    this.notes('ui', [660], 0.04, 'sine', 0.12);
  }

  click(): void {
    this.notes('ui', [880], 0.03, 'sine', 0.1);
  }
}

export const sound = new SoundEngine();
