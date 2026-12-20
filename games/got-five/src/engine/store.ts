/**
 * Zustand store for Got Five! game state management.
 * Centralized game logic and state.
 */

import { create } from 'zustand';
import {
  applyPassiveDeduction,
  constrainMatrixToRackColors,
  eliminateTileFromAll,
  handleCompareAnswer,
  handleSortAnswer,
  initDeductionMatrix,
} from './bots/deduction';
import { gamblerSelectAction, gamblerShouldGuess } from './bots/gambler';
import { logicianSelectAction, logicianShouldGuess } from './bots/logician';
import { wildcardSelectAction, wildcardShouldGuess } from './bots/wildcard';
import { createDeck, isTileInArray } from './core/deck';
import type {
  AIContext,
  DeductionMatrix,
  GameState,
  GameStore,
  Guess,
  HumanBehaviorProfile,
  Player,
  Round,
  Tile,
  Turn,
  TurnAction,
  TurnAnswer,
} from './types';
import { ActionType, BotPersonality, Color, GamePhase, PlayerStatus, TurnStage } from './types';

const STORAGE_KEY = 'GOT_FIVE';
const PERSISTENCE_VERSION = 5;

const EMPTY_HUMAN_PROFILE: HumanBehaviorProfile = {
  totalGuesses: 0,
  correctGuesses: 0,
  averageTurnToGuess: 0,
};

function describeSortAnswer(sortPosition?: number): string {
  if (sortPosition === undefined) return 'answer pending';
  if (sortPosition === 0) return 'before slot 1';
  if (sortPosition === 5) return 'after slot 5';
  return `between slot ${sortPosition} and slot ${sortPosition + 1}`;
}

function describeTurnSummary(playerName: string, action: TurnAction, answer: TurnAnswer): string {
  const answerText =
    answer.actionType === ActionType.SORT
      ? `SORT answered: ${describeSortAnswer(answer.sortPosition)}`
      : `COMPARE answered: ${answer.sameDotCount ? 'same dot count' : 'different dot count'}`;

  return `${playerName} revealed a new center tile, then ${action.actionType.toUpperCase()} tile ${action.targetTile.number}. ${answerText}.`;
}

/**
 * Creates an initial game state.
 */
function createInitialGameState(gameId: string): GameState {
  return {
    gameId,
    players: [],
    currentRound: {
      id: `round-${gameId}-1`,
      roundNumber: 1,
      startTime: Date.now(),
      players: [],
      turns: [],
      guesses: [],
      eliminatedPlayers: [],
    },
    deck: [],
    centerPool: [],
    pendingRevealedTile: undefined,
    pendingCenterPoolAfterReveal: undefined,
    humanBehaviorProfile: { ...EMPTY_HUMAN_PROFILE },
    currentTurnNumber: 0,
    currentPlayerId: '',
    turnStage: TurnStage.REVEAL,
    gamePhase: GamePhase.SETUP,
    roundHistory: [],
  };
}

/**
 * Creates a new player object.
 */
function createPlayer(
  id: string,
  name: string,
  rack: Tile[],
  isBot: boolean,
  personality?: BotPersonality,
): Player {
  return {
    id,
    name,
    isBot,
    personality,
    rack,
    deductionMatrix: initDeductionMatrix(),
    status: PlayerStatus.ACTIVE,
  };
}

/**
 * Generates a unique ID for game/round/player.
 */
function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function loadPersistedState(): Partial<GameState> {
  if (typeof window === 'undefined') return {};

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return {};

    const parsed = JSON.parse(saved, (_key, value) => {
      if (value?.__type === 'Map') return new Map(value.entries);
      if (value?.__type === 'Set') return new Set(value.values);
      return value;
    }) as { version?: number; state?: Partial<GameState> };

    if (![3, 4, PERSISTENCE_VERSION].includes(parsed.version ?? 0) || !parsed.state) return {};
    if (!Array.isArray(parsed.state.players)) return {};
    return {
      ...parsed.state,
      turnStage: parsed.state.turnStage ?? TurnStage.REVEAL,
      pendingRevealedTile: parsed.state.pendingRevealedTile,
      pendingCenterPoolAfterReveal: parsed.state.pendingCenterPoolAfterReveal,
      humanBehaviorProfile: parsed.state.humanBehaviorProfile ?? { ...EMPTY_HUMAN_PROFILE },
    };
  } catch {
    return {};
  }
}

function persistGameState(state: GameStore): void {
  if (typeof window === 'undefined') return;

  const snapshot: GameState = {
    gameId: state.gameId,
    players: state.players,
    currentRound: state.currentRound,
    deck: state.deck,
    centerPool: state.centerPool,
    pendingRevealedTile: state.pendingRevealedTile,
    pendingCenterPoolAfterReveal: state.pendingCenterPoolAfterReveal,
    humanBehaviorProfile: state.humanBehaviorProfile,
    currentTurnNumber: state.currentTurnNumber,
    currentPlayerId: state.currentPlayerId,
    turnStage: state.turnStage,
    gamePhase: state.gamePhase,
    roundHistory: state.roundHistory,
  };

  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: PERSISTENCE_VERSION, state: snapshot }, (_key, value) => {
        if (value instanceof Map) {
          return { __type: 'Map', entries: Array.from(value.entries()) };
        }
        if (value instanceof Set) {
          return { __type: 'Set', values: Array.from(value.values()) };
        }
        return value;
      }),
    );
  } catch {
    // Storage can be unavailable or full; the in-memory game remains usable.
  }
}

/**
 * The Zustand store for the Got Five! game.
 */
export const useGameStore = create<GameStore>((set, get) => ({
  // Initial state
  ...createInitialGameState(generateId('game')),
  ...loadPersistedState(),

  // ============================================================================
  // GAME INITIALIZATION
  // ============================================================================

  initGame: () => {
    const previousRounds = get().roundHistory;
    const humanBehaviorProfile = get().humanBehaviorProfile ?? { ...EMPTY_HUMAN_PROFILE };
    const gameId = generateId('game');
    const deck = createDeck();

    // Deal 5 random tiles to each player (from deck)
    // In real board game, another player sorts them. Here we sort them.
    const humanRack = dealAndSortTiles(deck, 5);
    const bot1Rack = dealAndSortTiles(deck, 5);
    const bot2Rack = dealAndSortTiles(deck, 5);
    const bot3Rack = dealAndSortTiles(deck, 5);

    // Remove dealt tiles from deck
    const allDealtTiles = [...humanRack, ...bot1Rack, ...bot2Rack, ...bot3Rack];
    const remainingDeck = deck.filter((tile) => !isTileInArray(allDealtTiles, tile));

    // Initialize players
    const humanPlayer = createPlayer('player-human', 'You', humanRack, false);
    const bot1 = createPlayer('player-bot-1', 'Logician', bot1Rack, true, BotPersonality.LOGICIAN);
    const bot2 = createPlayer('player-bot-2', 'Gambler', bot2Rack, true, BotPersonality.GAMBLER);
    const bot3 = createPlayer('player-bot-3', 'Wildcard', bot3Rack, true, BotPersonality.WILDCARD);

    const players = shufflePlayers([humanPlayer, bot1, bot2, bot3]);

    players.forEach((player) => {
      constrainMatrixToRackColors(player.deductionMatrix, player.rack);
    });

    // Start with one tile of each color in the center pool.
    const initialCenterPool = dealOneOfEachColor(remainingDeck);

    // Apply passive deduction: each player knows what's on the board and other racks
    players.forEach((player) => {
      const visibleTiles: Tile[] = [];

      // Add center pool
      visibleTiles.push(...initialCenterPool);

      // Add opponent racks
      players.forEach((opponent) => {
        if (opponent.id !== player.id) {
          visibleTiles.push(...opponent.rack);
        }
      });

      applyPassiveDeduction(player.deductionMatrix, visibleTiles);
    });

    // Initialize current round
    const roundId = generateId('round');
    const currentRound: Round = {
      id: roundId,
      roundNumber: previousRounds.length + 1,
      startTime: Date.now(),
      players: players.map((p) => ({ ...p })),
      turns: [],
      guesses: [],
      eliminatedPlayers: [],
    };

    set(() => ({
      gameId,
      players,
      currentRound,
      deck: remainingDeck,
      centerPool: initialCenterPool,
      currentTurnNumber: 1,
      currentPlayerId: players[0].id,
      turnStage: TurnStage.REVEAL,
      gamePhase: GamePhase.PLAYING,
      pendingRevealedTile: undefined,
      pendingCenterPoolAfterReveal: undefined,
      humanBehaviorProfile,
      roundHistory: previousRounds,
    }));
  },

  resetGame: () => {
    const gameId = generateId('game');
    set(createInitialGameState(gameId));
  },

  updateHumanDeductionMatrix: (matrix: DeductionMatrix) => {
    set((state: GameStore) => {
      const human = state.players.find((player: Player) => !player.isBot);
      if (!human) return state;

      human.deductionMatrix = matrix;
      return { players: [...state.players] };
    });
  },

  // ============================================================================
  // TURN MANAGEMENT
  // ============================================================================

  revealTile: () => {
    set((state: GameStore) => {
      const { deck, centerPool, players } = state;
      if (state.turnStage !== TurnStage.REVEAL || deck.length === 0) return state;

      const newTile = deck.shift();
      if (!newTile) return state;

      const newCenterPool = [...centerPool, newTile];

      // Update all players' deduction matrices (eliminate new visible tile)
      players.forEach((player) => {
        eliminateTileFromAll(player.deductionMatrix, newTile.number);
      });

      return {
        deck: [...deck],
        centerPool: newCenterPool,
        pendingRevealedTile: newTile,
        pendingCenterPoolAfterReveal: [...newCenterPool],
        players: [...players],
        turnStage: TurnStage.ACTION,
      };
    });
  },

  playBotTurn: () => {
    let state = get();
    const bot = state.players.find(
      (player) =>
        player.id === state.currentPlayerId && player.isBot && player.status === PlayerStatus.ACTIVE,
    );

    if (!bot || state.gamePhase !== GamePhase.PLAYING) return;

    const turnNumber = state.currentRound.turns.length + 1;
    const humanBehaviorProfile = state.humanBehaviorProfile ?? { ...EMPTY_HUMAN_PROFILE };

    const readiness =
      bot.personality === BotPersonality.LOGICIAN
        ? logicianShouldGuess(bot.deductionMatrix, turnNumber, humanBehaviorProfile)
        : bot.personality === BotPersonality.GAMBLER
          ? gamblerShouldGuess(bot.deductionMatrix, turnNumber, humanBehaviorProfile)
          : wildcardShouldGuess(bot.deductionMatrix, turnNumber, humanBehaviorProfile);

    if (
      state.turnStage === TurnStage.REVEAL &&
      readiness.shouldGuess &&
      readiness.guessedTiles?.length === 5
    ) {
      get().submitGuess(bot.id, readiness.guessedTiles);
      return;
    }

    if (state.turnStage === TurnStage.REVEAL) {
      state.revealTile();
      state = get();
    }

    if (state.turnStage !== TurnStage.ACTION || state.centerPool.length === 0) return;

    const context: AIContext = {
      botMatrix: bot.deductionMatrix,
      centerPool: state.centerPool,
      opponentRacks: new Map(
        state.players.filter((player) => player.id !== bot.id).map((player) => [player.id, player.rack]),
      ),
      opponentMatrices: new Map(
        state.players
          .filter((player) => player.id !== bot.id)
          .map((player) => [player.id, player.deductionMatrix]),
      ),
      turnNumber,
      humanBehaviorProfile,
    };

    const decision =
      bot.personality === BotPersonality.LOGICIAN
        ? logicianSelectAction(context)
        : bot.personality === BotPersonality.GAMBLER
          ? gamblerSelectAction(context)
          : wildcardSelectAction(context);

    get().submitAction(bot.id, decision.actionType, decision.targetTile, decision.targetSlot);
  },

  submitAction: (playerId: string, actionType: ActionType, targetTile: Tile, targetSlot?: number) => {
    set((state: GameStore) => {
      const { players, centerPool, currentRound } = state;

      if (state.turnStage !== TurnStage.ACTION) return state;

      // Find asking player and target player (not self)
      const askingPlayer = players.find((p) => p.id === playerId);
      const targetPlayerIndex = players.findIndex(
        (p) => p.id !== playerId && p.status === PlayerStatus.ACTIVE,
      );
      const targetPlayer = players[targetPlayerIndex];

      if (!askingPlayer || !targetPlayer) return state;
      if (!centerPool.some((tile: Tile) => tile.id === targetTile.id)) return state;

      // Compute answer based on action type
      let answer: TurnAnswer;

      if (actionType === ActionType.SORT) {
        // The respondent looks at the asking player's hidden rack and tells
        // them where the tile belongs in that ordered rack.
        const sortPosition = computeSortPosition(targetTile, askingPlayer.rack);
        answer = {
          respondentId: targetPlayer.id,
          actionType: ActionType.SORT,
          targetTile,
          sortPosition,
          timestamp: Date.now(),
        };

        // Apply deduction: for the asking player
        handleSortAnswer(askingPlayer.deductionMatrix, targetTile.number, sortPosition);
      } else {
        // COMPARE
        if (targetSlot === undefined) return state;

        // The respondent checks the requested slot in the asking player's rack.
        const targetSlotTile = askingPlayer.rack[targetSlot];
        const isSame = targetTile.dotCount === targetSlotTile.dotCount;
        answer = {
          respondentId: targetPlayer.id,
          actionType: ActionType.COMPARE,
          targetTile,
          sameDotCount: isSame,
          timestamp: Date.now(),
        };

        // Apply deduction: for the asking player and all other players
        handleCompareAnswer(askingPlayer.deductionMatrix, targetSlot, targetTile.dotCount, isSame);

        // NOTE: Only the asking player learns from COMPARE. Others only know a question was asked.
      }

      // Create turn record
      const action: TurnAction = {
        playerId,
        actionType,
        targetTile,
        targetSlot,
      };

      const newTurn: Turn = {
        roundId: currentRound.id,
        turnNumber: currentRound.turns.length + 1,
        revealedTile: state.pendingRevealedTile,
        centerPoolAfterReveal: state.pendingCenterPoolAfterReveal,
        action,
        answer,
        summary: describeTurnSummary(askingPlayer.name, action, answer),
        deductionsApplied: [], // Would track which tiles were eliminated
      };

      currentRound.turns.push(newTurn);

      // Move to next player
      const nextPlayerId = getNextActivePlayerId(players, playerId);

      return {
        players: [...players],
        centerPool: centerPool.filter((tile: Tile) => tile.id !== targetTile.id),
        currentRound: { ...currentRound },
        currentTurnNumber: currentRound.turns.length + 1,
        currentPlayerId: nextPlayerId,
        turnStage: TurnStage.REVEAL,
        pendingRevealedTile: undefined,
        pendingCenterPoolAfterReveal: undefined,
      };
    });
  },

  submitGuess: (playerId: string, guessedTiles: Tile[]) => {
    set((state: GameStore) => {
      const { players, currentRound } = state;
      const guessingPlayer = players.find((p) => p.id === playerId);

      if (
        !guessingPlayer ||
        guessingPlayer.status !== PlayerStatus.ACTIVE ||
        state.currentPlayerId !== playerId ||
        state.gamePhase !== GamePhase.PLAYING ||
        state.turnStage !== TurnStage.REVEAL
      )
        return state;

      // Check if guess is correct
      const actualTiles = [...guessingPlayer.rack].sort((a, b) => a.number - b.number);
      const guessedTilesNumbers = [...guessedTiles].sort((a, b) => a.number - b.number).map((t) => t.number);
      const actualNumbers = actualTiles.map((t) => t.number);

      const isCorrect =
        guessedTilesNumbers.length === actualNumbers.length &&
        guessedTilesNumbers.every((num, idx) => num === actualNumbers[idx]);

      // Record guess
      const guess: Guess = {
        playerId,
        guessedTiles,
        isCorrect,
        timestamp: Date.now(),
        summary: `${guessingPlayer.name} guessed ${guessedTiles
          .map((tile: Tile) => tile.number)
          .join(', ')} — ${isCorrect ? 'correct' : 'incorrect'}`,
      };
      currentRound.guesses.push(guess);
      const humanBehaviorProfile = guessingPlayer.isBot
        ? (state.humanBehaviorProfile ?? { ...EMPTY_HUMAN_PROFILE })
        : updateHumanBehaviorProfile(
            state.humanBehaviorProfile ?? { ...EMPTY_HUMAN_PROFILE },
            currentRound.turns.length + 1,
            isCorrect,
          );

      if (isCorrect) {
        // Player wins!
        guessingPlayer.status = PlayerStatus.WINNER;
        currentRound.winner = {
          playerId,
          playerName: guessingPlayer.name,
          finalGuess: guessedTiles,
        };
        currentRound.endTime = Date.now();

        return {
          players: [...players],
          currentRound: { ...currentRound },
          gamePhase: GamePhase.ROUND_END,
          turnStage: TurnStage.REVEAL,
          pendingRevealedTile: undefined,
          pendingCenterPoolAfterReveal: undefined,
          humanBehaviorProfile,
          roundHistory: [...state.roundHistory, { ...currentRound }],
        };
      } else {
        // Player is eliminated
        guessingPlayer.status = PlayerStatus.ELIMINATED;
        currentRound.eliminatedPlayers.push({
          playerId,
          playerName: guessingPlayer.name,
          reason: 'incorrect_guess',
          onTurnNumber: currentRound.turns.length,
        });

        // Check if round should end (only 1 player left)
        const activePlayers = players.filter((p) => p.status === PlayerStatus.ACTIVE);
        if (activePlayers.length === 1) {
          const winner = activePlayers[0];
          winner.status = PlayerStatus.WINNER;
          currentRound.winner = {
            playerId: winner.id,
            playerName: winner.name,
            finalGuess: winner.rack,
          };
          currentRound.endTime = Date.now();

          return {
            players: [...players],
            currentRound: { ...currentRound },
            gamePhase: GamePhase.ROUND_END,
            turnStage: TurnStage.REVEAL,
            pendingRevealedTile: undefined,
            pendingCenterPoolAfterReveal: undefined,
            humanBehaviorProfile,
            roundHistory: [...state.roundHistory, { ...currentRound }],
          };
        }

        // Continue with next player
        const nextPlayerId = getNextActivePlayerId(players, playerId);
        return {
          players: [...players],
          currentRound: { ...currentRound },
          currentPlayerId: nextPlayerId,
          turnStage: TurnStage.REVEAL,
          pendingRevealedTile: undefined,
          pendingCenterPoolAfterReveal: undefined,
          humanBehaviorProfile,
        };
      }
    });
  },

  // ============================================================================
  // STATE ACCESSORS
  // ============================================================================

  getPlayerRack: (playerId: string) => {
    const player = get().players.find((p) => p.id === playerId);
    return player?.rack ?? [];
  },

  getOpponentRacks: (playerId: string) => {
    const racks = new Map<string, Tile[]>();
    get().players.forEach((player) => {
      if (player.id !== playerId) {
        racks.set(player.id, player.rack);
      }
    });
    return racks;
  },

  getHumanDeductionMatrix: () => {
    const humanPlayer = get().players.find((p) => !p.isBot);
    return humanPlayer?.deductionMatrix ?? initDeductionMatrix();
  },

  getPlayer: (playerId: string) => {
    return get().players.find((p) => p.id === playerId);
  },

  getCurrentPlayer: () => {
    const { currentPlayerId, players } = get();
    return players.find((p) => p.id === currentPlayerId);
  },

  getRoundStatus: () => {
    const { players } = get();
    const activePlayers = players.filter((p) => p.status === PlayerStatus.ACTIVE);
    const eliminatedPlayers = players.filter((p) => p.status === PlayerStatus.ELIMINATED);
    const winner = players.find((p) => p.status === PlayerStatus.WINNER);

    return {
      activePlayers: activePlayers.length,
      eliminatedPlayers: eliminatedPlayers.length,
      winner,
    };
  },
}));

useGameStore.subscribe((state) => persistGameState(state));

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Deals one tile of each color for a player's rack.
 * The deck is already shuffled, so the selected tile for each color is random.
 * Removes tiles from the deck and sorts the rack by number.
 */
function dealAndSortTiles(deck: Tile[], count: number): Tile[] {
  const tiles: Tile[] = [];
  const colors = [Color.RED, Color.BLUE, Color.GREEN, Color.YELLOW, Color.PURPLE];

  for (const color of colors.slice(0, count)) {
    const tileIndex = deck.findIndex((tile) => tile.color === color);
    if (tileIndex >= 0) {
      const [tile] = deck.splice(tileIndex, 1);
      if (tile) tiles.push(tile);
    }
  }

  // Safe fallback if this helper is ever called with an incomplete/custom deck.
  while (tiles.length < count && deck.length > 0) {
    const tile = deck.shift();
    if (tile) tiles.push(tile);
  }

  return tiles.sort((a, b) => a.number - b.number);
}

/** Removes and returns one tile of each board color from a shuffled deck. */
function dealOneOfEachColor(deck: Tile[]): Tile[] {
  const colors = [Color.GREEN, Color.PURPLE, Color.BLUE, Color.RED, Color.YELLOW];
  const tiles: Tile[] = [];

  for (const color of colors) {
    const tileIndex = deck.findIndex((tile) => tile.color === color);
    if (tileIndex >= 0) {
      const [tile] = deck.splice(tileIndex, 1);
      if (tile) tiles.push(tile);
    }
  }

  return tiles;
}

/**
 * Computes where a tile would sort into a player's rack.
 * Returns 0 if before all, 5 if after all, or the insertion position.
 */
function computeSortPosition(tile: Tile, rack: Tile[]): number {
  for (let i = 0; i < rack.length; i++) {
    if (tile.number < rack[i].number) {
      return i;
    }
  }
  return rack.length; // After all
}

/**
 * Gets the next active player in turn order (round-robin).
 */
function getNextActivePlayerId(players: Player[], currentPlayerId: string): string {
  const currentIndex = players.findIndex((p) => p.id === currentPlayerId);
  let nextIndex = (currentIndex + 1) % players.length;

  // Skip eliminated players
  while (players[nextIndex].status !== PlayerStatus.ACTIVE) {
    nextIndex = (nextIndex + 1) % players.length;
  }

  return players[nextIndex].id;
}

/** Returns a uniformly shuffled copy used for both board and turn order. */
function shufflePlayers(players: Player[]): Player[] {
  const shuffled = [...players];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function updateHumanBehaviorProfile(
  profile: HumanBehaviorProfile,
  turnNumber: number,
  isCorrect: boolean,
): HumanBehaviorProfile {
  const totalGuesses = profile.totalGuesses + 1;
  return {
    totalGuesses,
    correctGuesses: profile.correctGuesses + (isCorrect ? 1 : 0),
    averageTurnToGuess: (profile.averageTurnToGuess * profile.totalGuesses + turnNumber) / totalGuesses,
  };
}
