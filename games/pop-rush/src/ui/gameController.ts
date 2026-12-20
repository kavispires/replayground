import { FIXED_DT, MAX_FRAME_DT } from '../engine/constants';
import { createInitialState, drainEvents, setPaused, stepSimulation } from '../engine/simulation';
import type { GameEvent, GameMode, GameState, InputState } from '../engine/types';

export type Control = 'left' | 'right' | 'up' | 'down' | 'fire';

const KEY_CONTROLS: Record<string, Control> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'fire',
  KeyZ: 'fire',
  KeyJ: 'fire',
};
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);

export interface SessionOptions {
  mode: GameMode;
  stageIndex: number;
  seed: string;
}

/**
 * Owns one game session: the engine state, held controls from keyboard and touch, and the fixed-timestep
 * accumulator. Fire and pause are latched on the press edge and consumed by exactly one tick.
 */
export class GameController {
  state: GameState;
  private keys = new Set<Control>();
  private touch = new Set<Control>();
  private fireLatch = false;
  private pauseLatch = false;
  private accumulator = 0;

  constructor(options: SessionOptions) {
    this.state = createInitialState(options);
  }

  /** Returns true when the key is a game control (so the caller can prevent scrolling). */
  keyDown(code: string, repeat: boolean): boolean {
    if (PAUSE_KEYS.has(code)) {
      if (!repeat) this.pauseLatch = true;
      return true;
    }
    const control = KEY_CONTROLS[code];
    if (!control) return false;
    if (control === 'fire' && !repeat && !this.keys.has('fire')) this.fireLatch = true;
    this.keys.add(control);
    return true;
  }

  keyUp(code: string): void {
    const control = KEY_CONTROLS[code];
    if (control) this.keys.delete(control);
  }

  setTouch(control: Control, down: boolean): void {
    if (down) {
      if (control === 'fire' && !this.touch.has('fire')) this.fireLatch = true;
      this.touch.add(control);
    } else {
      this.touch.delete(control);
    }
  }

  releaseAll(): void {
    this.keys.clear();
    this.touch.clear();
  }

  pause(): void {
    setPaused(this.state, true);
    this.releaseAll();
  }

  resume(): void {
    setPaused(this.state, false);
  }

  private held(control: Control): boolean {
    return this.keys.has(control) || this.touch.has(control);
  }

  private input(): InputState {
    return {
      left: this.held('left'),
      right: this.held('right'),
      up: this.held('up'),
      down: this.held('down'),
      firePressed: this.fireLatch,
      fireHeld: this.held('fire'),
      pausePressed: this.pauseLatch,
    };
  }

  /** Runs as many fixed ticks as `frameDt` allows; returns the interpolation alpha for rendering. */
  advance(frameDt: number): number {
    this.accumulator += Math.min(Math.max(frameDt, 0), MAX_FRAME_DT);
    while (this.accumulator >= FIXED_DT) {
      stepSimulation(this.state, this.input(), FIXED_DT);
      this.fireLatch = false;
      this.pauseLatch = false;
      this.accumulator -= FIXED_DT;
    }
    return this.accumulator / FIXED_DT;
  }

  drainEvents(): GameEvent[] {
    return drainEvents(this.state);
  }
}
