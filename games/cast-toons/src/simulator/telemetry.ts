import { CARDS, definition } from '../data/seasons';
import { spotlightValue } from '../engine/economySpotlight';
import { gridCards } from '../engine/helpers';
import type { GameState } from '../engine/types';
import type { Scenario } from './config';
import { boardFame } from './evaluation';
import { legalActions, owned } from './world';

export type Histogram = Record<string, number>;
export interface Counter {
  sum: number;
  n: number;
}
export interface CardMetrics {
  opportunities: number;
  hires: number;
  acquired: number;
  ownedGames: number;
  ownedWins: number;
  reveals: number;
  abilities: number;
  activated: number;
  whiffs: number;
  suppressed: number;
  offered: number;
  declined: number;
  selfFlips: number;
}
export interface CellResult {
  scenario: Scenario;
  games: number;
  wins: number;
  winningTurns: Histogram;
  fame: Record<string, Histogram>;
  winningSize: Counter;
  winningFaceUp: Counter;
  turns: number;
  deadTurns: number;
  cards: Record<string, CardMetrics>;
  metrics: Record<string, Counter>;
}
export function emptyCell(scenario: Scenario): CellResult {
  const cell: CellResult = {
    scenario,
    games: 0,
    wins: 0,
    winningTurns: {},
    fame: {},
    winningSize: { sum: 0, n: 0 },
    winningFaceUp: { sum: 0, n: 0 },
    turns: 0,
    deadTurns: 0,
    cards: {},
    metrics: {},
  };
  for (const card of CARDS)
    if (
      (!card.isCameo && card.season === scenario.season) ||
      card.starterPack === scenario.pack ||
      card.id === scenario.setup.buttonCardId ||
      scenario.setup.cameoCardIds.includes(card.id)
    )
      cardMetrics(cell, card.id);
  return cell;
}
export function add(histogram: Histogram, value: number) {
  histogram[value] = (histogram[value] ?? 0) + 1;
}
export function mean(counter: Counter | undefined) {
  return counter?.n ? counter.sum / counter.n : null;
}
export function quantile(histogram: Histogram, p: number): number | null {
  const entries = Object.entries(histogram)
    .map(([value, n]) => [Number(value), n])
    .sort((a, b) => a[0] - b[0]);
  const n = entries.reduce((sum, item) => sum + item[1], 0);
  if (!n) return null;
  const at = (index: number) => {
    let total = 0;
    for (const [value, count] of entries) {
      total += count;
      if (index < total) return value;
    }
    throw new Error('Invalid quantile histogram.');
  };
  const index = (n - 1) * p;
  return at(Math.floor(index)) + (at(Math.ceil(index)) - at(Math.floor(index))) * (index % 1);
}
export function wilson(wins: number, games: number): [number, number] | null {
  if (!games) return null;
  const p = wins / games;
  const z = 1.959963984540054;
  const denominator = 1 + (z * z) / games;
  const center = (p + (z * z) / (2 * games)) / denominator;
  const error = (z * Math.sqrt((p * (1 - p)) / games + (z * z) / (4 * games * games))) / denominator;
  return [Math.max(0, center - error), Math.min(1, center + error)];
}
function cardMetrics(cell: CellResult, id: string) {
  cell.cards[id] ??= {
    opportunities: 0,
    hires: 0,
    acquired: 0,
    ownedGames: 0,
    ownedWins: 0,
    reveals: 0,
    abilities: 0,
    activated: 0,
    whiffs: 0,
    suppressed: 0,
    offered: 0,
    declined: 0,
    selfFlips: 0,
  };
  return cell.cards[id];
}
export function metric(cell: CellResult, key: string, value: number) {
  cell.metrics[key] ??= { sum: 0, n: 0 };
  const counter = cell.metrics[key];
  counter.sum += value;
  counter.n++;
}
export function mergeCell(target: CellResult, source: CellResult) {
  if (target.scenario.id !== source.scenario.id) throw new Error('Cannot merge unlike benchmark scenarios.');
  for (const key of ['games', 'wins', 'turns', 'deadTurns'] as const) target[key] += source[key];
  for (const key of ['winningSize', 'winningFaceUp'] as const) {
    target[key].sum += source[key].sum;
    target[key].n += source[key].n;
  }
  const histogram = (into: Histogram, from: Histogram) => {
    for (const [value, n] of Object.entries(from)) into[value] = (into[value] ?? 0) + n;
  };
  histogram(target.winningTurns, source.winningTurns);
  for (const [round, from] of Object.entries(source.fame)) {
    target.fame[round] ??= {};
    histogram(target.fame[round], from);
  }
  for (const [key, from] of Object.entries(source.metrics)) {
    target.metrics[key] ??= { sum: 0, n: 0 };
    const into = target.metrics[key];
    into.sum += from.sum;
    into.n += from.n;
  }
  for (const [id, from] of Object.entries(source.cards)) {
    const into = cardMetrics(target, id);
    for (const key of Object.keys(from) as (keyof CardMetrics)[]) into[key] += from[key];
  }
}

export class Telemetry {
  private ids = new Map<string, string>();
  private acquired = new Set<string>();
  private opportunities = new Set<string>();
  private actions = new Map<number, number>();
  private markets = new Set<number>();
  private scores = new Map<number, number>();
  private dice = new Map<number, { raw: number; effective: number }>();
  private fresh = new Map<number, Set<string>>();
  private firstCast = new Set<number>();
  private positional = new Map<number, { chances: number; hits: number }>();
  private pendingOffer: string | undefined;
  private scheduled = new Map<string, boolean>();
  private totals: Record<string, number> = {};
  constructor(
    private cell: CellResult,
    state: GameState,
  ) {
    for (const card of [
      ...owned(state),
      ...state.toonDeck,
      ...state.toonDiscardPile,
      ...state.market.filter((card) => card !== null),
    ])
      this.ids.set(card.instanceId, card.cardId);
    for (const card of owned(state)) this.acquired.add(card.cardId);
  }
  private source(id: string) {
    const cardId = this.ids.get(id);
    if (!cardId) throw new Error(`Unknown telemetry source ${id}.`);
    return cardMetrics(this.cell, cardId);
  }
  before(state: GameState) {
    if (state.phase === 'MARKET') this.markets.add(state.round);
    for (const action of legalActions(state)) {
      if (action.type !== 'HIRE') continue;
      const key = `${state.round}:${action.id}`;
      if (!this.opportunities.has(key)) {
        this.opportunities.add(key);
        this.source(action.id).opportunities++;
      }
    }
    return {
      round: state.round,
      phase: state.phase,
      button: state.buttonFaceUp,
      fame:
        state.revealedCardId || ['swapSlots', 'moveStack'].includes(state.automatic[0]?.type)
          ? boardFame(state)
          : 0,
    };
  }
  after(state: GameState, before: ReturnType<Telemetry['before']>) {
    for (const event of state.events ?? []) {
      switch (event.type) {
        case 'marketAction':
          this.actions.set(state.round, (this.actions.get(state.round) ?? 0) + 1);
          if (event.action === 'hire') this.source(event.instanceId).hires++;
          break;
        case 'acquired':
          this.source(event.instanceId).acquired++;
          this.acquired.add(event.cardId);
          break;
        case 'reveal': {
          this.source(event.instanceId).reveals++;
          const revealed = this.fresh.get(state.round) ?? new Set<string>();
          revealed.add(event.instanceId);
          this.fresh.set(state.round, revealed);
          break;
        }
        case 'ability': {
          const card = this.source(event.instanceId);
          if (event.outcome === 'suppressed') card.suppressed++;
          else {
            card.abilities++;
            if (event.outcome === 'whiff') card.whiffs++;
            if (event.outcome === 'activated') card.activated++;
            if (event.outcome === 'scheduled') this.scheduled.set(event.instanceId, false);
            if (event.outcome === 'offered') {
              card.offered++;
              this.pendingOffer = event.instanceId;
            }
          }
          break;
        }
        case 'choice':
          if (event.sourceId && this.scheduled.has(event.sourceId)) {
            if (event.declined) this.source(event.sourceId).declined++;
            else this.scheduled.set(event.sourceId, true);
          }
          if (this.pendingOffer) {
            const source = this.source(this.pendingOffer);
            if (event.declined) source.declined++;
            else source.activated++;
            this.pendingOffer = undefined;
          }
          break;
        case 'effect':
          if (this.scheduled.has(event.sourceId) && event.success) this.scheduled.set(event.sourceId, true);
          break;
        case 'wakeOpportunity':
          metric(this.cell, 'wake-whiff', event.candidates ? 0 : 1);
          break;
        case 'recallOpportunity':
          metric(this.cell, 'recall-targets', event.candidates);
          break;
        case 'wake':
          metric(this.cell, 'wake-target-failure', event.success ? 0 : 1);
          break;
        case 'fly':
          this.totals['sky-overflow'] = (this.totals['sky-overflow'] ?? 0) + Number(event.overflow);
          metric(this.cell, 'fly-overflow-rate', Number(event.overflow));
          break;
        case 'retained':
          metric(this.cell, 'retained-per-round', event.count);
          break;
        case 'swap':
          metric(this.cell, 'swap-fame-delta', boardFame(state) - before.fame);
          break;
        case 'selfFlip':
          this.source(event.instanceId).selfFlips++;
          break;
        case 'cameo':
          this.totals[`cameo-${event.action}`] = (this.totals[`cameo-${event.action}`] ?? 0) + 1;
          break;
      }
      for (const [sourceId, success] of this.scheduled) {
        if (
          state.pending.some((effect) => effect.sourceId === sourceId) ||
          state.automatic.some((effect) => effect.sourceId === sourceId) ||
          state.placementEffects.some((effect) => effect.sourceId === sourceId) ||
          state.choice?.sourceId === sourceId
        )
          continue;
        const source = this.source(sourceId);
        if (success) source.activated++;
        else source.whiffs++;
        this.scheduled.delete(sourceId);
      }
      if (state.phase === 'MARKET') this.markets.add(state.round);
    }
    if (before.button && !state.buttonFaceUp)
      this.totals['button-uses'] = (this.totals['button-uses'] ?? 0) + 1;
    if (!before.button && state.buttonFaceUp)
      this.totals['button-recharges'] = (this.totals['button-recharges'] ?? 0) + 1;
    if (before.phase === 'CHECK_FAME' && ['BUTTON', 'MARKET', 'GAME_OVER'].includes(state.phase)) {
      this.scores.set(state.round, state.currentFame);
      if (!this.firstCast.has(state.round)) {
        this.firstCast.add(state.round);
        metric(this.cell, 'fresh-cards-first-cast', this.fresh.get(state.round)?.size ?? 0);
        metric(this.cell, 'board-lock-rate', (this.fresh.get(state.round)?.size ?? 0) < 2 ? 1 : 0);
      }
      if (state.spotlightDie !== null) {
        const cards = gridCards(state).filter(
          (card) => card.faceUp && definition(card).tags.includes('SPOTLIGHT'),
        );
        this.dice.set(state.round, {
          raw: state.spotlightDie,
          effective: cards.length
            ? cards.reduce((sum, card) => sum + spotlightValue(state, card), 0) / cards.length
            : state.spotlightDie,
        });
      }
      let chances = 0,
        hits = 0;
      for (const cell of state.grid)
        for (const card of cell.stack) {
          if (!card.faceUp) continue;
          const type = definition(card).ability?.type;
          if (!['BONUS_SLOT_ONE', 'BONUS_SLOT_SIX', 'BONUS_IF_FIRST_OR_SIXTH'].includes(type ?? '')) continue;
          chances++;
          const position = cell.row * 3 + cell.col + 1;
          if ((type !== 'BONUS_SLOT_SIX' && position === 1) || (type !== 'BONUS_SLOT_ONE' && position === 6))
            hits++;
        }
      this.positional.set(state.round, { chances, hits });
    }
  }
  finish(state: GameState) {
    const won = state.result === 'victory';
    const cell = this.cell;
    cell.games++;
    cell.wins += Number(won);
    if (won) {
      add(cell.winningTurns, state.round);
      cell.winningSize.sum += gridCards(state).length;
      cell.winningSize.n++;
      cell.winningFaceUp.sum += gridCards(state).filter((card) => card.faceUp).length;
      cell.winningFaceUp.n++;
    }
    for (const [round, fame] of this.scores) {
      cell.fame[round] ??= {};
      add(cell.fame[round], fame);
    }
    for (const round of this.markets) {
      cell.turns++;
      if (!this.actions.get(round)) cell.deadTurns++;
    }
    for (const id of this.acquired) {
      const card = cardMetrics(cell, id);
      card.ownedGames++;
      card.ownedWins += Number(won);
    }
    for (const key of [
      'sky-overflow',
      'cameo-use',
      'cameo-save',
      'cameo-box',
      'button-uses',
      'button-recharges',
    ])
      metric(cell, `${key}-per-game`, this.totals[key] ?? 0);
    metric(cell, 'unspent-mature-royalties', state.royalties);
    metric(cell, 'unspent-earned-royalties', state.earnedRoyalties);
    for (const die of this.dice.values()) {
      metric(cell, `spotlight-raw-${won ? 'wins' : 'losses'}`, die.raw);
      metric(cell, `spotlight-effective-${won ? 'wins' : 'losses'}`, die.effective);
    }
    for (const { chances, hits } of this.positional.values()) {
      cell.metrics['space-1-6-hit-rate'] ??= { sum: 0, n: 0 };
      const counter = cell.metrics['space-1-6-hit-rate'];
      counter.sum += hits;
      counter.n += chances;
    }
  }
}
