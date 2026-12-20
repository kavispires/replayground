import { describe, expect, it } from 'vitest';
import { getCard, getCriterion } from '../engine/cards';
import { ALL_CODES } from '../engine/codes';
import { generatePuzzle } from '../engine/generator';
import type { Code, GameState, Puzzle } from '../engine/types';
import {
  createGame,
  criterionMarkKey,
  type GameAction,
  gameReducer,
  isProposalLocked,
  questionsLeft,
} from './gameReducer';

const play = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const classic = generatePuzzle({
  seed: 'reducer',
  difficulty: 'standard',
  mode: 'classic',
  verifierCount: 4,
});
const wrong = (puzzle: Puzzle): Code =>
  ALL_CODES.find((code) => code.join() !== puzzle.solution.join()) as Code;

describe('game reducer', () => {
  it('locks the proposal after the first question until the round ends', () => {
    let state = play(createGame(classic), { type: 'SET_PROPOSAL_DIGIT', color: 0, digit: 4 });
    expect(state.currentProposal).toEqual([4, 1, 1]);
    state = play(
      state,
      { type: 'ASK_VERIFIER', label: 'A' },
      { type: 'SET_PROPOSAL_DIGIT', color: 1, digit: 5 },
    );
    expect(isProposalLocked(state)).toBe(true);
    expect(state.currentProposal).toEqual([4, 1, 1]);
    state = play(state, { type: 'END_ROUND' }, { type: 'SET_PROPOSAL_DIGIT', color: 1, digit: 5 });
    expect(state.currentProposal).toEqual([4, 5, 1]);
    expect(state.rounds).toHaveLength(1);
  });

  it('answers with the hidden criterion, not the solution', () => {
    const state = play(createGame(classic), { type: 'ASK_VERIFIER', label: 'B' });
    const expected = getCriterion(classic.verifiers[1].activeCriterionId).test([1, 1, 1]);
    expect(state.currentRoundQuestions).toEqual([{ verifier: 'B', passed: expected }]);
  });

  it('caps questions at three per round, without repeats, counting the round-one handicap', () => {
    let state = play(
      createGame(classic),
      ...(['A', 'A', 'B', 'C', 'D'] as const).map((label) => ({ type: 'ASK_VERIFIER', label }) as GameAction),
    );
    expect(state.currentRoundQuestions.map((q) => q.verifier)).toEqual(['A', 'B', 'C']);
    expect(questionsLeft(state)).toBe(0);

    state = play(
      createGame(classic, 2),
      { type: 'ASK_VERIFIER', label: 'A' },
      { type: 'ASK_VERIFIER', label: 'B' },
    );
    expect(state.currentRoundQuestions).toHaveLength(1);
    state = play(state, { type: 'END_ROUND' }, { type: 'ASK_VERIFIER', label: 'A' });
    expect(state.rounds[0].handicapSlots).toBe(2);
    expect(questionsLeft(state)).toBe(2);
  });

  it('only ends an empty round when forced', () => {
    expect(play(createGame(classic), { type: 'END_ROUND' }).rounds).toHaveLength(0);
    expect(play(createGame(classic), { type: 'END_ROUND', force: true }).rounds).toHaveLength(1);
  });

  it('wins with the solution and loses instantly on a wrong guess', () => {
    const won = play(
      createGame(classic),
      { type: 'ASK_VERIFIER', label: 'A' },
      { type: 'SUBMIT_GUESS', guess: classic.solution },
    );
    expect(won.status).toBe('won');
    expect(won.rounds).toHaveLength(1);
    const lost = play(createGame(classic), { type: 'SUBMIT_GUESS', guess: wrong(classic) });
    expect(lost.status).toBe('lost');
    expect(play(lost, { type: 'ASK_VERIFIER', label: 'A' })).toBe(lost);
  });

  it('auto-assist eliminates exactly the criteria that disagree, even on overlapping cards', () => {
    const puzzle: Puzzle = {
      ...classic,
      verifiers: [{ label: 'A', cardIds: [26], activeCriterionId: 'c26_b' }, ...classic.verifiers.slice(1)],
    };
    const state = play(
      createGame(puzzle),
      { type: 'TOGGLE_AUTO_ASSIST' },
      { type: 'SET_PROPOSAL_DIGIT', color: 2, digit: 5 },
      { type: 'ASK_VERIFIER', label: 'A' },
    );
    // Proposal 115 passes ▲ < 3; ■ < 3 also passes it so it must stay open, ● < 3 fails and is eliminated.
    expect(state.currentRoundQuestions[0].passed).toBe(true);
    expect(state.notes.criterionMarks[criterionMarkKey('A', 'c26_b')]).toBeUndefined();
    expect(state.notes.criterionMarks[criterionMarkKey('A', 'c26_y')]).toBeUndefined();
    expect(state.notes.criterionMarks[criterionMarkKey('A', 'c26_p')]).toBe('eliminated');
  });

  it('applies past answers when auto-assist is turned on, and never assists in Nightmare', () => {
    const asked = play(createGame(classic), { type: 'ASK_VERIFIER', label: 'A' });
    const marks = play(asked, { type: 'TOGGLE_AUTO_ASSIST' }).notes.criterionMarks;
    const card = getCard(classic.verifiers[0].cardIds[0]);
    expect(card.criteria.some((c) => marks[criterionMarkKey('A', c.id)] === 'eliminated')).toBe(true);

    const nightmare = generatePuzzle({ seed: 'reducer', difficulty: 'standard', mode: 'nightmare' });
    const state = play(createGame(nightmare, 0, true), { type: 'ASK_VERIFIER', label: 'A' });
    expect(state.notes.criterionMarks).toEqual({});
  });

  it('cycles notes and ignores stale par results', () => {
    let state = play(createGame(classic), { type: 'CYCLE_CRITERION_MARK', key: 'x' });
    expect(state.notes.criterionMarks.x).toBe('eliminated');
    state = play(
      state,
      { type: 'CYCLE_CRITERION_MARK', key: 'x' },
      { type: 'TOGGLE_DIGIT_ELIMINATED', color: 1, digit: 3 },
    );
    expect(state.notes.criterionMarks.x).toBe('confirmed');
    expect(state.notes.digitEliminated[1][2]).toBe(true);
    expect(
      play(state, { type: 'SET_PAR', seed: 'other', par: { rounds: 1, questions: 1 } }).puzzle.par,
    ).toBeUndefined();
    expect(
      play(state, { type: 'SET_PAR', seed: classic.seed, par: { rounds: 2, questions: 5 } }).puzzle.par,
    ).toEqual({
      rounds: 2,
      questions: 5,
    });
  });
});
