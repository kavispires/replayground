/** Shared candidate-rack analysis and information-gain scoring for all bots. */

import { getColorForTileNumber } from '../core/deck';
import type {
  AIContext,
  AIDecision,
  BotPersonality,
  DeductionMatrix,
  GuessReadiness,
  HumanBehaviorProfile,
  Tile,
} from '../types';
import { ActionType, BotPersonality as Personality } from '../types';
import { getDotCountForTileNumber } from './deduction';

const MAX_CANDIDATE_RACKS = 100_000;

type CandidateRack = number[];

interface ScoredDecision extends AIDecision {
  score: number;
}

/** Enumerates complete racks that satisfy slot possibilities and ascending order. */
export function enumerateCandidateRacks(
  matrix: DeductionMatrix,
  limit = MAX_CANDIDATE_RACKS,
): CandidateRack[] {
  const possibilities = Array.from({ length: 5 }, (_, slot) =>
    Array.from(matrix.get(slot) ?? []).sort((left, right) => left - right),
  );
  if (possibilities.some((slot) => slot.length === 0)) return [];

  const candidates: CandidateRack[] = [];
  const rack: number[] = [];

  const visit = (slot: number, previous: number) => {
    if (candidates.length >= limit) return;
    if (slot === possibilities.length) {
      candidates.push([...rack]);
      return;
    }

    for (const number of possibilities[slot]) {
      if (number <= previous) continue;
      rack.push(number);
      visit(slot + 1, number);
      rack.pop();
      if (candidates.length >= limit) return;
    }
  };

  visit(0, 0);
  return candidates;
}

/** Scores every legal question by its expected reduction in complete candidate racks. */
export function scoreAvailableActions(context: AIContext): ScoredDecision[] {
  const candidates = enumerateCandidateRacks(context.botMatrix);
  if (candidates.length === 0) return [];

  const decisions: ScoredDecision[] = [];
  for (const tile of context.centerPool) {
    decisions.push(scoreSort(tile, candidates));
    for (let slot = 0; slot < 5; slot += 1) {
      decisions.push(scoreCompare(tile, slot, candidates));
    }
  }

  return decisions.sort((left, right) => right.score - left.score);
}

/** Selects among strong actions while preserving each bot's personality. */
export function selectStrategicAction(context: AIContext, personality: BotPersonality): AIDecision {
  const scored = scoreAvailableActions(context)
    .map((decision) => ({
      ...decision,
      score: applyPersonalityBias(decision, personality),
    }))
    .sort((left, right) => right.score - left.score);

  if (scored.length === 0) return fallbackDecision(context.centerPool);

  const poolSize = personality === Personality.LOGICIAN ? 3 : personality === Personality.GAMBLER ? 5 : 7;
  const candidates = scored.slice(0, poolSize);
  const temperature =
    personality === Personality.LOGICIAN ? 0.08 : personality === Personality.GAMBLER ? 0.18 : 0.35;
  const selected = weightedChoice(candidates, temperature);

  return {
    actionType: selected.actionType,
    targetTile: selected.targetTile,
    targetSlot: selected.targetSlot,
    confidence: Math.min(1, selected.score),
    reasoning: selected.reasoning,
  };
}

/** Builds a personality-aware guess from the most likely remaining complete rack. */
export function evaluateGuessReadiness(
  matrix: DeductionMatrix,
  personality: BotPersonality,
  turnNumber = 1,
  humanProfile?: HumanBehaviorProfile,
): GuessReadiness {
  const candidates = enumerateCandidateRacks(matrix);
  const slotCertainties = getCandidateSlotCertainties(candidates);
  if (candidates.length === 0) {
    return { shouldGuess: false, certainty: 0, slotCertainties };
  }

  const bestRack = getModalRack(candidates);
  const exactRackConfidence =
    candidates.filter((rack) => rack.every((number, slot) => number === bestRack[slot])).length /
    candidates.length;
  const candidateLimit = getGuessCandidateLimit(personality, turnNumber, humanProfile);

  return {
    shouldGuess: candidates.length <= candidateLimit,
    certainty: exactRackConfidence,
    slotCertainties,
    guessedTiles: candidates.length <= candidateLimit ? bestRack.map(numberToGuessTile) : undefined,
  };
}

function scoreSort(tile: Tile, candidates: CandidateRack[]): ScoredDecision {
  const partitions = new Map<number, number>();
  for (const rack of candidates) {
    const position = rack.findIndex((number) => tile.number < number);
    const answer = position === -1 ? rack.length : position;
    partitions.set(answer, (partitions.get(answer) ?? 0) + 1);
  }

  const score = informationGain(partitions, candidates.length);
  return {
    actionType: ActionType.SORT,
    targetTile: tile,
    confidence: score,
    score,
    reasoning: `Expected information gain ${(score * 100).toFixed(0)}% from sorting tile ${tile.number}`,
  };
}

function scoreCompare(tile: Tile, slot: number, candidates: CandidateRack[]): ScoredDecision {
  const partitions = new Map<boolean, number>();
  for (const rack of candidates) {
    const sameDots = getDotCountForTileNumber(rack[slot]) === tile.dotCount;
    partitions.set(sameDots, (partitions.get(sameDots) ?? 0) + 1);
  }

  const score = informationGain(partitions, candidates.length);
  return {
    actionType: ActionType.COMPARE,
    targetTile: tile,
    targetSlot: slot,
    confidence: score,
    score,
    reasoning: `Expected information gain ${(score * 100).toFixed(0)}% from comparing tile ${tile.number} with slot ${slot + 1}`,
  };
}

function informationGain<T>(partitions: Map<T, number>, total: number): number {
  if (total <= 1) return 1;
  const expectedRemaining = Array.from(partitions.values()).reduce(
    (sum, count) => sum + (count * count) / total,
    0,
  );
  return 1 - expectedRemaining / total;
}

function applyPersonalityBias(decision: ScoredDecision, personality: BotPersonality): number {
  if (personality === Personality.LOGICIAN) {
    return decision.score * (decision.actionType === ActionType.SORT ? 1.04 : 1);
  }
  if (personality === Personality.GAMBLER) {
    return decision.score * (decision.actionType === ActionType.COMPARE ? 1.08 : 1);
  }

  const variation = 0.85 + Math.random() * 0.3;
  return decision.score * variation;
}

function weightedChoice(candidates: ScoredDecision[], temperature: number): ScoredDecision {
  if (candidates.length === 1 || Math.random() > temperature) return candidates[0];

  const total = candidates.reduce((sum, candidate) => sum + Math.max(candidate.score, 0.001), 0);
  let roll = Math.random() * total;
  for (const candidate of candidates) {
    roll -= Math.max(candidate.score, 0.001);
    if (roll <= 0) return candidate;
  }
  return candidates[candidates.length - 1];
}

function getGuessCandidateLimit(
  personality: BotPersonality,
  turnNumber: number,
  humanProfile?: HumanBehaviorProfile,
): number {
  const humanAccuracy = humanProfile?.totalGuesses
    ? humanProfile.correctGuesses / humanProfile.totalGuesses
    : 0;
  const pressureLead = humanAccuracy >= 0.75 ? 2 : humanAccuracy >= 0.4 ? 1 : 0;
  const humanPressure = Boolean(
    humanProfile?.totalGuesses && turnNumber >= Math.max(1, humanProfile.averageTurnToGuess - pressureLead),
  );

  if (personality === Personality.LOGICIAN) return humanPressure ? 2 : 1;
  if (personality === Personality.GAMBLER) {
    return 2 + (turnNumber >= 10 ? 1 : 0) + (humanPressure ? 1 : 0);
  }

  return 2 + Math.floor(Math.random() * (humanPressure ? 4 : 3));
}

function getCandidateSlotCertainties(candidates: CandidateRack[]): number[] {
  if (candidates.length === 0) return [0, 0, 0, 0, 0];

  return Array.from({ length: 5 }, (_, slot) => {
    const counts = new Map<number, number>();
    for (const rack of candidates) {
      counts.set(rack[slot], (counts.get(rack[slot]) ?? 0) + 1);
    }
    return Math.max(...counts.values()) / candidates.length;
  });
}

function getModalRack(candidates: CandidateRack[]): CandidateRack {
  const slotCounts = Array.from({ length: 5 }, (_, slot) => {
    const counts = new Map<number, number>();
    for (const rack of candidates) {
      counts.set(rack[slot], (counts.get(rack[slot]) ?? 0) + 1);
    }
    return counts;
  });

  return candidates.reduce((bestRack, rack) => {
    const rackScore = rack.reduce((sum, number, slot) => sum + (slotCounts[slot].get(number) ?? 0), 0);
    const bestScore = bestRack.reduce((sum, number, slot) => sum + (slotCounts[slot].get(number) ?? 0), 0);
    return rackScore > bestScore ? rack : bestRack;
  }, candidates[0]);
}

function numberToGuessTile(number: number): Tile {
  return {
    id: `guess-${number}`,
    number,
    color: getColorForTileNumber(number),
    dotCount: getDotCountForTileNumber(number),
  };
}

function fallbackDecision(centerPool: Tile[]): AIDecision {
  const targetTile = centerPool[0] ?? numberToGuessTile(1);
  return {
    actionType: ActionType.SORT,
    targetTile,
    confidence: 0,
    reasoning: 'No consistent candidate racks remain; using a safe fallback action',
  };
}
