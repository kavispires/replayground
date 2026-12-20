import type { GameEvent } from '../engine/types';

type Wave = OscillatorType;

/** Tiny Web Audio synthesizer for retro sound effects. No asset files. */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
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
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx.destination);
    const length = Math.floor(this.ctx.sampleRate * 0.5);
    this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    wave: Wave = 'square',
    volume = 0.25,
    delay = 0,
  ) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private hiss(duration: number, volume: number, filterFreq: number, delay = 0) {
    if (!this.ctx || !this.master || !this.noise || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t);
    source.stop(t + duration + 0.02);
  }

  private arpeggio(notes: number[], step: number, wave: Wave = 'triangle', volume = 0.2) {
    notes.forEach((note, i) => {
      this.tone(note, note, step * 1.6, wave, volume, i * step);
    });
  }

  play(events: readonly GameEvent[]): void {
    if (!this.ctx || this.muted) return;
    let pops = 0;
    for (const event of events) {
      switch (event.type) {
        case 'pop': {
          if (pops++ > 2) break;
          const base = 220 + event.tier * 110 + (event.kind === 'hexagon' ? 60 : 0);
          const pitch = base * (1 + Math.log2(event.multiplier) * 0.25);
          this.tone(pitch * 2, pitch * 0.6, 0.12, 'square', 0.18);
          this.hiss(0.08, 0.2, 2400);
          break;
        }
        case 'fire':
          if (event.weapon === 'machine_gun') this.tone(900, 500, 0.04, 'square', 0.06);
          else this.tone(520, 1400, 0.09, 'sawtooth', 0.08);
          break;
        case 'block_hit':
          this.hiss(event.broken ? 0.25 : 0.08, 0.3, event.broken ? 3500 : 5000);
          if (event.broken) this.tone(1600, 900, 0.15, 'triangle', 0.12);
          break;
        case 'reveal':
          this.arpeggio([880, 1320, 1760], 0.04, 'sine', 0.1);
          break;
        case 'pickup':
          this.arpeggio([660, 880, 1100, 1320], 0.05, 'square', 0.12);
          break;
        case 'life_up':
          this.arpeggio([523, 659, 784, 1046, 1318], 0.07, 'square', 0.14);
          break;
        case 'freeze':
          this.tone(1800, 300, 0.5, 'sine', 0.18);
          break;
        case 'star':
          this.arpeggio([784, 988, 1175, 1568, 1976], 0.05, 'triangle', 0.18);
          break;
        case 'dynamite_wave':
          this.hiss(0.35, 0.45, 400);
          this.tone(120, 40, 0.3, 'sine', 0.35);
          break;
        case 'shield_break':
          this.hiss(0.2, 0.3, 2000);
          this.tone(900, 200, 0.25, 'triangle', 0.15);
          break;
        case 'player_hit':
          this.tone(400, 60, 0.6, 'sawtooth', 0.22);
          this.hiss(0.3, 0.25, 600);
          break;
        case 'stage_clear':
          this.arpeggio([523, 659, 784, 1046, 784, 1046], 0.09, 'square', 0.14);
          break;
        case 'level_up':
          this.arpeggio([523, 784, 1046], 0.06, 'triangle', 0.16);
          break;
        case 'game_over':
          this.arpeggio([392, 330, 262, 196], 0.18, 'triangle', 0.2);
          break;
        case 'victory':
          this.arpeggio([523, 523, 784, 784, 880, 880, 1046], 0.1, 'square', 0.14);
          break;
        case 'ready':
          this.tone(660, 660, 0.08, 'square', 0.1);
          break;
      }
    }
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }
}
