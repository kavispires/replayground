import { maskOf } from './codes';
import type { Code, CriteriaCard, Criterion } from './types';

type Color = 0 | 1 | 2;
const SHAPES = ['▲', '■', '●'] as const;
const NAMES = ['Blue', 'Yellow', 'Purple'] as const;
const COLORS: readonly Color[] = [0, 1, 2];
const shape = (color: Color) => SHAPES[color];
const name = (color: Color) => NAMES[color];

const count = (code: Code, digit: number) => code.filter((d) => d === digit).length;
const sum = (code: Code) => code[0] + code[1] + code[2];
const evens = (code: Code) => code.filter((d) => d % 2 === 0).length;
const distinct = (code: Code) => new Set(code).size;
const others = (color: Color) => COLORS.filter((c) => c !== color);
const strictMin = (code: Code, color: Color) => others(color).every((c) => code[color] < code[c]);
const strictMax = (code: Code, color: Color) => others(color).every((c) => code[color] > code[c]);
const tiedMin = (code: Code, color: Color) => others(color).every((c) => code[color] <= code[c]);
const tiedMax = (code: Code, color: Color) => others(color).every((c) => code[color] >= code[c]);
const isThreeRun = ([b, y, p]: Code) => (y - b === 1 && p - y === 1) || (y - b === -1 && p - y === -1);

const CMP = [
  { key: 'lt', symbol: '<', word: 'less than', test: (a: number, b: number) => a < b },
  { key: 'eq', symbol: '=', word: 'equal to', test: (a: number, b: number) => a === b },
  { key: 'gt', symbol: '>', word: 'greater than', test: (a: number, b: number) => a > b },
] as const;

const NUMBER_WORDS = ['zero', 'one', 'two', 'three'] as const;

function card(
  id: number,
  title: string,
  criteria: readonly Omit<Criterion, 'id'>[],
  keys: readonly string[],
): CriteriaCard {
  const prefix = `c${String(id).padStart(2, '0')}`;
  return {
    id,
    tier: id <= 25 ? 'standard' : 'advanced',
    title,
    mutuallyExclusive: id <= 25,
    criteria: criteria.map((criterion, index) => ({ ...criterion, id: `${prefix}_${keys[index]}` })),
  };
}

function colorVsNumber(
  id: number,
  color: Color,
  value: number,
  ops: readonly (typeof CMP)[number][] = CMP,
): CriteriaCard {
  return card(
    id,
    `${shape(color)} compared to ${value}`,
    ops.map((op) => ({
      shortLabel: `${shape(color)} ${op.symbol} ${value}`,
      description: `${name(color)} is ${op.word} ${value}`,
      test: (code: Code) => op.test(code[color], value),
    })),
    ops.map((op) => op.key),
  );
}

function parity(id: number, color: Color): CriteriaCard {
  return card(
    id,
    `${shape(color)} parity`,
    [
      {
        shortLabel: `${shape(color)} even`,
        description: `${name(color)} is even`,
        test: (c) => c[color] % 2 === 0,
      },
      {
        shortLabel: `${shape(color)} odd`,
        description: `${name(color)} is odd`,
        test: (c) => c[color] % 2 === 1,
      },
    ],
    ['even', 'odd'],
  );
}

function countOf(digit: number, amounts: readonly number[] = [0, 1, 2, 3]) {
  return amounts.map((amount) => ({
    shortLabel: `${amount}× ${digit}`,
    description: `The code contains ${NUMBER_WORDS[amount]} ${digit}${amount === 1 ? '' : 's'}`,
    test: (code: Code) => count(code, digit) === amount,
  }));
}

function colorPair(a: Color, b: Color) {
  return CMP.map((op) => ({
    shortLabel: `${shape(a)} ${op.symbol} ${shape(b)}`,
    description: `${name(a)} is ${op.word} ${name(b)}`,
    test: (code: Code) => op.test(code[a], code[b]),
  }));
}

function anyColor(id: number, title: string, label: (s: string) => string, test: (d: number) => boolean) {
  return card(
    id,
    title,
    COLORS.map((color) => ({
      shortLabel: label(shape(color)),
      description: label(name(color)),
      test: (code: Code) => test(code[color]),
    })),
    ['b', 'y', 'p'],
  );
}

const pairKeys = (a: Color, b: Color) => CMP.map((op) => `${'byp'[a]}${op.key}${'byp'[b]}`);

export const CARDS: readonly CriteriaCard[] = [
  colorVsNumber(1, 0, 1, [CMP[1], CMP[2]]),
  colorVsNumber(2, 0, 3),
  colorVsNumber(3, 1, 3),
  colorVsNumber(4, 1, 4),
  parity(5, 0),
  parity(6, 1),
  parity(7, 2),
  card(8, 'Number of 1s', countOf(1), ['0', '1', '2', '3']),
  card(9, 'Number of 3s', countOf(3), ['0', '1', '2', '3']),
  card(10, 'Number of 4s', countOf(4), ['0', '1', '2', '3']),
  card(11, '▲ compared to ■', colorPair(0, 1), pairKeys(0, 1)),
  card(12, '▲ compared to ●', colorPair(0, 2), pairKeys(0, 2)),
  card(13, '■ compared to ●', colorPair(1, 2), pairKeys(1, 2)),
  card(
    14,
    'Strictly smallest',
    COLORS.map((color) => ({
      shortLabel: `${shape(color)} smallest`,
      description: `${name(color)} is strictly smaller than both others`,
      test: (code: Code) => strictMin(code, color),
    })),
    ['b', 'y', 'p'],
  ),
  card(
    15,
    'Strictly largest',
    COLORS.map((color) => ({
      shortLabel: `${shape(color)} largest`,
      description: `${name(color)} is strictly larger than both others`,
      test: (code: Code) => strictMax(code, color),
    })),
    ['b', 'y', 'p'],
  ),
  card(
    16,
    'Even vs. odd count',
    [
      {
        shortLabel: 'evens > odds',
        description: 'More even digits than odd',
        test: (c) => evens(c) > 3 - evens(c),
      },
      {
        shortLabel: 'odds > evens',
        description: 'More odd digits than even',
        test: (c) => 3 - evens(c) > evens(c),
      },
    ],
    ['even', 'odd'],
  ),
  card(
    17,
    'Number of even digits',
    [0, 1, 2, 3].map((amount) => ({
      shortLabel: `${amount}× even`,
      description: `The code contains ${NUMBER_WORDS[amount]} even digit${amount === 1 ? '' : 's'}`,
      test: (code: Code) => evens(code) === amount,
    })),
    ['0', '1', '2', '3'],
  ),
  card(
    18,
    'Sum parity',
    [
      { shortLabel: 'sum even', description: 'The sum of all digits is even', test: (c) => sum(c) % 2 === 0 },
      { shortLabel: 'sum odd', description: 'The sum of all digits is odd', test: (c) => sum(c) % 2 === 1 },
    ],
    ['even', 'odd'],
  ),
  card(
    19,
    '▲ + ■ compared to 6',
    CMP.map((op) => ({
      shortLabel: `▲+■ ${op.symbol} 6`,
      description: `Blue + Yellow is ${op.word} 6`,
      test: (code: Code) => op.test(code[0] + code[1], 6),
    })),
    CMP.map((op) => op.key),
  ),
  card(
    20,
    'Repetitions',
    [
      { shortLabel: 'no repeat', description: 'All three digits differ', test: (c) => distinct(c) === 3 },
      {
        shortLabel: 'a pair',
        description: 'Exactly two digits are the same',
        test: (c) => distinct(c) === 2,
      },
      {
        shortLabel: 'a triple',
        description: 'All three digits are the same',
        test: (c) => distinct(c) === 1,
      },
    ],
    ['none', 'pair', 'triple'],
  ),
  card(
    21,
    'Exact pair',
    [
      {
        shortLabel: 'a pair',
        description: 'Exactly two digits are the same',
        test: (c) => distinct(c) === 2,
      },
      {
        shortLabel: 'no pair',
        description: 'No exact pair (all different, or a triple)',
        test: (c) => distinct(c) !== 2,
      },
    ],
    ['pair', 'nopair'],
  ),
  card(
    22,
    'Strict order',
    [
      { shortLabel: '▲ < ■ < ●', description: 'Strictly ascending', test: ([b, y, p]) => b < y && y < p },
      { shortLabel: '▲ > ■ > ●', description: 'Strictly descending', test: ([b, y, p]) => b > y && y > p },
      {
        shortLabel: 'no order',
        description: 'Neither strictly ascending nor descending',
        test: ([b, y, p]) => !(b < y && y < p) && !(b > y && y > p),
      },
    ],
    ['asc', 'desc', 'neither'],
  ),
  card(
    23,
    'Sum compared to 6',
    CMP.map((op) => ({
      shortLabel: `sum ${op.symbol} 6`,
      description: `The sum of all digits is ${op.word} 6`,
      test: (code: Code) => op.test(sum(code), 6),
    })),
    CMP.map((op) => op.key),
  ),
  card(
    24,
    'Consecutive ascending digits',
    [
      {
        shortLabel: '3 in a row ↗',
        description: 'Three consecutive ascending digits (e.g. 345)',
        test: ([b, y, p]) => y === b + 1 && p === y + 1,
      },
      {
        shortLabel: '2 in a row ↗',
        description: 'Exactly one adjacent pair ascends by 1 (e.g. 312)',
        test: ([b, y, p]) => (y === b + 1) !== (p === y + 1),
      },
      {
        shortLabel: 'none ↗',
        description: 'No adjacent pair ascends by 1',
        test: ([b, y, p]) => y !== b + 1 && p !== y + 1,
      },
    ],
    ['3', '2', 'none'],
  ),
  card(
    25,
    'Consecutive digits (either way)',
    [
      {
        shortLabel: '3 in a row',
        description: 'Three consecutive digits in one direction (e.g. 345 or 321)',
        test: isThreeRun,
      },
      {
        shortLabel: '2 in a row',
        description: 'An adjacent pair differs by 1, without a three-digit run (e.g. 121)',
        test: (c) => !isThreeRun(c) && (Math.abs(c[1] - c[0]) === 1 || Math.abs(c[2] - c[1]) === 1),
      },
      {
        shortLabel: 'none',
        description: 'No adjacent pair differs by 1',
        test: ([b, y, p]) => Math.abs(y - b) !== 1 && Math.abs(p - y) !== 1,
      },
    ],
    ['3', '2', 'none'],
  ),
  anyColor(
    26,
    'A color is less than 3',
    (s) => `${s} < 3`,
    (d) => d < 3,
  ),
  anyColor(
    27,
    'A color is less than 4',
    (s) => `${s} < 4`,
    (d) => d < 4,
  ),
  anyColor(
    28,
    'A color is 1',
    (s) => `${s} = 1`,
    (d) => d === 1,
  ),
  anyColor(
    29,
    'A color is 3',
    (s) => `${s} = 3`,
    (d) => d === 3,
  ),
  anyColor(
    30,
    'A color is 4',
    (s) => `${s} = 4`,
    (d) => d === 4,
  ),
  anyColor(
    31,
    'A color is greater than 1',
    (s) => `${s} > 1`,
    (d) => d > 1,
  ),
  anyColor(
    32,
    'A color is greater than 3',
    (s) => `${s} > 3`,
    (d) => d > 3,
  ),
  card(
    33,
    "A color's parity",
    COLORS.flatMap((color) => parity(0, color).criteria.map(({ id: _id, ...rest }) => rest)),
    ['beven', 'bodd', 'yeven', 'yodd', 'peven', 'podd'],
  ),
  card(
    34,
    'Smallest (or tied)',
    COLORS.map((color) => ({
      shortLabel: `${shape(color)} ≤ others`,
      description: `${name(color)} is smaller than or equal to both others`,
      test: (code: Code) => tiedMin(code, color),
    })),
    ['b', 'y', 'p'],
  ),
  card(
    35,
    'Largest (or tied)',
    COLORS.map((color) => ({
      shortLabel: `${shape(color)} ≥ others`,
      description: `${name(color)} is larger than or equal to both others`,
      test: (code: Code) => tiedMax(code, color),
    })),
    ['b', 'y', 'p'],
  ),
  card(
    36,
    'Sum is a multiple of',
    [3, 4, 5].map((n) => ({
      shortLabel: `sum ÷ ${n}`,
      description: `The sum of all digits is a multiple of ${n}`,
      test: (code: Code) => sum(code) % n === 0,
    })),
    ['3', '4', '5'],
  ),
  ...[4, 6].map((total, offset) =>
    card(
      37 + offset,
      `Two colors sum to ${total}`,
      (
        [
          [0, 1],
          [0, 2],
          [1, 2],
        ] as const
      ).map(([a, b]) => ({
        shortLabel: `${shape(a)}+${shape(b)} = ${total}`,
        description: `${name(a)} + ${name(b)} is ${total}`,
        test: (code: Code) => code[a] + code[b] === total,
      })),
      ['by', 'bp', 'yp'],
    ),
  ),
  card(
    39,
    'A color compared to 1',
    COLORS.flatMap((color) =>
      colorVsNumber(0, color, 1, [CMP[1], CMP[2]]).criteria.map(({ id: _id, ...rest }) => rest),
    ),
    ['beq', 'bgt', 'yeq', 'ygt', 'peq', 'pgt'],
  ),
  ...[3, 4].map((value, offset) =>
    card(
      40 + offset,
      `A color compared to ${value}`,
      COLORS.flatMap((color) => colorVsNumber(0, color, value).criteria.map(({ id: _id, ...rest }) => rest)),
      COLORS.flatMap((color) => CMP.map((op) => `${'byp'[color]}${op.key}`)),
    ),
  ),
  card(
    42,
    'Strictly smallest or largest',
    [
      ...COLORS.map((color) => ({
        shortLabel: `${shape(color)} smallest`,
        description: `${name(color)} is strictly smaller than both others`,
        test: (code: Code) => strictMin(code, color),
      })),
      ...COLORS.map((color) => ({
        shortLabel: `${shape(color)} largest`,
        description: `${name(color)} is strictly larger than both others`,
        test: (code: Code) => strictMax(code, color),
      })),
    ],
    ['bmin', 'ymin', 'pmin', 'bmax', 'ymax', 'pmax'],
  ),
  card(
    43,
    '▲ compared to another color',
    [...colorPair(0, 1), ...colorPair(0, 2)],
    [...pairKeys(0, 1), ...pairKeys(0, 2)],
  ),
  card(
    44,
    '■ compared to another color',
    [...colorPair(1, 0), ...colorPair(1, 2)],
    [...pairKeys(1, 0), ...pairKeys(1, 2)],
  ),
  ...(
    [
      [1, 3],
      [3, 4],
      [1, 4],
    ] as const
  ).map(([a, b], offset) =>
    card(
      45 + offset,
      `Number of ${a}s or ${b}s`,
      [...countOf(a), ...countOf(b)],
      [...[0, 1, 2, 3].map((n) => `${n}x${a}`), ...[0, 1, 2, 3].map((n) => `${n}x${b}`)],
    ),
  ),
  card(
    48,
    'Two colors compared',
    [...colorPair(0, 1), ...colorPair(0, 2), ...colorPair(1, 2)],
    [...pairKeys(0, 1), ...pairKeys(0, 2), ...pairKeys(1, 2)],
  ),
];

const cardsById = new Map(CARDS.map((c) => [c.id, c]));
const criteriaById = new Map(CARDS.flatMap((c) => c.criteria.map((criterion) => [criterion.id, criterion])));
const cardIdByCriterion = new Map(CARDS.flatMap((c) => c.criteria.map((criterion) => [criterion.id, c.id])));

/** Bit `i` is set iff the criterion passes `ALL_CODES[i]`. */
export const CRITERION_MASKS: ReadonlyMap<string, bigint> = new Map(
  CARDS.flatMap((c) => c.criteria.map((criterion) => [criterion.id, maskOf(criterion.test)])),
);

export function getCard(id: number): CriteriaCard {
  const found = cardsById.get(id);
  if (!found) throw new Error(`Unknown criteria card ${id}.`);
  return found;
}

export function getCriterion(id: string): Criterion {
  const found = criteriaById.get(id);
  if (!found) throw new Error(`Unknown criterion ${id}.`);
  return found;
}

export const criterionMask = (id: string): bigint => {
  const mask = CRITERION_MASKS.get(id);
  if (mask === undefined) throw new Error(`Unknown criterion ${id}.`);
  return mask;
};

export const cardOfCriterion = (id: string): number => {
  const cardId = cardIdByCriterion.get(id);
  if (cardId === undefined) throw new Error(`Unknown criterion ${id}.`);
  return cardId;
};
