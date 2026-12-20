/** Methodical AI: strongly favors the highest-information action and exact guesses. */

import type { AIContext, AIDecision, DeductionMatrix, GuessReadiness, HumanBehaviorProfile } from '../types';
import { BotPersonality } from '../types';
import { evaluateGuessReadiness, selectStrategicAction } from './strategy';

export function logicianSelectAction(context: AIContext): AIDecision {
  return selectStrategicAction(context, BotPersonality.LOGICIAN);
}

export function logicianShouldGuess(
  matrix: DeductionMatrix,
  turnNumber = 1,
  humanProfile?: HumanBehaviorProfile,
): GuessReadiness {
  return evaluateGuessReadiness(matrix, BotPersonality.LOGICIAN, turnNumber, humanProfile);
}
