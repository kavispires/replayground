import { describe, expect, it } from 'vitest';
import { testCatalog } from '../test/fixtures';
import { emptyStats, runBatch, type SimulationConfig, simulateGame, validateSimulation } from './runner';

const config: SimulationConfig = { games: 4, seed: 'batch', human: 'Medium', bot: 'Hard', maxTurns: 1000 };

describe('shared-engine batch runner', () => {
  it('produces deterministic aggregates with both starting seats', async () => {
    const catalog = testCatalog();
    const first = await runBatch(
      catalog,
      config,
      () => {},
      () => false,
    );
    const second = await runBatch(
      catalog,
      config,
      () => {},
      () => false,
    );
    expect(first).toEqual(second);
    expect(first.completed).toBe(4);
    expect(
      first.wins.HUMAN +
        first.wins.BOT +
        first.draws.exhaustion +
        first.draws['no-legal-offer'] +
        first.inconclusive,
    ).toBe(4);
  });
  it('alternates the starting seat and applies offerer priority for conflicting WIN effects', () => {
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = ['WIN', 'WIN', 'WIN'];
    });
    expect(simulateGame(catalog, config, 0).winner).toBe('HUMAN');
    expect(simulateGame(catalog, config, 1).winner).toBe('BOT');
  });
  it('reports capped games as inconclusive and cancelled runs as partial', async () => {
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = [0, 0, 0];
    });
    expect(simulateGame(catalog, { ...config, maxTurns: 1 }, 0).reason).toBe('cap');
    let cancel = false;
    const stats = await runBatch(
      catalog,
      config,
      () => {
        cancel = true;
      },
      () => cancel,
    );
    expect(stats.completed).toBe(1);
    expect(
      await runBatch(
        catalog,
        config,
        () => {},
        () => true,
      ),
    ).toEqual(emptyStats());
  });
  it('enforces limits and reports configuration errors', () => {
    expect(() => validateSimulation({ ...config, games: 10001 }, testCatalog())).toThrow('10,000');
    expect(() => validateSimulation({ ...config, maxTurns: 1001 }, testCatalog())).toThrow('1,000');
    expect(() => validateSimulation(config, [])).toThrow('nine');
  });
});
