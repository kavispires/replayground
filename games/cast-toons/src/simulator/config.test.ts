import { describe, expect, it } from 'vitest';
import { BOTS, parseArgs, scenarios, seedFor } from './config';

describe('benchmark configuration', () => {
  it('defaults to small headless smoke coverage and expands the complete reference matrix explicitly', () => {
    const smoke = parseArgs([]);
    expect(smoke.profile).toBe('smoke');
    expect(smoke.games).toBeLessThan(5000);
    expect(new Set(scenarios(smoke).map((cell) => cell.season))).toEqual(new Set([1, 2, 3, 4, 5]));
    const full = parseArgs(['--profile', 'full']);
    const matrix = scenarios(full);
    expect(matrix).toHaveLength(4185);
    expect(new Set(matrix.map((cell) => `${cell.pack}:${cell.season}`)).size).toBe(25);
    expect(new Set(matrix.map((cell) => cell.bot))).toEqual(new Set(BOTS));
    expect(matrix.filter((cell) => cell.expansion === 'core')).toHaveLength(675);
    expect(
      matrix.filter((cell) => cell.expansion === 'button_echidna').every((cell) => cell.season === 5),
    ).toBe(true);
    expect(matrix.every((cell) => !cell.setup.buttonCardId || !cell.setup.cameoCardIds.length)).toBe(true);
  });
  it('selects individual scenarios without mixing the reference Solo Rules', () => {
    const config = parseArgs([
      '--seasons',
      '3',
      '--packs',
      '2',
      '--bots',
      'fly',
      '--solo-rules',
      'cheap-market',
      '--expansions',
      'core',
      '--games',
      '10',
      '--workers',
      '2',
    ]);
    const cells = scenarios(config);
    expect(cells).toHaveLength(1);
    expect(cells[0].setup).toMatchObject({ seasons: [3], starterPack: 2, soloRules: 'cheap-market' });
    expect(seedFor(42, 'game', 2)).toBe(seedFor(42, 'game', 2));
    expect(seedFor(42, 'game', 2)).not.toBe(seedFor(42, 'forecast', 2));
  });
  it.each([
    ['--games', '0'],
    ['--rollouts', '-1'],
    ['--workers', '1.5'],
    ['--seed', '4294967296'],
    ['--seed', ''],
    ['--packs', '6'],
    ['--bots', 'unknown'],
    ['--profile', 'full,smoke'],
    ['--output', 'results.txt'],
    ['--unknown', 'x'],
    ['--games'],
    ['--games', '2', '--games', '3'],
  ])('rejects invalid arguments %j', (...args) => {
    expect(() => parseArgs(args)).toThrow();
  });
});
