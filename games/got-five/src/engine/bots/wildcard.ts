/** Unpredictable AI: varies among several strong actions and takes earlier risks. */

import type { AIContext, AIDecision, DeductionMatrix, GuessReadiness, HumanBehaviorProfile } from '../types';
import { BotPersonality } from '../types';
import { evaluateGuessReadiness, selectStrategicAction } from './strategy';

export function wildcardSelectAction(context: AIContext): AIDecision {
  return selectStrategicAction(context, BotPersonality.WILDCARD);
}

export function wildcardShouldGuess(
  matrix: DeductionMatrix,
  turnNumber = 1,
  humanProfile?: HumanBehaviorProfile,
): GuessReadiness {
  return evaluateGuessReadiness(matrix, BotPersonality.WILDCARD, turnNumber, humanProfile);
}
