export type Digit = 1 | 2 | 3 | 4 | 5;
/** [Blue ▲, Yellow ■, Purple ●] */
export type Code = readonly [Digit, Digit, Digit];
export type ColorIndex = 0 | 1 | 2;
export type VerifierLabel = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export type Difficulty = 'easy' | 'standard' | 'hard';
export type GameMode = 'classic' | 'extreme' | 'nightmare';
export type Handicap = 0 | 1 | 2;
export type VerifierCount = 4 | 5 | 6;

export type NoteMark = 'neutral' | 'eliminated' | 'confirmed';

export interface Criterion {
  id: string;
  shortLabel: string;
  description: string;
  test: (code: Code) => boolean;
}

export interface CriteriaCard {
  id: number;
  tier: 'standard' | 'advanced';
  title: string;
  mutuallyExclusive: boolean;
  criteria: readonly Criterion[];
}

export interface ActiveVerifier {
  label: VerifierLabel;
  /** Length 1 in Classic/Nightmare, 2 in Extreme. */
  cardIds: readonly number[];
  /** Hidden from the UI until the game ends. */
  activeCriterionId: string;
}

export interface ParScore {
  rounds: number;
  questions: number;
}

export interface Puzzle {
  seed: string;
  mode: GameMode;
  difficulty: Difficulty;
  verifierCount: VerifierCount;
  /** Hidden from the UI until the game ends. */
  solution: Code;
  verifiers: readonly ActiveVerifier[];
  /** Nightmare only: the verifiers' cards in a shuffled order unrelated to their labels. */
  shuffledCardIds?: readonly number[];
  par?: ParScore;
}

export interface QuestionRecord {
  verifier: VerifierLabel;
  passed: boolean;
}

export interface RoundRecord {
  roundNumber: number;
  proposal: Code;
  questions: readonly QuestionRecord[];
  handicapSlots: number;
}

export interface NoteSheetState {
  /** digitEliminated[color][digit - 1] */
  digitEliminated: readonly (readonly boolean[])[];
  /** `${label}:${criterionId}`, or `card:${cardId}:${criterionId}` in Nightmare. */
  criterionMarks: Readonly<Record<string, NoteMark>>;
  freeformNotes: string;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface GameState {
  puzzle: Puzzle;
  handicap: Handicap;
  autoAssist: boolean;
  status: GameStatus;
  rounds: readonly RoundRecord[];
  currentProposal: Code;
  currentRoundQuestions: readonly QuestionRecord[];
  finalGuess: Code | null;
  notes: NoteSheetState;
}
