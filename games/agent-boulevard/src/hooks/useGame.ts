import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { CardDefinition } from '../game/types';
import { createGameStore, type GameStore, type GameStoreState } from '../store/gameStore';

/** Creates a game store for the lifetime of the calling component and keeps it connected. */
export function useGameStore(catalog: CardDefinition[], enabled: boolean): GameStore {
  const [store] = useState(() => createGameStore(catalog, enabled));
  useEffect(() => store.getState().connect(), [store]);
  useEffect(() => store.getState().configure(catalog, enabled), [store, catalog, enabled]);
  return store;
}

export function useGame(catalog: CardDefinition[], enabled: boolean): GameStoreState {
  return useStore(useGameStore(catalog, enabled));
}
