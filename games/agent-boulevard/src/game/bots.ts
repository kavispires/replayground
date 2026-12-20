import { distanceToTarget, resolveOffer } from './engine';
import { type Observation, unseenCards } from './observations';
import { random } from './random';
import {
  type Action,
  type CardDefinition,
  type Difficulty,
  definition,
  type GameState,
  type Offer,
  otherPlayer,
  type PlayerId,
} from './types';

const OFFER_RANK_WEIGHTS: Record<Difficulty, readonly number[]> = {
  Easy: [35, 30, 20, 10, 5],
  Medium: [5, 25, 35, 25, 10],
  Hard: [2, 8, 20, 30, 40],
};
const BETTER_DRAFT_CHANCE: Record<Difficulty, number> = {
  Easy: 0.3,
  Medium: 0.65,
  Hard: 0.85,
};

function hypothetical(observation: Observation): GameState {
  return {
    seed: 'hypothesis',
    rng: 0,
    turn: observation.turn,
    deck: [],
    discard: [],
    players: {
      HUMAN: { ...structuredClone(observation.players.HUMAN), hand: [] },
      BOT: { ...structuredClone(observation.players.BOT), hand: [] },
    },
    activePlayer: observation.activePlayer,
    phase: { kind: 'offer' },
    outcome: null,
    history: [],
  };
}

export function evaluateCardFor(card: CardDefinition, observation: Observation, id: PlayerId): number {
  const player = observation.players[id];
  const count = player.recruited.filter((copy) => copy.cardId === card.id).length;
  const tier = Math.min(count, 2);
  const value = card.values[tier];
  if (value === 'WIN') return 1000;
  if (value === 'LOSE') return -1000;
  if (distanceToTarget(observation, id) - value <= 0) return 1000;
  if (distanceToTarget(observation, otherPlayer(id)) + value <= 0) return -1000;
  const next = card.values[Math.min(tier + 1, 2)];
  return value * 10 + (next === 'WIN' ? 25 : next === 'LOSE' ? -25 : next >= 3 ? 10 : 0);
}

function hiddenPool(
  observation: Observation,
  difficulty: Difficulty,
  visibleId: string,
  includeOwnHand = false,
): CardDefinition[] {
  const candidates =
    difficulty === 'Hard'
      ? unseenCards(observation, includeOwnHand)
      : observation.catalog.filter((card) => card.quantity > 0);
  const pool = candidates.filter((card) => card.id !== visibleId);
  if (!pool.length) throw new Error('No eligible unseen cards for a differently named hidden offer.');
  return pool;
}

export function expectedHiddenScore(
  observation: Observation,
  id: PlayerId,
  excludedId: string,
  includeOwnHand = false,
  difficulty: Difficulty = 'Hard',
): number {
  const pool = hiddenPool(observation, difficulty, excludedId, includeOwnHand);
  return pool.reduce((sum, card) => sum + evaluateCardFor(card, observation, id), 0) / pool.length - 5;
}

function scenarioScore(state: GameState, observation: Observation): number {
  if (state.outcome) {
    return state.outcome.winner === observation.viewer ? 10000 : -10000;
  }
  const opponent = otherPlayer(observation.viewer);
  const before = distanceToTarget(observation, observation.viewer);
  const after = distanceToTarget(state, observation.viewer);
  const potential = (id: PlayerId) =>
    observation.catalog.reduce((sum, card) => {
      const beforeCount = observation.players[id].recruited.filter((copy) => copy.cardId === card.id).length;
      const afterCount = state.players[id].recruited.filter((copy) => copy.cardId === card.id).length;
      if (beforeCount === afterCount) return sum;
      const next = card.values[Math.min(afterCount, 2)];
      return sum + (next === 'WIN' ? 25 : next === 'LOSE' ? -25 : next >= 3 ? 10 : 0);
    }, 0);
  return (before - after) * 10 + potential(observation.viewer) - potential(opponent);
}

function evaluateScenario(observation: Observation, offer: Offer, choice: 'up' | 'down'): number {
  const state = hypothetical(observation);
  resolveOffer(state, observation.catalog, offer, choice);
  return scenarioScore(state, observation);
}

function softChoice(up: number, down: number): number {
  return 1 / (1 + Math.exp(Math.max(-30, Math.min(30, (down - up) / 15))));
}

export function chooseAction(
  observation: Observation,
  difficulty: Difficulty,
  rng: number,
): { action: Action; rng: number } {
  let cursor = rng;
  const sample = () => {
    const draw = random(cursor);
    cursor = draw.rng;
    return draw.value;
  };
  const viewer = observation.viewer;
  if (observation.phase === 'draft') {
    if (!observation.faceUp) throw new Error('A draft observation requires the visible card.');
    const pool = hiddenPool(observation, difficulty, observation.faceUp.cardId);
    const scores = { up: 0, down: 0 };
    for (let i = 0; i < 5; i++) {
      const candidate = pool[Math.floor(sample() * pool.length)];
      const offer = {
        up: observation.faceUp,
        down: { uid: `hypothesis:${i}`, cardId: candidate.id },
      };
      for (const choice of ['up', 'down'] as const) {
        scores[choice] += evaluateScenario(observation, offer, choice);
      }
    }
    const best = scores.up >= scores.down ? 'up' : 'down';
    const worst = best === 'up' ? 'down' : 'up';
    const chance = scores.up === scores.down ? 0.5 : BETTER_DRAFT_CHANCE[difficulty];
    return {
      action: { type: 'draft', player: viewer, choice: sample() < chance ? best : worst },
      rng: cursor,
    };
  }

  const offers: Offer[] = [];
  const pairs = new Set<string>();
  for (const up of observation.hand) {
    for (const down of observation.hand) {
      if (up.cardId === down.cardId) continue;
      const pair = JSON.stringify([up.cardId, down.cardId]);
      if (pairs.has(pair)) continue;
      pairs.add(pair);
      offers.push({ up, down });
    }
  }
  if (!offers.length) throw new Error('Bot has no legal differently named offer.');
  // Sample without replacement; duplicate physical copies do not add equivalent options.
  const count = Math.min(5, offers.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(sample() * (offers.length - i));
    [offers[i], offers[j]] = [offers[j], offers[i]];
  }
  const opponent = otherPlayer(viewer);
  const ranked = offers.slice(0, count).map((offer) => {
    const upValue = evaluateCardFor(definition(observation.catalog, offer.up), observation, opponent);
    // Model the opponent's public knowledge, not knowledge of our concealed hand.
    const downValue = expectedHiddenScore(
      { ...observation, faceUp: offer.up },
      opponent,
      offer.up.cardId,
      true,
      difficulty,
    );
    const probabilityUp = softChoice(upValue, downValue);
    return {
      offer,
      score:
        probabilityUp * evaluateScenario(observation, offer, 'up') +
        (1 - probabilityUp) * evaluateScenario(observation, offer, 'down'),
      tieBreak: sample(),
    };
  });
  ranked.sort((a, b) => a.score - b.score || a.tieBreak - b.tieBreak);
  // Spread the five-rank preference across fewer options when the hand has duplicates.
  const weights = ranked.map(
    (_, index) =>
      OFFER_RANK_WEIGHTS[difficulty][ranked.length === 1 ? 2 : Math.round((index * 4) / (ranked.length - 1))],
  );
  let roll = sample() * weights.reduce((sum, weight) => sum + weight, 0);
  let selected = ranked[ranked.length - 1];
  for (const [index, weight] of weights.entries()) {
    roll -= weight;
    if (roll < 0) {
      selected = ranked[index];
      break;
    }
  }
  return {
    action: {
      type: 'offer',
      player: viewer,
      upUid: selected.offer.up.uid,
      downUid: selected.offer.down.uid,
    },
    rng: cursor,
  };
}
