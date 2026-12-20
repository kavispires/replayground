import { getCard, getCriterion } from '../engine/cards';
import { codesEqual } from '../engine/codes';
import type {
  Code,
  ColorIndex,
  Digit,
  GameState,
  Handicap,
  NoteMark,
  NoteSheetState,
  ParScore,
  Puzzle,
  QuestionRecord,
  RoundRecord,
  VerifierLabel,
} from '../engine/types';

export const MAX_QUESTIONS_PER_ROUND = 3;

export type GameAction =
  | { type: 'SET_PROPOSAL_DIGIT'; color: ColorIndex; digit: Digit }
  | { type: 'ASK_VERIFIER'; label: VerifierLabel }
  | { type: 'END_ROUND'; force?: boolean }
  | { type: 'SUBMIT_GUESS'; guess: Code }
  | { type: 'CYCLE_CRITERION_MARK'; key: string }
  | { type: 'TOGGLE_DIGIT_ELIMINATED'; color: ColorIndex; digit: Digit }
  | { type: 'TOGGLE_AUTO_ASSIST' }
  | { type: 'SET_FREEFORM_NOTES'; text: string }
  | { type: 'SET_PAR'; seed: string; par: ParScore }
  | { type: 'START_NEW_GAME'; puzzle: Puzzle; handicap: Handicap };

const emptyNotes = (): NoteSheetState => ({
  digitEliminated: [0, 1, 2].map(() => [false, false, false, false, false]),
  criterionMarks: {},
  freeformNotes: '',
});

export function createGame(puzzle: Puzzle, handicap: Handicap = 0, autoAssist = false): GameState {
  return {
    puzzle,
    handicap,
    autoAssist,
    status: 'playing',
    rounds: [],
    currentProposal: [1, 1, 1],
    currentRoundQuestions: [],
    finalGuess: null,
    notes: emptyNotes(),
  };
}

export const roundNumber = (state: GameState): number => state.rounds.length + 1;
export const handicapSlots = (state: GameState): number => (state.rounds.length === 0 ? state.handicap : 0);
export const questionsLeft = (state: GameState): number =>
  MAX_QUESTIONS_PER_ROUND - handicapSlots(state) - state.currentRoundQuestions.length;
export const isProposalLocked = (state: GameState): boolean => state.currentRoundQuestions.length > 0;
export const totalQuestions = (state: GameState): number =>
  state.rounds.reduce((sum, round) => sum + round.questions.length, 0) + state.currentRoundQuestions.length;

export const criterionMarkKey = (label: VerifierLabel, criterionId: string): string =>
  `${label}:${criterionId}`;
export const nightmareMarkKey = (cardId: number, criterionId: string): string =>
  `card:${cardId}:${criterionId}`;

const NEXT_MARK: Record<NoteMark, NoteMark> = {
  neutral: 'eliminated',
  eliminated: 'confirmed',
  confirmed: 'neutral',
};

function verifierOf(puzzle: Puzzle, label: VerifierLabel) {
  return puzzle.verifiers.find((verifier) => verifier.label === label);
}

/**
 * Auto-assist: a PASS eliminates every criterion that fails the proposal, a FAIL eliminates every criterion
 * that passes it. Overlapping criteria are never eliminated just because another one passed.
 */
function assistMarks(
  puzzle: Puzzle,
  marks: Readonly<Record<string, NoteMark>>,
  proposal: Code,
  question: QuestionRecord,
): Record<string, NoteMark> {
  const verifier = verifierOf(puzzle, question.verifier);
  if (!verifier || puzzle.mode === 'nightmare') return { ...marks };
  const next = { ...marks };
  const criteria = verifier.cardIds.flatMap((id) => getCard(id).criteria);
  for (const criterion of criteria) {
    if (criterion.test(proposal) !== question.passed)
      next[criterionMarkKey(verifier.label, criterion.id)] = 'eliminated';
  }
  const remaining = criteria.filter((c) => next[criterionMarkKey(verifier.label, c.id)] !== 'eliminated');
  if (remaining.length === 1) next[criterionMarkKey(verifier.label, remaining[0].id)] = 'confirmed';
  return next;
}

function replayAssist(state: GameState): Record<string, NoteMark> {
  const history = [
    ...state.rounds,
    { proposal: state.currentProposal, questions: state.currentRoundQuestions } as Pick<
      RoundRecord,
      'proposal' | 'questions'
    >,
  ];
  return history.reduce(
    (marks, round) =>
      round.questions.reduce(
        (acc, question) => assistMarks(state.puzzle, acc, round.proposal, question),
        marks,
      ),
    state.notes.criterionMarks,
  );
}

function commitRound(state: GameState): readonly RoundRecord[] {
  return [
    ...state.rounds,
    {
      roundNumber: roundNumber(state),
      proposal: state.currentProposal,
      questions: state.currentRoundQuestions,
      handicapSlots: handicapSlots(state),
    },
  ];
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_NEW_GAME':
      return createGame(action.puzzle, action.handicap, state.autoAssist);
    case 'TOGGLE_AUTO_ASSIST': {
      const autoAssist = !state.autoAssist;
      const toggled = { ...state, autoAssist };
      return autoAssist
        ? { ...toggled, notes: { ...state.notes, criterionMarks: replayAssist(state) } }
        : toggled;
    }
    case 'CYCLE_CRITERION_MARK': {
      const current = state.notes.criterionMarks[action.key] ?? 'neutral';
      return {
        ...state,
        notes: {
          ...state.notes,
          criterionMarks: { ...state.notes.criterionMarks, [action.key]: NEXT_MARK[current] },
        },
      };
    }
    case 'TOGGLE_DIGIT_ELIMINATED': {
      const digitEliminated = state.notes.digitEliminated.map((row, color) =>
        color === action.color
          ? row.map((value, index) => (index === action.digit - 1 ? !value : value))
          : row,
      );
      return { ...state, notes: { ...state.notes, digitEliminated } };
    }
    case 'SET_FREEFORM_NOTES':
      return { ...state, notes: { ...state.notes, freeformNotes: action.text } };
    case 'SET_PAR':
      return action.seed === state.puzzle.seed && !state.puzzle.par
        ? { ...state, puzzle: { ...state.puzzle, par: action.par } }
        : state;
    default:
      break;
  }

  if (state.status !== 'playing') return state;

  switch (action.type) {
    case 'SET_PROPOSAL_DIGIT': {
      if (isProposalLocked(state)) return state;
      const proposal = [...state.currentProposal] as [Digit, Digit, Digit];
      proposal[action.color] = action.digit;
      return { ...state, currentProposal: proposal };
    }
    case 'ASK_VERIFIER': {
      const verifier = verifierOf(state.puzzle, action.label);
      if (!verifier || questionsLeft(state) <= 0) return state;
      if (state.currentRoundQuestions.some((question) => question.verifier === action.label)) return state;
      const question: QuestionRecord = {
        verifier: action.label,
        passed: getCriterion(verifier.activeCriterionId).test(state.currentProposal),
      };
      return {
        ...state,
        currentRoundQuestions: [...state.currentRoundQuestions, question],
        notes: state.autoAssist
          ? {
              ...state.notes,
              criterionMarks: assistMarks(
                state.puzzle,
                state.notes.criterionMarks,
                state.currentProposal,
                question,
              ),
            }
          : state.notes,
      };
    }
    case 'END_ROUND':
      if (state.currentRoundQuestions.length === 0 && !action.force) return state;
      return { ...state, rounds: commitRound(state), currentRoundQuestions: [] };
    case 'SUBMIT_GUESS':
      return {
        ...state,
        rounds: state.currentRoundQuestions.length > 0 ? commitRound(state) : state.rounds,
        currentRoundQuestions: [],
        finalGuess: action.guess,
        status: codesEqual(action.guess, state.puzzle.solution) ? 'won' : 'lost',
      };
    default:
      return state;
  }
}

/** Rounds used for scoring: committed rounds, or 1 if the guess came before any round was committed. */
export const scoredRounds = (state: GameState): number => Math.max(1, state.rounds.length);
