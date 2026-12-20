import { BUTTON_CARDS, CAMEO_CARDS, CARDS } from '../data/seasons';
import { DEFAULT_CONFIG } from '../engine/deckBuilder';
import type { Difficulty, SetupConfig, SoloRules } from '../engine/types';

export const ARCHETYPES = ['fly', 'recall', 'hibernate', 'swap', 'spotlight', 'royalties'] as const;
export type Archetype = (typeof ARCHETYPES)[number];
export const BOTS = ['random', 'greedy', 'rollout', ...ARCHETYPES] as const;
export type BotId = (typeof BOTS)[number];
export interface RunConfig {
  profile: 'smoke' | 'full';
  seasons: number[];
  packs: number[];
  difficulties: Difficulty[];
  bots: BotId[];
  soloRules: SoloRules;
  expansions: 'all' | 'core' | 'buttons' | 'cameos';
  games: number;
  rollouts: number;
  seed: number;
  workers: number;
  output?: string;
}
export interface Scenario {
  id: string;
  season: number;
  pack: number;
  difficulty: Difficulty;
  bot: BotId;
  expansion: string;
  setup: SetupConfig;
}
export const POLICY_VERSION = '2';
export const HELP = `Cast Toons headless solo benchmark

yarn benchmark [options]
  --profile smoke|full        Smoke by default; full uses the reference matrix
  --seasons 1,2,3,4,5          Individual seasons, never mixed-season decks
  --packs 1,2,3,4,5            Starting packs
  --difficulties easy,normal,hard
  --bots random,greedy,rollout,fly,recall,hibernate,swap,spotlight,royalties
  --solo-rules default|cheap-market|expensive-market
  --expansions all|core|buttons|cameos
  --games N                   Per cell: smoke 2, full 5000
  --rollouts N                Per candidate: smoke 3, full 40
  --seed N                    Unsigned 32-bit master seed (default 42)
  --workers N                 Explicit bounded parallelism (default 1)
  --output PATH.md            New Markdown output; never overwrite existing files
  --help

Smoke is a correctness exercise, NOT evidence of balance.
Full uses all 25 pack/season pairs, three difficulties, all personas, and
separate core, eligible Button-only, and matching Cameo-only scenarios.
Royalties: final-turn cushion only when Toon supply < Market vacancies + 2.
Active Unicorn retains its ALL-Royalties exception on that last turn.
Tarsier follows the compendium's mandatory-reroll rule.
`;

function positive(value: string, name: string) {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1)
    throw new Error(`${name} must be a positive safe integer.`);
  return Number(value);
}
function selection<T extends string>(value: string, allowed: readonly T[], name: string): T[] {
  const values = value.split(',');
  if (!values.length || values.some((item) => !allowed.some((valid) => valid === item)))
    throw new Error(`Invalid ${name}. Choose from ${allowed.join(', ')}.`);
  return allowed.filter((item) => values.includes(item));
}
export function parseArgs(args: string[]): RunConfig {
  const flags = new Map<string, string>();
  const names = [
    'profile',
    'seasons',
    'packs',
    'difficulties',
    'bots',
    'solo-rules',
    'expansions',
    'games',
    'rollouts',
    'seed',
    'workers',
    'output',
  ];
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i].slice(2);
    if (!args[i].startsWith('--') || !names.includes(name) || flags.has(name))
      throw new Error(`Unknown or repeated argument: ${args[i]}. Use --help.`);
    const value = args[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for --${name}.`);
    flags.set(name, value);
  }
  const profile = selection(flags.get('profile') ?? 'smoke', ['smoke', 'full'], 'profile')[0];
  if (flags.get('profile')?.includes(',')) throw new Error('Choose exactly one profile.');
  const one = <T extends string>(name: string, fallback: T, allowed: readonly T[]) => {
    const chosen = selection(flags.get(name) ?? fallback, allowed, name);
    if (chosen.length !== 1) throw new Error(`Choose exactly one ${name}.`);
    return chosen[0];
  };
  const full = profile === 'full';
  const config: RunConfig = {
    profile,
    seasons: selection(flags.get('seasons') ?? '1,2,3,4,5', ['1', '2', '3', '4', '5'], 'seasons').map(Number),
    packs: selection(
      flags.get('packs') ?? (full ? '1,2,3,4,5' : '1'),
      ['1', '2', '3', '4', '5'],
      'packs',
    ).map(Number),
    difficulties: selection(
      flags.get('difficulties') ?? (full ? 'easy,normal,hard' : 'normal'),
      ['easy', 'normal', 'hard'],
      'difficulties',
    ),
    bots: selection(flags.get('bots') ?? BOTS.join(','), BOTS, 'bots'),
    soloRules: one('solo-rules', 'default', ['default', 'cheap-market', 'expensive-market']),
    expansions: one('expansions', 'all', ['all', 'core', 'buttons', 'cameos']),
    games: positive(flags.get('games') ?? (full ? '5000' : '2'), 'games'),
    rollouts: positive(flags.get('rollouts') ?? (full ? '40' : '3'), 'rollouts'),
    seed: Number(flags.get('seed') ?? '42'),
    workers: positive(flags.get('workers') ?? '1', 'workers'),
    output: flags.get('output'),
  };
  if (
    !Number.isInteger(config.seed) ||
    config.seed < 0 ||
    config.seed > 0xffffffff ||
    (flags.has('seed') && !/^\d+$/.test(flags.get('seed') ?? ''))
  )
    throw new Error('seed must be an unsigned 32-bit integer.');
  if (config.output && !config.output.endsWith('.md')) throw new Error('Output must be a .md file.');
  return config;
}

export function scenarios(config: RunConfig): Scenario[] {
  const result: Scenario[] = [];
  for (const season of config.seasons) {
    const variants: { expansion: string; buttonCardId: string | null; cameoCardIds: string[] }[] = [];
    if (config.expansions === 'all' || config.expansions === 'core')
      variants.push({ expansion: 'core', buttonCardId: null, cameoCardIds: [] });
    if (config.expansions === 'all' || config.expansions === 'buttons')
      for (const button of BUTTON_CARDS.filter(
        (card) => !card.requiredSeason || card.requiredSeason === season,
      ))
        variants.push({ expansion: button.id, buttonCardId: button.id, cameoCardIds: [] });
    if (config.expansions === 'all' || config.expansions === 'cameos') {
      const cameo = CAMEO_CARDS.find((card) => card.season === season);
      if (!cameo) throw new Error(`Missing Season ${season} Cameo.`);
      variants.push({ expansion: 'cameo', buttonCardId: null, cameoCardIds: [cameo.id] });
    }
    for (const pack of config.packs)
      for (const difficulty of config.difficulties)
        for (const bot of config.bots)
          for (const variant of variants) {
            const id = `S${season}/P${pack}/${difficulty}/${bot}/${config.soloRules}/${variant.expansion}`;
            result.push({
              id,
              season,
              pack,
              difficulty,
              bot,
              expansion: variant.expansion,
              setup: {
                ...DEFAULT_CONFIG,
                starterPack: pack,
                seasons: [season],
                difficulty,
                soloRules: config.soloRules,
                buttonCardId: variant.buttonCardId,
                cameoCardIds: variant.cameoCardIds,
                selectedCardIds: CARDS.filter(
                  (card) => card.season === season && !card.isCameo && !card.soloExcluded,
                ).map((card) => card.id),
              },
            });
          }
  }
  return result;
}

export function seedFor(seed: number, ...parts: (string | number)[]) {
  let value = seed >>> 0;
  for (const char of parts.join(':')) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return value;
}
