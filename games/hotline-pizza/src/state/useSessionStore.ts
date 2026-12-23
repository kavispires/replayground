import { create } from 'zustand';
import type { DayResult, GameMode } from '../engine/types';

export type Screen =
  'title' | 'city_map' | 'kitchen_setup' | 'playing' | 'report' | 'failed' | 'bonus' | 'unlock' | 'designer';

interface SessionState {
  screen: Screen;
  mode: GameMode;
  cityIndex: number;
  dayNumber: 1 | 2 | 3;
  dayResults: DayResult[];
  lastResult: DayResult | null;
  bonusScore: number;
  /** Changes on every day start so the stage remounts with a fresh engine. */
  runKey: number;
  designerReturn: Screen;
  go: (screen: Screen) => void;
  chooseMode: (mode: GameMode) => void;
  startCity: (cityIndex: number) => void;
  startDay: () => void;
  finishDay: (result: DayResult, outcome: 'complete' | 'failed') => void;
  nextDay: () => void;
  finishBonus: (score: number) => void;
  openDesigner: () => void;
}

export const useSessionStore = create<SessionState>()((set, get) => ({
  screen: 'title',
  mode: 'speed',
  cityIndex: 0,
  dayNumber: 1,
  dayResults: [],
  lastResult: null,
  bonusScore: 0,
  runKey: 0,
  designerReturn: 'title',
  go: (screen) => set({ screen }),
  chooseMode: (mode) => set({ mode, screen: 'city_map' }),
  startCity: (cityIndex) =>
    set({
      cityIndex,
      dayNumber: 1,
      dayResults: [],
      lastResult: null,
      bonusScore: 0,
      screen: 'kitchen_setup',
    }),
  startDay: () => set((state) => ({ screen: 'playing', runKey: state.runKey + 1 })),
  finishDay: (result, outcome) =>
    set((state) => ({
      lastResult: result,
      dayResults: outcome === 'complete' ? [...state.dayResults, result] : state.dayResults,
      screen: outcome === 'complete' ? 'report' : 'failed',
    })),
  nextDay: () => {
    const { dayNumber } = get();
    if (dayNumber >= 3) set({ screen: 'bonus' });
    else set({ dayNumber: (dayNumber + 1) as 2 | 3, screen: 'kitchen_setup' });
  },
  finishBonus: (score) => set({ bonusScore: score, screen: 'unlock' }),
  openDesigner: () => set((state) => ({ designerReturn: state.screen, screen: 'designer' })),
}));
