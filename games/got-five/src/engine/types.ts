/**
 * Core type definitions for Got Five! game
 */

// ============================================================================
// Enums & Basic Types
// ============================================================================

/** Color of tiles (5 distinct colors in the game) */
export const Color = {
  RED: 'red',
  BLUE: 'blue',
  GREEN: 'green',
  YELLOW: 'yellow',
  PURPLE: 'purple',
} as const;
export type Color = (typeof Color)[keyof typeof Color];

/** Types of actions a player can take during their turn */
export const ActionType = {
  SORT: 'sort',
  COMPARE: 'compare',
} as const;
export type ActionType = (typeof ActionType)[keyof typeof ActionType];

/** AI personality types */
export const BotPersonality = {
  LOGICIAN: 'logician',
  GAMBLER: 'gambler',
  WILDCARD: 'wildcard',
} as const;
export type BotPersonality = (typeof BotPersonality)[keyof typeof BotPersonality];

/** Game phases */
export const GamePhase = {
  SETUP: 'setup',
  PLAYING: 'playing',
  PLAYER_ELIMINATED: 'player_eliminated',
  ROUND_END: 'round_end',
} as const;
export type GamePhase = (typeof GamePhase)[keyof typeof GamePhase];

/** Player status within a round */
export const PlayerStatus = {
  ACTIVE: 'active',
  ELIMINATED: 'eliminated',
  WINNER: 'winner',
} as const;
export type PlayerStatus = (typeof PlayerStatus)[keyof typeof PlayerStatus];

// ============================================================================
// Tile & Deck
// ============================================================================

/**
 * Represents a single tile in the game.
 * Each tile has a number (1-60), color, and dot count (1-3).
 */
export interface Tile {
  id: string; // Unique identifier (e.g., "tile-1-red" or "tile_42")
  number: number; // 1-60
  color: Color;
  dotCount: 1 | 2 | 3;
}

// ============================================================================
// Deduction Matrix
// ============================================================================

/**
 * DeductionMatrix[slot][tileNumber] = true if that tile is still possible in that slot.
 * Indexed as: matrix[slot (0-4)][tileNumber (1-60)]
 * We use a sparse representation: Map<slot, Set<possibleTileNumbers>>
 */
export type DeductionMatrix = Map<number, Set<number>>;

export const TurnStage = {
  REVEAL: 'reveal',
  ACTION: 'action',
} as const;
export type TurnStage = (typeof TurnStage)[keyof typeof TurnStage];

// ============================================================================
// Player
// ============================================================================

/**
 * Represents a player in the game.
 * Humans can see the deduction matrix; bots compute it internally.
 */
export interface Player {
  id: string; // Unique player ID
  name: string; // Player display name
  isBot: boolean; // Is this an AI opponent?
  personality?: BotPersonality; // Only set if isBot === true
  rack: Tile[]; // Player's 5 tiles (kept sorted by number for Sort logic)
  deductionMatrix: DeductionMatrix; // 5 slots × 60 possible tiles
  status: PlayerStatus; // ACTIVE, ELIMINATED, or WINNER
  guessedTiles?: Tile[]; // Their guess if they've declared "Got Five!"
}

// ============================================================================
// Turn & Action
// ============================================================================

/**
 * Represents a single turn action.
 * The player asks about a face-up tile in the center pool.
 */
export interface TurnAction {
  playerId: string; // Who is asking
  actionType: ActionType; // SORT or COMPARE
  targetTile: Tile; // The face-up tile being asked about
  targetSlot?: number; // For COMPARE: which slot on the questioned player's rack (0-4)
}

/**
 * Represents the answer to a turn action.
 */
export interface TurnAnswer {
  respondentId: string; // Who answered
  actionType: ActionType;
  targetTile: Tile;
  sortPosition?: number; // For SORT: where the tile slots (0-5, meaning before slot 0, after slot 4, etc.)
  sameDotCount?: boolean; // For COMPARE: true/false if same dot count
  timestamp: number; // When this answer was given
}

/**
 * Represents a full turn (question + answer + resulting deduction updates).
 */
export interface Turn {
  roundId: string;
  turnNumber: number;
  revealedTile?: Tile;
  centerPoolAfterReveal?: Tile[];
  action: TurnAction;
  answer: TurnAnswer;
  summary?: string;
  deductionsApplied: {
    playerId: string; // Which player's matrix was updated
    eliminated: { slot: number; tileNumber: number }[]; // Tiles removed as impossible
  }[];
}

/**
 * Represents a guess attempt.
 */
export interface Guess {
  playerId: string;
  guessedTiles: Tile[]; // 5 tiles guessed to be on their rack
  isCorrect: boolean;
  timestamp: number;
  summary?: string;
}

/** Lightweight, local-only model of how quickly and accurately the human guesses. */
export interface HumanBehaviorProfile {
  totalGuesses: number;
  correctGuesses: number;
  averageTurnToGuess: number;
}

// ============================================================================
// Game State
// ============================================================================

/**
 * Represents the entire game state at any moment.
 * Managed by Zustand store.
 */
export interface GameState {
  gameId: string; // Unique ID for this game session
  players: Player[]; // Four players in randomized turn and board order
  currentRound: Round;
  deck: Tile[]; // Unrevealed tiles
  centerPool: Tile[]; // Face-up tiles in the center
  pendingRevealedTile?: Tile; // Tile drawn for the current in-progress turn
  pendingCenterPoolAfterReveal?: Tile[]; // Pool snapshot before the current action
  humanBehaviorProfile: HumanBehaviorProfile;
  currentTurnNumber: number; // Which turn in the round
  currentPlayerId: string; // Whose turn it is
  turnStage: TurnStage; // Must reveal before selecting an action
  gamePhase: GamePhase; // Current phase
  roundHistory: Round[]; // Previous completed rounds
}

/**
 * Represents a single round of play.
 */
export interface Round {
  id: string;
  roundNumber: number;
  startTime: number;
  endTime?: number;
  players: Player[]; // Snapshot of players at round start
  turns: Turn[]; // All turns in this round
  guesses: Guess[]; // All guesses in this round
  winner?: {
    playerId: string;
    playerName: string;
    finalGuess: Tile[];
  };
  eliminatedPlayers: {
    playerId: string;
    playerName: string;
    reason: 'incorrect_guess'; // Could extend to 'timeout', etc.
    onTurnNumber: number;
  }[];
}

// ============================================================================
// Store Actions & Interfaces
// ============================================================================

/**
 * Interface for the Zustand store actions.
 * These are the core game operations.
 */
export interface GameStoreActions {
  // Game initialization
  initGame: () => void;
  resetGame: () => void;
  updateHumanDeductionMatrix: (matrix: DeductionMatrix) => void;

  // Turn management
  revealTile: () => void;
  playBotTurn: () => void;
  submitAction: (playerId: string, actionType: ActionType, targetTile: Tile, targetSlot?: number) => void;
  submitGuess: (playerId: string, guessedTiles: Tile[]) => void;

  // State accessors
  getPlayerRack: (playerId: string) => Tile[];
  getOpponentRacks: (playerId: string) => Map<string, Tile[]>;
  getHumanDeductionMatrix: () => DeductionMatrix;
  getPlayer: (playerId: string) => Player | undefined;
  getCurrentPlayer: () => Player | undefined;
  getRoundStatus: () => {
    activePlayers: number;
    eliminatedPlayers: number;
    winner?: Player;
  };
}

/**
 * Full Zustand store type.
 */
export interface GameStore extends GameState, GameStoreActions {}

// ============================================================================
// AI-Specific Interfaces
// ============================================================================

/**
 * Information provided to AI to make a decision.
 */
export interface AIContext {
  botMatrix: DeductionMatrix; // Bot's own deduction matrix
  centerPool: Tile[]; // Available tiles to ask about
  opponentRacks: Map<string, Tile[]>; // Visible tiles from other players
  opponentMatrices: Map<string, DeductionMatrix>; // Known opponent matrices (for meta-reasoning)
  turnNumber: number;
  humanBehaviorProfile: HumanBehaviorProfile;
}

/**
 * Decision made by an AI bot.
 */
export interface AIDecision {
  actionType: ActionType;
  targetTile: Tile;
  targetSlot?: number; // For COMPARE
  confidence: number; // 0-1 confidence in this decision
  reasoning: string; // Debug/log info
}

/**
 * Bot's evaluation of guess readiness.
 */
export interface GuessReadiness {
  shouldGuess: boolean;
  certainty: number; // 0-1 overall certainty across all slots
  slotCertainties: number[]; // Certainty per slot
  guessedTiles?: Tile[]; // If shouldGuess, what to guess
}
