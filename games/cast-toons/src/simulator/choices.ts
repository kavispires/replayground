import { definition } from '../data/seasons';
import { calculateFame } from '../engine/fameCalculator';
import { canSwap, cellAt, locate, swapSlots } from '../engine/helpers';
import type { GameState } from '../engine/types';
import { boardFame, deckEV, ev } from './evaluation';
import { apply, cardById, copy, owned, royaltyChoice } from './world';

function cardScores(state: GameState) {
  return calculateFame(state.spotlightDie === null ? { ...state, spotlightDie: 3 } : state);
}
function projected(state: GameState, ids: string[], depth: number) {
  const sample = copy(state);
  apply(sample, { type: 'CHOOSE', ids });
  for (let steps = 0; steps < 1000; steps++) {
    if (sample.choice) {
      if (depth >= 2 || sample.choice.kind === 'rearrange') return sample;
      apply(sample, { type: 'CHOOSE', ids: choose(sample, depth + 1) });
    } else if (
      sample.automatic.length ||
      sample.revealedCardId ||
      sample.triggers.length ||
      sample.resumeAfterRefill ||
      sample.marketRefreshIds.length
    )
      apply(sample, { type: 'STEP' });
    else return sample;
  }
  throw new Error('Choice projection exceeded its effect budget.');
}
function best<T>(values: T[], score: (value: T) => number) {
  if (!values.length) throw new Error('Cannot choose from an empty mandatory choice.');
  return values
    .map((value, index) => ({ value, score: score(value), index }))
    .sort((a, b) => b.score - a.score || a.index - b.index)[0];
}
function improvingSubset(state: GameState, candidates: string[], max: number, depth: number) {
  const result: string[] = [];
  let score = boardFame(state);
  while (result.length < max) {
    const remaining = candidates.filter((id) => !result.includes(id));
    if (!remaining.length) break;
    const next = best(remaining, (id) => boardFame(projected(state, [...result, id], depth)));
    if (next.score <= score + 0.000001) break;
    result.push(next.value);
    score = next.score;
  }
  return result;
}
function arrangement(state: GameState, sourceId: string) {
  const source = locate(state, sourceId);
  if (!source) throw new Error('Missing rearrangement source.');
  const sample = copy(state);
  for (let row = -1; row < 2; row++) for (let col = 0; col < 3; col++) cellAt(sample, row, col);
  const destinations = sample.grid
    .filter((cell) => {
      const origin = locate(sample, sourceId);
      return origin && canSwap(origin, cell);
    })
    .map((cell) => `${cell.row}:${cell.col}`);
  return best(destinations, (destination) => {
    const test = copy(sample);
    const origin = locate(test, sourceId);
    if (!origin) throw new Error('Missing cloned rearrangement source.');
    const [row, col] = destination.split(':').map(Number);
    swapSlots(test, origin, cellAt(test, row, col));
    return boardFame(test);
  });
}

export function choose(state: GameState, depth = 0): string[] {
  const choice = state.choice;
  if (!choice) throw new Error('Choice policy called without a choice.');
  const candidates = [...choice.candidates].sort();
  const max = choice.maxTargets ?? 1;
  if (!candidates.length) {
    if (choice.optional) return [];
    throw new Error(`Mandatory ${choice.kind} has no candidates.`);
  }
  const value = (id: string) => ev(cardById(state, id));
  switch (choice.kind) {
    case 'option': {
      if (choice.optionAction === 'finalScore') return royaltyChoice(state);
      if (choice.optionAction === 'cameo') {
        const source = choice.sourceId && cardById(state, choice.sourceId);
        const purge =
          source &&
          definition(source).ability?.type === 'DRAGON_DISMISS' &&
          state.round >= 2 &&
          state.round <= 4 &&
          owned(state).filter((card) => {
            const data = definition(card);
            return data.isStarter && !data.flags.cannotBeDismissed && !data.flags.requiresFameDismissal;
          }).length >= 3;
        const use =
          purge ||
          Math.floor(state.toonDeck.length / 3) <= 2 ||
          (depth < 2 && boardFame(projected(state, ['1'], depth + 1)) >= 30);
        return [use ? '1' : '0'];
      }
      if (!choice.optionAction) throw new Error('Numeric choice lacks a supported action.');
      const supported = ['rerollValue', 'dieForCard', 'spend', 'echidna'];
      if (!supported.includes(choice.optionAction))
        throw new Error(`Unsupported option ${choice.optionAction}.`);
      return [
        best(candidates, (id) => {
          const sample = copy(state);
          apply(sample, { type: 'CHOOSE', ids: [id] });
          const fame = boardFame(sample);
          const spent = state.royalties - sample.royalties;
          const upkeep = owned(state).some((card) =>
            /PAY_OR|SPEND_FOR_FAME/.test(definition(card).ability?.type ?? ''),
          );
          return fame + (fame >= 30 ? 100 : 0) - spent * (upkeep ? 0.6 : 0.2);
        }).value,
      ];
    }
    case 'hibernate': {
      const faceUp = candidates.filter((id) => cardById(state, id).faceUp);
      let eligible = faceUp.length ? faceUp : candidates;
      const nonstarters = eligible.filter((id) => !definition(cardById(state, id)).isStarter);
      if (nonstarters.length) eligible = nonstarters;
      else if (choice.optional) return [];
      const scores = cardScores(state);
      const strong = eligible.filter((id) => (scores[id] ?? 0) >= 5);
      const pool = strong.length ? strong : eligible;
      return pool
        .sort(
          (a, b) =>
            (strong.length
              ? (scores[b] ?? 0) - (scores[a] ?? 0)
              : definition(cardById(state, b)).baseFame - definition(cardById(state, a)).baseFame) ||
            a.localeCompare(b),
        )
        .slice(0, max);
    }
    case 'recall': {
      if (choice.destination === 'top' || choice.destination === 'bottom') {
        const dismisser = owned(state).some((card) => /DISMISS/.test(definition(card).ability?.type ?? ''));
        const eligible = candidates.filter((id) => {
          const data = definition(cardById(state, id));
          return !data.isStarter || (dismisser && ['Ant', 'Hamster'].includes(data.name));
        });
        if (!eligible.length && choice.optional) return [];
        return [
          best(eligible.length ? eligible : candidates, (id) => {
            const card = definition(cardById(state, id));
            return card.baseFame + card.rank;
          }).value,
        ];
      }
      const targets = improvingSubset(state, candidates, max, depth);
      return targets.length || choice.optional ? targets : [best(candidates, value).value];
    }
    case 'wake':
      return [best(candidates, (id) => boardFame(projected(state, [id], depth))).value];
    case 'swap':
    case 'flipSwap': {
      const baseline = boardFame(state);
      const selected = best(candidates, (id) => {
        if (!choice.pairFirst) return boardFame(projected(state, [id], depth));
        const sample = copy(state);
        apply(sample, { type: 'CHOOSE', ids: [id] });
        const second = sample.choice;
        if (!second) throw new Error('First swap selection did not offer its second target.');
        return best(second.candidates, (other) => boardFame(projected(sample, [other], depth))).score;
      });
      return choice.optional && selected.score <= baseline ? [] : [selected.value];
    }
    case 'rearrange': {
      const selected = best(candidates, (id) => arrangement(state, id).score);
      return selected.score > boardFame(state) + 0.000001 ? [selected.value] : [];
    }
    case 'destination':
      return [
        best(candidates, (destination) => {
          const sample = copy(state);
          const source = choice.sourceId && locate(sample, choice.sourceId);
          if (!source) throw new Error('Destination choice lacks a source.');
          const [row, col] = destination.split(':').map(Number);
          swapSlots(sample, source, cellAt(sample, row, col));
          return boardFame(sample);
        }).value,
      ];
    case 'flipSelected':
    case 'griffinWake':
    case 'cameoReturn':
      return improvingSubset(state, candidates, max, depth);
    case 'cameoDismiss':
      return candidates.filter(
        (id) => definition(cardById(state, id)).isStarter || value(id) < deckEV(state) / 6,
      );
    case 'refresh':
      return candidates
        .filter((id) => value(id) < deckEV(state) / 6 + 0.5)
        .slice(0, Math.max(0, state.toonDeck.length - 2));
    case 'dismiss':
    case 'return': {
      const selected = best(candidates, (id) => -value(id));
      if (choice.optional && -selected.score >= deckEV(state) / 6) return [];
      return [selected.value];
    }
    case 'hireDismissed':
    case 'hireMarket': {
      const selected = best(candidates, value);
      return choice.optional && selected.score < deckEV(state) / 6 ? [] : [selected.value];
    }
    case 'marketCoin':
      return [
        best(candidates, (id) => {
          const index = state.market.findIndex((card) => card?.instanceId === id);
          return value(id) - state.prices[index] * 0.2;
        }).value,
      ];
    case 'stack':
      return [candidates[0]];
    default: {
      const exhaustive: never = choice.kind;
      throw new Error(`Unsupported choice ${exhaustive}.`);
    }
  }
}
