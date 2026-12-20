import { useEffect } from 'react';
import { create } from 'zustand';
import { emptyState } from '../engine/deckBuilder';
import { gameReducer, isAutomatic } from '../engine/gameReducer';
import type { GameAction, GameState } from '../engine/types';

interface GameStore {
  state: GameState;
  speed: number;
  paused: boolean;
  dispatch: (action: GameAction) => void;
  setSpeed: (speed: number) => void;
  setPaused: (paused: boolean) => void;
}

export const gameStore = create<GameStore>()((set) => ({
  state: emptyState(),
  speed: 650,
  paused: false,
  dispatch: (action) => set((store) => ({ state: gameReducer(store.state, action) })),
  setSpeed: (speed) => set({ speed }),
  setPaused: (paused) => set({ paused }),
}));

export function useGameStore(suspended = false) {
  const state = gameStore((store) => store.state);
  const speed = gameStore((store) => store.speed);
  const paused = gameStore((store) => store.paused);
  const dispatch = gameStore((store) => store.dispatch);
  const setSpeed = gameStore((store) => store.setSpeed);
  const setPaused = gameStore((store) => store.setPaused);
  useEffect(() => {
    if (paused || suspended || !isAutomatic(state)) return;
    const timer = window.setTimeout(() => dispatch({ type: 'STEP' }), speed);
    return () => window.clearTimeout(timer);
  }, [state, speed, paused, suspended, dispatch]);
  return { state, dispatch, speed, setSpeed, paused, setPaused };
}
