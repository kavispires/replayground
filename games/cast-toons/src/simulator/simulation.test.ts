import { mkdtemp, readdir, readFile, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CARDS } from '../data/seasons';
import { resolvePlacement } from '../engine/abilityRegistry';
import { emptyState } from '../engine/deckBuilder';
import { cellAt } from '../engine/helpers';
import type { CardInstance } from '../engine/types';
import { Bot } from './bots';
import { parseArgs, scenarios, seedFor } from './config';
import { renderReport } from './report';
import { runBenchmark } from './runner';
import { runCell, SimulationFailure } from './simulation';
import { emptyCell, mean, quantile, Telemetry, wilson } from './telemetry';
import { apply } from './world';

const core = parseArgs([
  '--packs',
  '1,2,3,4,5',
  '--difficulties',
  'easy,normal,hard',
  '--bots',
  'greedy',
  '--expansions',
  'core',
  '--games',
  '1',
]);
const expanded = parseArgs(['--bots', 'greedy', '--games', '1']);
function card(cardId: string, index = 0): CardInstance {
  return { cardId, instanceId: `${cardId}-${index}`, faceUp: true, placedOrder: index + 1 };
}
describe('seeded complete benchmark games', () => {
  it('reports individual completed games and replay seeds before the cell finishes', () => {
    const config = { ...core, games: 3 };
    const progress: { games: number; seed: number; elapsedMs: number }[] = [];
    const result = runCell(scenarios(config)[0], config, (update) => progress.push(update));
    expect(progress.map((update) => update.games)).toEqual([0, 1, 2, 3]);
    expect(progress.slice(0, 3).map((update) => update.seed)).toEqual(
      [0, 1, 2].map((game) => seedFor(config.seed, 'game', game)),
    );
    expect(progress.every((update, index) => update.elapsedMs >= (progress[index - 1]?.elapsedMs ?? 0))).toBe(
      true,
    );
    expect(result.games).toBe(3);
  });
  it.each(scenarios(core))('plays $id to a genuine result without conservation errors', (scenario) => {
    const result = runCell(scenario, core);
    expect(result.games).toBe(1);
    expect(result.wins).toBeGreaterThanOrEqual(0);
    for (const stats of Object.values(result.cards)) {
      expect(stats.hires).toBeLessThanOrEqual(stats.opportunities);
      expect(stats.ownedWins).toBeLessThanOrEqual(stats.ownedGames);
      expect(stats.activated + stats.whiffs).toBeLessThanOrEqual(stats.abilities);
    }
  });
  it.each(scenarios(expanded).filter((scenario) => scenario.expansion !== 'core'))(
    'supports the separate expansion $id',
    (scenario) => {
      expect(runCell(scenario, expanded).games).toBe(1);
    },
  );
  it.each(['cheap-market', 'expensive-market'])('supports alternate %s calibration', (rule) => {
    const config = parseArgs([
      '--seasons',
      '5',
      '--packs',
      '5',
      '--bots',
      'greedy',
      '--expansions',
      'core',
      '--games',
      '1',
      '--solo-rules',
      rule,
    ]);
    expect(runCell(scenarios(config)[0], config).games).toBe(1);
  });
  it('does not count an aborted game as a loss or retain its partial telemetry', () => {
    const spy = vi.spyOn(Bot.prototype, 'decide').mockReturnValue({ type: 'HIRE', id: 'missing' });
    try {
      runCell(scenarios(core)[0], core);
      throw new Error('Expected simulator failure.');
    } catch (error) {
      expect(error).toBeInstanceOf(SimulationFailure);
      if (!(error instanceof SimulationFailure)) throw error;
      expect(error.message).toMatch(/seed.*MARKET/s);
      expect(error.cell.games).toBe(0);
      expect(Object.values(error.cell.cards).every((card) => card.reveals === 0)).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('real telemetry and statistics', () => {
  it('distinguishes no-target WAKE/RECALL whiffs without parsing text or requiring a dialog', () => {
    for (const type of ['WAKE_ADJACENT', 'RECALL_BOTTOM']) {
      const data = CARDS.find((card) => card.ability?.type === type);
      if (!data) throw new Error(`Missing ${type}.`);
      const state = emptyState();
      state.phase = 'FLIP';
      state.events = [];
      const source = card(data.id);
      cellAt(state, 0, 0).stack.push(source);
      const result = emptyCell(scenarios(core)[0]);
      const telemetry = new Telemetry(result, state);
      const before = telemetry.before(state);
      resolvePlacement(state, source);
      telemetry.after(state, before);
      expect(result.cards[data.id].whiffs).toBe(1);
      expect(state.choice).toBeNull();
      expect(mean(result.metrics[type === 'WAKE_ADJACENT' ? 'wake-whiff' : 'recall-targets'])).toBe(
        type === 'WAKE_ADJACENT' ? 1 : 0,
      );
    }
  });
  it('waits for queued flip outcomes and recognizes immunity as a real whiff', () => {
    const state = emptyState();
    state.phase = 'FLIP';
    state.events = [];
    const swordfish = card('s2_swordfish', 1);
    cellAt(state, 0, 0).stack.push(card('s1_rabbit'));
    cellAt(state, 0, 1).stack.push(swordfish);
    state.playerDeck = [card('s1_rabbit', 2)];
    const result = emptyCell(scenarios(core)[0]);
    const telemetry = new Telemetry(result, state);
    const before = telemetry.before(state);
    resolvePlacement(state, swordfish);
    telemetry.after(state, before);
    expect(result.cards.s2_swordfish.activated).toBe(0);
    for (let step = 0; state.phase === 'FLIP'; step++) {
      expect(step).toBeLessThan(30);
      const snapshot = telemetry.before(state);
      apply(state, { type: 'STEP' });
      telemetry.after(state, snapshot);
    }
    expect(result.cards.s2_swordfish.whiffs).toBe(1);
    expect(result.cards.s2_swordfish.activated).toBe(0);
  });
  it('deduplicates affordability and same-round recounts and excludes winning casts from dead turns', () => {
    const state = emptyState();
    state.events = [];
    state.phase = 'MARKET';
    state.spendingFame = 3;
    state.actionsRemaining = 2;
    state.prices = [3];
    state.market = [card('s1_dog')];
    const cell = emptyCell(scenarios(core)[0]);
    const telemetry = new Telemetry(cell, state);
    telemetry.before(state);
    telemetry.before(state);
    expect(cell.cards.s1_dog.opportunities).toBe(1);
    for (const fame of [20, 23]) {
      state.phase = 'CHECK_FAME';
      const before = telemetry.before(state);
      state.currentFame = fame;
      state.phase = 'MARKET';
      state.events = [];
      telemetry.after(state, before);
    }
    state.result = 'defeat';
    telemetry.finish(state);
    expect(cell.fame[1]).toEqual({ 23: 1 });
    expect(cell.turns).toBe(1);
    expect(cell.deadTurns).toBe(1);
    const winState = emptyState();
    const win = emptyCell(scenarios(core)[0]);
    const winTelemetry = new Telemetry(win, winState);
    winState.phase = 'CHECK_FAME';
    const before = winTelemetry.before(winState);
    winState.currentFame = 30;
    winState.phase = 'GAME_OVER';
    winState.result = 'victory';
    winTelemetry.after(winState, before);
    winTelemetry.finish(winState);
    expect(win.turns).toBe(0);
    expect(win.deadTurns).toBe(0);
  });
  it('computes interpolated medians and bounded confidence intervals with missing-data handling', () => {
    expect(quantile({ 1: 1, 3: 1 }, 0.5)).toBe(2);
    expect(quantile({}, 0.5)).toBeNull();
    expect(wilson(0, 0)).toBeNull();
    const ci = wilson(50, 100);
    expect(ci?.[0]).toBeCloseTo(0.4038, 3);
    expect(ci?.[1]).toBeCloseTo(0.5962, 3);
    expect(wilson(0, 10)?.[0]).toBe(0);
    expect(wilson(10, 10)?.[1]).toBeCloseTo(1);
  });
});

describe('persistent Markdown reports', () => {
  it('labels low samples, missing references, and partial execution honestly', () => {
    const config = parseArgs(['--seasons', '3', '--bots', 'greedy', '--expansions', 'core']);
    const cell = emptyCell(scenarios(config)[0]);
    const report = renderReport(
      config,
      {
        revision: 'test',
        dirty: false,
        catalogHash: 'catalog',
        specHash: 'spec',
        node: 'test',
        policyVersion: '1',
      },
      [cell],
      2,
      'seed 123 failed',
    );
    expect(report).toContain('FAILED / PARTIAL');
    expect(report).toContain('not a balance verdict');
    expect(report).toContain('seed 123 failed');
    expect(report).toContain('need matching S1 and S2');
    expect(report).toContain('No completed games');
    expect(report).not.toContain('NaN');
  });
  it('persists actual results, reproduces numbers across worker counts, and refuses overwrite', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'cast-toons-benchmark-'));
    const config = parseArgs([
      '--seasons',
      '1,2',
      '--bots',
      'greedy',
      '--expansions',
      'core',
      '--games',
      '1',
    ]);
    const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    try {
      const a = await runBenchmark({ ...config, output: join(directory, 'one.md') });
      expect(stdout.mock.calls.some(([message]) => String(message).includes('0/1 games completed'))).toBe(
        true,
      );
      expect(stdout.mock.calls.some(([message]) => String(message).includes('1/1 games completed'))).toBe(
        true,
      );
      const b = await runBenchmark({ ...config, workers: 2, output: join(directory, 'two.md') });
      const sorted = (cells: typeof a.results) =>
        [...cells].sort((a, b) => a.scenario.id.localeCompare(b.scenario.id));
      expect(sorted(a.results)).toEqual(sorted(b.results));
      const report = await readFile(a.output, 'utf8');
      expect(report).toContain('**Status:** Complete');
      expect(report).toContain('Cast Toons');
      expect(report).toContain('S1/P1/normal/greedy/default/core');
      await expect(runBenchmark({ ...config, output: a.output })).rejects.toMatchObject({ code: 'EEXIST' });
      expect(await readFile(a.output, 'utf8')).toBe(report);
    } finally {
      stdout.mockRestore();
      for (const name of await readdir(directory)) await unlink(join(directory, name));
      await rmdir(directory);
    }
  });
});
