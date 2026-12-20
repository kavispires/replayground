import { createStore, type StoreApi } from 'zustand/vanilla';
import { catalogFingerprint } from '../data/cards';
import { chooseAction } from '../game/bots';
import { createGame, transition } from '../game/engine';
import { observe } from '../game/observations';
import { generateSeed } from '../game/random';
import {
  type Action,
  type CardDefinition,
  type Difficulty,
  type GameState,
  otherPlayer,
  type TurnRecord,
} from '../game/types';
import { discardSave, readSave, type SavedGame, writeSave } from '../persistence/gameSave';

export type SeedMode = 'random' | 'custom';

export const BOT_DELAY_MS = 750;
export const RECAP_DURATION_MS = 5000;

export interface GameStoreState {
  catalog: CardDefinition[];
  enabled: boolean;
  game: GameState | null;
  saved: SavedGame | null;
  storageError: string | null;
  difficulty: Difficulty;
  seed: string;
  seedMode: SeedMode;
  error: string | null;
  turnRecap: TurnRecord | null;
  configure: (catalog: CardDefinition[], enabled: boolean) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  setSeed: (seed: string) => void;
  setSeedMode: (mode: SeedMode) => void;
  start: () => void;
  resume: () => void;
  discard: () => void;
  backToSetup: () => void;
  act: (action: Action) => void;
  retryBot: () => void;
  dismissTurnRecap: () => void;
  /** Starts persistence, the recap timer and bot turns. Returns a disconnect function. */
  connect: () => () => void;
}

export type GameStore = StoreApi<GameStoreState>;

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createGameStore(catalog: CardDefinition[], enabled: boolean): GameStore {
  let initialSave: SavedGame | null = null;
  let initialError: string | null = null;
  try {
    initialSave = readSave(catalog);
  } catch (error) {
    initialError = errorMessage(error);
  }

  return createStore<GameStoreState>()((set, get, store) => ({
    catalog,
    enabled,
    game: null,
    saved: initialSave,
    storageError: initialError,
    difficulty: initialSave?.difficulty ?? 'Medium',
    seed: 'avenue-1',
    seedMode: 'random',
    error: null,
    turnRecap: null,
    configure: (nextCatalog, nextEnabled) => {
      if (get().catalog !== nextCatalog || get().enabled !== nextEnabled)
        set({ catalog: nextCatalog, enabled: nextEnabled });
    },
    setDifficulty: (difficulty) => set({ difficulty }),
    setSeed: (seed) => set({ seed }),
    setSeedMode: (seedMode) => set({ seedMode, error: null }),
    start: () => {
      const { enabled, seedMode, seed, catalog } = get();
      if (!enabled) return;
      try {
        const gameSeed = seedMode === 'random' ? generateSeed() : seed.trim();
        if (!gameSeed) throw new Error('Enter a game seed.');
        set({ game: createGame(catalog, gameSeed), turnRecap: null, saved: null, error: null });
      } catch (failure) {
        set({ error: errorMessage(failure) });
      }
    },
    resume: () => {
      const { enabled, saved } = get();
      if (!enabled || !saved) return;
      set({
        difficulty: saved.difficulty,
        seed: saved.state.seed,
        game: saved.state,
        turnRecap: null,
        saved: null,
        error: null,
      });
    },
    discard: () => {
      try {
        discardSave();
        set({ saved: null, storageError: null });
      } catch (failure) {
        set({ storageError: `Could not discard saved game: ${errorMessage(failure)}` });
      }
    },
    backToSetup: () => {
      const { game, catalog, difficulty } = get();
      set({
        ...(game
          ? {
              saved: { version: 2, fingerprint: catalogFingerprint(catalog), difficulty, state: game },
              seed: game.seed,
            }
          : {}),
        game: null,
        turnRecap: null,
        seedMode: 'random',
        error: null,
      });
    },
    act: (action) => {
      const { game, catalog } = get();
      if (!game) return;
      try {
        const next = transition(game, catalog, action);
        set({
          game: next,
          ...(action.type === 'draft' ? { turnRecap: next.history.at(-1) ?? null } : {}),
          error: null,
        });
      } catch (failure) {
        set({ error: errorMessage(failure) });
      }
    },
    retryBot: () => set({ error: null }),
    dismissTurnRecap: () => set({ turnRecap: null }),
    connect: () => {
      let recapTimer: number | undefined;
      let botTimer: number | undefined;

      const persist = ({ game, difficulty, catalog, storageError }: GameStoreState) => {
        if (!game) return;
        try {
          writeSave(game, difficulty, catalog);
          if (storageError !== null) set({ storageError: null });
        } catch (failure) {
          set({ storageError: `Could not save this game: ${errorMessage(failure)}` });
        }
      };
      const scheduleBot = ({ game, catalog, difficulty, error, turnRecap }: GameStoreState) => {
        if (!game || game.outcome || error || turnRecap) return;
        const actor = game.phase.kind === 'offer' ? game.activePlayer : otherPlayer(game.activePlayer);
        if (actor !== 'BOT') return;
        botTimer = window.setTimeout(() => {
          try {
            const decision = chooseAction(observe(game, catalog, 'BOT'), difficulty, game.rng);
            const next = transition({ ...game, rng: decision.rng }, catalog, decision.action);
            set({
              game: next,
              ...(decision.action.type === 'draft' ? { turnRecap: next.history.at(-1) ?? null } : {}),
            });
          } catch (failure) {
            set({ error: errorMessage(failure) });
          }
        }, BOT_DELAY_MS);
      };
      const sync = (state: GameStoreState, previous?: GameStoreState) => {
        const changed = (key: keyof GameStoreState) => !previous || state[key] !== previous[key];
        if (changed('turnRecap')) {
          window.clearTimeout(recapTimer);
          if (state.turnRecap)
            recapTimer = window.setTimeout(() => set({ turnRecap: null }), RECAP_DURATION_MS);
        }
        if (
          ['game', 'catalog', 'difficulty', 'error', 'turnRecap'].some((key) =>
            changed(key as keyof GameStoreState),
          )
        ) {
          window.clearTimeout(botTimer);
          scheduleBot(state);
        }
        if (changed('game') || changed('difficulty') || changed('catalog')) persist(state);
      };

      sync(get());
      const unsubscribe = store.subscribe(sync);
      return () => {
        unsubscribe();
        window.clearTimeout(recapTimer);
        window.clearTimeout(botTimer);
      };
    },
  }));
}
