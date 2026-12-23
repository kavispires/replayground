import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DESIGNER_UNLOCK_TOPPINGS, MAX_LEVEL, STARTING_TOPPINGS } from '../engine/constants';
import type { CustomPizza, DayResult, GameMode, ToppingLevel } from '../engine/types';

export const STORAGE_KEY = 'hotline-pizza:v1';

export interface SaveData {
  /** Highest city index the player can start, shared across modes. */
  unlockedCity: number;
  ownedToppings: string[];
  toppingLevels: Record<string, ToppingLevel>;
  customPizzas: CustomPizza[];
  /** Last kitchen assignment per city id. */
  kitchenSetups: Record<string, string[]>;
  bestCityScores: Record<GameMode, Record<string, number>>;
  citiesCleared: number;
  muted: boolean;
}

interface SaveStore extends SaveData {
  applyDayResult: (result: DayResult) => void;
  recordCity: (mode: GameMode, cityId: string, cityIndex: number, score: number) => boolean;
  unlockTopping: (id: string) => void;
  saveKitchenSetup: (cityId: string, toppings: string[]) => void;
  saveCustomPizza: (pizza: CustomPizza) => void;
  deleteCustomPizza: (id: string) => void;
  toggleMute: () => void;
  resetProgress: () => void;
}

export const initialSave: SaveData = {
  unlockedCity: 0,
  ownedToppings: [...STARTING_TOPPINGS],
  toppingLevels: {},
  customPizzas: [],
  kitchenSetups: {},
  bestCityScores: { speed: {}, memory: {}, simon_says: {} },
  citiesCleared: 0,
  muted: false,
};

export const designerUnlocked = (owned: readonly string[]) => owned.length >= DESIGNER_UNLOCK_TOPPINGS;

export const useSaveStore = create<SaveStore>()(
  persist(
    (set, get) => ({
      ...initialSave,
      applyDayResult: (result) =>
        set((state) => {
          const toppingLevels = { ...state.toppingLevels };
          for (const [id, level] of Object.entries(result.toppingLevels)) {
            toppingLevels[id] = Math.min(MAX_LEVEL, Math.max(toppingLevels[id] ?? 1, level)) as ToppingLevel;
          }
          return { toppingLevels };
        }),
      /** Saves a finished city run, unlocks the next city, and returns true for a new best. */
      recordCity: (mode, cityId, cityIndex, score) => {
        const { bestCityScores, unlockedCity, citiesCleared } = get();
        const previous = bestCityScores[mode][cityId] ?? 0;
        const isRecord = score > previous;
        set({
          bestCityScores: isRecord
            ? { ...bestCityScores, [mode]: { ...bestCityScores[mode], [cityId]: score } }
            : bestCityScores,
          unlockedCity: Math.max(unlockedCity, Math.min(11, cityIndex + 1)),
          citiesCleared: citiesCleared + 1,
        });
        return isRecord;
      },
      unlockTopping: (id) =>
        set((state) =>
          state.ownedToppings.includes(id) ? state : { ownedToppings: [...state.ownedToppings, id] },
        ),
      saveKitchenSetup: (cityId, toppings) =>
        set((state) => ({ kitchenSetups: { ...state.kitchenSetups, [cityId]: toppings } })),
      saveCustomPizza: (pizza) =>
        set((state) => {
          const exists = state.customPizzas.some((p) => p.id === pizza.id);
          return {
            customPizzas: exists
              ? state.customPizzas.map((p) => (p.id === pizza.id ? pizza : p))
              : [...state.customPizzas, pizza],
          };
        }),
      deleteCustomPizza: (id) =>
        set((state) => {
          if (state.customPizzas.length <= 1) return state;
          const customId = `custom:${id}`;
          const kitchenSetups = Object.fromEntries(
            Object.entries(state.kitchenSetups).map(([city, toppings]) => [
              city,
              toppings.filter((t) => t !== customId),
            ]),
          );
          const { [customId]: _removed, ...toppingLevels } = state.toppingLevels;
          return {
            customPizzas: state.customPizzas.filter((p) => p.id !== id),
            kitchenSetups,
            toppingLevels,
          };
        }),
      toggleMute: () => set((state) => ({ muted: !state.muted })),
      resetProgress: () => set({ ...initialSave, muted: get().muted }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state): SaveData => ({
        unlockedCity: state.unlockedCity,
        ownedToppings: state.ownedToppings,
        toppingLevels: state.toppingLevels,
        customPizzas: state.customPizzas,
        kitchenSetups: state.kitchenSetups,
        bestCityScores: state.bestCityScores,
        citiesCleared: state.citiesCleared,
        muted: state.muted,
      }),
    },
  ),
);
