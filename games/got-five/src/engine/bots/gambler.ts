/** Aggressive AI: favors high-value compares and accepts calculated guess risk. */

import type { AIContext, AIDecision, DeductionMatrix, GuessReadiness, HumanBehaviorProfile } from '../types';
import { BotPersonality } from '../types';
import { evaluateGuessReadiness, selectStrategicAction } from './strategy';

export function gamblerSelectAction(context: AIContext): AIDecision {
  return selectStrategicAction(context, BotPersonality.GAMBLER);
}

export function gamblerShouldGuess(
  matrix: DeductionMatrix,
  turnNumber = 1,
  humanProfile?: HumanBehaviorProfile,
): GuessReadiness {
  return evaluateGuessReadiness(matrix, BotPersonality.GAMBLER, turnNumber, humanProfile);
}
