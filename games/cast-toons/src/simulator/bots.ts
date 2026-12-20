import { definition } from '../data/seasons';
import { buttonPowers, buttonRules } from '../engine/buttonManager';
import { random } from '../engine/helpers';
import type { GameState } from '../engine/types';
import { choose } from './choices';
import { ARCHETYPES, type BotId, type RunConfig, seedFor } from './config';
import { deckEV, matches } from './evaluation';
import {
  type Action,
  apply,
  copy,
  legalActions,
  type MarketAction,
  nextCast,
  observation,
  owned,
  settle,
} from './world';

export interface Plan {
  actions: MarketAction[];
  state: GameState;
}
function publicIds(state: GameState) {
  return new Set(
    [...owned(state), ...state.market.filter((card) => card !== null), ...state.dismissedPile].map(
      (card) => card.instanceId,
    ),
  );
}
export function marketPlans(state: GameState): Plan[] {
  const result: Plan[] = [{ actions: [], state }];
  const visit = (current: GameState, actions: MarketAction[]) => {
    if (actions.length >= 2 || current.phase !== 'MARKET') return;
    const known = publicIds(current);
    for (const action of legalActions(current)) {
      const sample = copy(current);
      apply(sample, action);
      settle(sample, choose);
      const next = [...actions, action];
      result.push({ actions: next, state: sample });
      if ([...publicIds(sample)].every((id) => known.has(id))) visit(sample, next);
    }
  };
  visit(state, []);
  return result;
}
export interface Forecast {
  fame: number;
  win: number;
  royalties: number;
}
export function forecast(state: GameState, actions: MarketAction[], samples: number, seed: number): Forecast {
  const total: Forecast = { fame: 0, win: 0, royalties: 0 };
  for (let index = 0; index < samples; index++) {
    const sample = observation(state, seedFor(seed, index));
    for (const action of actions) {
      if (!legalActions(sample).some((legal) => legal.type === action.type && legal.id === action.id))
        throw new Error('A planned action became illegal before new information was revealed.');
      apply(sample, action);
      settle(sample, choose);
    }
    nextCast(sample, choose);
    const victory = sample.result === 'victory';
    const survived = sample.round > state.round || victory;
    total.fame += survived ? sample.currentFame : 0;
    total.win += victory ? 1 : 0;
    total.royalties += sample.earnedRoyalties;
  }
  return { fame: total.fame / samples, win: total.win / samples, royalties: total.royalties / samples };
}
export function objective(
  state: GameState,
  plan: Plan,
  estimate: Forecast,
  bot: BotId,
): { primary: number; secondary: number } {
  const starters = (s: GameState) => owned(s).filter((card) => definition(card).isStarter).length;
  const dismissed = Math.max(0, starters(state) - starters(plan.state));
  const hires = plan.actions
    .filter((action) => action.type === 'HIRE')
    .map((action) => state.market.find((card) => card?.instanceId === action.id))
    .filter((card) => card !== null && card !== undefined);
  const synergy = ARCHETYPES.filter(
    (archetype) =>
      hires.some((card) => matches(definition(card), archetype)) &&
      owned(state).some((card) => matches(definition(card), archetype)),
  ).length;
  const archetype = ARCHETYPES.find((archetype) => archetype === bot);
  const bias = archetype ? hires.filter((card) => matches(definition(card), archetype)).length * 2.5 : 0;
  const coins = Math.max(
    0,
    plan.state.royalties + plan.state.earnedRoyalties - state.royalties - state.earnedRoyalties,
  );
  if (Math.floor(state.toonDeck.length / 3) <= 3)
    return { primary: estimate.win + bias, secondary: estimate.fame };
  if (state.round <= 3)
    return {
      primary: estimate.fame + 1.5 * dismissed + 0.8 * (estimate.royalties + coins) + 0.5 * synergy + bias,
      secondary: estimate.win,
    };
  return { primary: estimate.fame + 12 * estimate.win + bias, secondary: estimate.win };
}

export class Bot {
  private decisions = 0;
  private queue: (MarketAction | { type: 'END_MARKET' })[] = [];
  private randomState: { rng: number };
  constructor(
    private id: BotId,
    private config: Pick<RunConfig, 'rollouts' | 'seed'>,
    private game: number,
  ) {
    this.randomState = { rng: seedFor(config.seed, 'bot', id, game) };
  }
  decide(real: GameState): Action {
    const seed = seedFor(this.config.seed, 'forecast', this.game, this.decisions++);
    const state = observation(real, seed);
    if (state.choice) return { type: 'CHOOSE', ids: choose(state) };
    if (state.phase === 'BUTTON') return this.button(state, seed);
    if (state.phase !== 'MARKET') throw new Error(`Bot cannot decide in ${state.phase}.`);
    const legal = legalActions(state);
    const queued = this.queue.shift();
    if (queued) {
      if (queued.type === 'END_MARKET') return queued;
      if (!legal.some((action) => action.type === queued.type && action.id === queued.id))
        throw new Error('Random Bot queued an action that became illegal without a chance boundary.');
      return queued;
    }
    if (!legal.length) return { type: 'END_MARKET' };
    if (this.id === 'greedy') {
      const before = deckEV(state);
      const candidates = legal
        .map((action) => {
          const test = copy(state);
          apply(test, action);
          settle(test, choose);
          return { action, score: deckEV(test) - before };
        })
        .sort((a, b) => b.score - a.score);
      const best = candidates[0];
      return best.score > 0 ? best.action : { type: 'END_MARKET' };
    }
    const plans = marketPlans(state);
    if (this.id === 'random') {
      const nonempty = plans.filter((plan) => plan.actions.length);
      const selected = nonempty[Math.floor(random(this.randomState) * nonempty.length)];
      this.queue = selected.actions.slice(1);
      const known = publicIds(state);
      if ([...publicIds(selected.state)].every((id) => known.has(id)))
        this.queue.push({ type: 'END_MARKET' });
      return selected.actions[0];
    }
    const ranked = plans
      .map((plan, index) => {
        const estimate = forecast(state, plan.actions, this.config.rollouts, seed);
        return { plan, index, ...objective(state, plan, estimate, this.id) };
      })
      .sort((a, b) => b.primary - a.primary || b.secondary - a.secondary || a.index - b.index);
    return ranked[0].plan.actions[0] ?? { type: 'END_MARKET' };
  }
  private button(state: GameState, seed: number): Action {
    const powers = buttonPowers(state);
    const rules = buttonRules(state);
    const evaluated = powers
      .map((power) => {
        let total = 0;
        for (let index = 0; index < this.config.rollouts; index++) {
          const sample = observation(state, seedFor(seed, index));
          apply(sample, { type: 'USE_BUTTON', power });
          settle(sample, choose);
          total += sample.result === 'defeat' ? 0 : sample.currentFame;
        }
        return { power, fame: total / this.config.rollouts };
      })
      .sort((a, b) => b.fame - a.fame);
    const win = evaluated.find((candidate) => candidate.fame >= 30);
    if (win) return { type: 'USE_BUTTON', power: win.power };
    const recast = evaluated.find((candidate) => candidate.power === 'recast' || candidate.power === 'both');
    if (recast && (state.currentFame <= recast.fame - 4 || Math.floor(state.toonDeck.length / 3) <= 2))
      return { type: 'USE_BUTTON', power: recast.power };
    const royalties = evaluated.find((candidate) => candidate.power === 'royalties');
    if (royalties && royalties.fame > state.currentFame + 3)
      return { type: 'USE_BUTTON', power: 'royalties' };
    if (rules.mustRefreshMarket)
      return { type: 'USE_BUTTON', power: powers.includes('both') ? 'both' : 'market' };
    const sample = copy(state);
    apply(sample, { type: 'SKIP_BUTTON' });
    settle(sample, choose);
    const before = deckEV(sample);
    const improvement = legalActions(sample).reduce((maximum, action) => {
      const test = copy(sample);
      apply(test, action);
      settle(test, choose);
      return Math.max(maximum, deckEV(test) - before);
    }, 0);
    if (improvement < 0.5 && state.toonDeck.length >= state.market.length)
      return { type: 'USE_BUTTON', power: 'market' };
    return { type: 'SKIP_BUTTON' };
  }
}
