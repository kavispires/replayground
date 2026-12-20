import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { GameMode } from '../engine/types';

export const STORAGE_KEY = 'pop-rush:v1';

export interface SaveData {
  highScores: Record<GameMode, number>;
  bestPanicLevel: number;
  /** Highest Tour stage index the player has reached (and can start from). */
  furthestStage: number;
  toursCompleted: number;
  muted: boolean;
}

interface SaveStore extends SaveData {
  recordRun: (mode: GameMode, score: number, panicLevel?: number) => boolean;
  reachStage: (index: number) => void;
  completeTour: () => void;
  toggleMute: () => void;
}

export const initialSave: SaveData = {
  highScores: { tour: 0, panic: 0 },
  bestPanicLevel: 0,
  furthestStage: 0,
  toursCompleted: 0,
  muted: false,
};

export const useSaveStore = create<SaveStore>()(
  persist(
    (set, get) => ({
      ...initialSave,
      /** Saves a finished run; returns true for a new high score. */
      recordRun: (mode, score, panicLevel) => {
        const { highScores, bestPanicLevel } = get();
        const isRecord = score > highScores[mode];
        set({
          highScores: isRecord ? { ...highScores, [mode]: score } : highScores,
          bestPanicLevel: mode === 'panic' ? Math.max(bestPanicLevel, panicLevel ?? 0) : bestPanicLevel,
        });
        return isRecord;
      },
      reachStage: (index) => set((state) => ({ furthestStage: Math.max(state.furthestStage, index) })),
      completeTour: () => set((state) => ({ toursCompleted: state.toursCompleted + 1 })),
      toggleMute: () => set((state) => ({ muted: !state.muted })),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ highScores, bestPanicLevel, furthestStage, toursCompleted, muted }) => ({
        highScores,
        bestPanicLevel,
        furthestStage,
        toursCompleted,
        muted,
      }),
    },
  ),
);
