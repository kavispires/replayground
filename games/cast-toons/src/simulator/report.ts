import { CARD_BY_ID, CARDS } from '../data/seasons';
import { ARCHETYPES, type RunConfig, type Scenario } from './config';
import { matches } from './evaluation';
import { type CellResult, type Counter, mean, quantile, wilson } from './telemetry';

export interface Metadata {
  revision: string;
  dirty: boolean;
  catalogHash: string;
  specHash: string;
  policyVersion: string;
  node: string;
}
const escapeCell = (text: string) => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
const number = (value: number | null, digits = 2) => (value === null ? 'N/A' : value.toFixed(digits));
const percent = (value: number | null) => (value === null ? 'N/A' : `${(value * 100).toFixed(1)}%`);
function interval(wins: number, games: number) {
  const ci = wilson(wins, games);
  return ci ? `${percent(wins / games)} [${percent(ci[0])}, ${percent(ci[1])}]` : 'N/A';
}
function table(headers: string[], rows: string[][]) {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map(escapeCell).join(' | ')} |`),
    '',
  ].join('\n');
}
function comparable(a: Scenario, b: Scenario, ignoreBot = false) {
  return (
    a.pack === b.pack &&
    a.difficulty === b.difficulty &&
    (ignoreBot || a.bot === b.bot) &&
    a.expansion === b.expansion &&
    a.setup.soloRules === b.setup.soloRules
  );
}
function relative(cell: CellResult, cells: CellResult[]) {
  const reference = cells.filter(
    (other) =>
      [1, 2].includes(other.scenario.season) && comparable(cell.scenario, other.scenario) && other.games,
  );
  if (new Set(reference.map((other) => other.scenario.season)).size < 2)
    return 'N/A: need matching S1 and S2 references';
  const values = reference.map((other) => other.wins / other.games);
  return `${percent(Math.min(...values))}–${percent(Math.max(...values))}`;
}
export function diagnostics(cell: CellResult, cells: CellResult[], config: RunConfig) {
  if (!cell.games) return ['No completed games; no balance interpretation is possible.'];
  if (config.games < 5000 || config.rollouts < 30 || config.profile !== 'full')
    return ['Insufficient reference sampling: exploratory output only; no balance verdict.'];
  const messages: string[] = [];
  const wr = cell.wins / cell.games;
  const primary = cell.scenario.bot === 'rollout';
  const officialScope = cell.scenario.expansion === 'core' && config.soloRules === 'default';
  if (primary && officialScope) {
    const target = { easy: [0.75, 0.85], normal: [0.55, 0.7], hard: [0.35, 0.5] }[cell.scenario.difficulty];
    if (wr < target[0] || wr > target[1])
      messages.push(`Win rate outside advisory ${percent(target[0])}–${percent(target[1])} band.`);
  }
  if (cell.scenario.difficulty === 'normal' && primary && officialScope) {
    if (wr > 0.8)
      messages.push(
        'Smart Bot >80%: inspect cheap slot expansion and Royalty generation; consider ranks +2/+3 or low-rank Base Fame -1.',
      );
    const median = quantile(cell.winningTurns, 0.5);
    if (median !== null && (median < 7.5 || median > 9.5))
      messages.push(
        'Winning-turn median outside 7.5–9.5: inspect early snowballing or slow late-game payoffs.',
      );
    if (cell.turns && cell.deadTurns / cell.turns >= 0.08)
      messages.push('Dead turns >=8%: inspect early Fame variance and low-Fame economy.');
    const size = mean(cell.winningSize);
    const range = cell.scenario.season === 3 ? [7.5, 9] : [6.5, 8];
    if (size !== null && (size < range[0] || size > range[1]))
      messages.push(
        'Winning studio size outside the season target: inspect stackers, FLY, and slot efficiency.',
      );
    for (const [turn, low, high] of [
      [1, 4, 6],
      [3, 9, 12],
      [5, 15, 18],
      [7, 22, 26],
    ]) {
      const fame = quantile(cell.fame[turn] ?? {}, 0.5);
      if (fame !== null && (fame < low || fame > high))
        messages.push(
          `Turn ${turn} median outside ${low}–${high}: inspect ramp/enablers before changing capstones.`,
        );
    }
    for (const bot of ['random', 'greedy']) {
      const baseline = cells.find(
        (other) =>
          other.scenario.season === cell.scenario.season &&
          comparable(cell.scenario, other.scenario, true) &&
          other.scenario.bot === bot &&
          other.games,
      );
      if (baseline) {
        const gap = wr - baseline.wins / baseline.games;
        if (gap < 0.2 || gap > 0.35)
          messages.push(
            `Skill gap vs ${bot} is ${percent(gap)}, outside advisory +20%–35%; inspect autopilot power or punishing synergy dependence.`,
          );
      }
    }
    const t7 = cell.fame[7] ?? {};
    if ((quantile(t7, 0.9) ?? 0) - (quantile(t7, 0.1) ?? 0) >= 26)
      messages.push(
        'Extreme T7 spread: inspect Spotlight/position dependence and availability of control cards.',
      );
  }
  const archetype = ARCHETYPES.find((id) => id === cell.scenario.bot);
  if (archetype) {
    const baseline = cells.find(
      (other) =>
        other.scenario.season === cell.scenario.season &&
        comparable(cell.scenario, other.scenario, true) &&
        other.scenario.bot === 'rollout' &&
        other.games,
    );
    const eligible = CARDS.some((card) => card.season === cell.scenario.season && matches(card, archetype));
    if (!eligible)
      messages.push('No matching seasonal archetype cards; do not infer a failed synergy from this cell.');
    else if (baseline && Math.abs(wr - baseline.wins / baseline.games) > 0.08)
      messages.push(
        'Archetype differs from general Rollout by >8 percentage points; a >12-point deficit suggests too few accessible enablers/payoffs.',
      );
  }
  if (cell.scenario.bot === 'random' && cell.scenario.difficulty === 'normal' && wr > 0.2)
    messages.push('Random Bot >20%: inspect inflated unconditional Fame.');
  for (const [id, card] of Object.entries(cell.cards)) {
    const name = CARD_BY_ID.get(id)?.name ?? id;
    if (card.opportunities >= 100) {
      const pick = card.hires / card.opportunities;
      if (pick < 0.05 || pick > 0.85)
        messages.push(`${name}: pick-rate outlier ${percent(pick)}; inspect dead-card/auto-pick incentives.`);
    }
    if (card.ownedGames >= 100 && Math.abs(card.ownedWins / card.ownedGames - wr) > 0.1)
      messages.push(
        `${name}: observational GID beyond ±10 points; inspect rank, taxation, and selection bias before tuning.`,
      );
    if (
      card.abilities >= 100 &&
      (card.activated / card.abilities < 0.45 || card.activated / card.abilities > 0.85)
    )
      messages.push(
        `${name}: activation rate outside 45%–85%; inspect whiffs, mandatory effects, and optional declines.`,
      );
  }
  if ((mean(cell.metrics['fly-overflow-rate']) ?? 0) > 0.5)
    messages.push('FLY overflow >50%: inspect Sky occupancy and supporting cards.');
  if ((mean(cell.metrics['board-lock-rate']) ?? 0) > 0.1)
    messages.push('Frequent fewer-than-two fresh deals: inspect hibernation board-lock.');
  if (primary && cell.scenario.difficulty === 'hard' && officialScope) {
    const easy = cells.find(
      (other) =>
        other.scenario.season === cell.scenario.season &&
        other.scenario.pack === cell.scenario.pack &&
        other.scenario.bot === 'rollout' &&
        other.scenario.expansion === 'core' &&
        other.scenario.difficulty === 'easy',
    );
    if (easy && easy.wins / easy.games >= 0.75 && wr < 0.35)
      messages.push('Strong Easy / weak Hard: inspect slow early ramp and access to enablers.');
  }
  return messages.length
    ? messages
    : ['No configured advisory red flags at this sample size; this is not proof of balance.'];
}

export function renderReport(
  config: RunConfig,
  metadata: Metadata,
  cells: CellResult[],
  expectedCells: number,
  error?: string,
) {
  const ordered = [...cells].sort((a, b) => a.scenario.id.localeCompare(b.scenario.id));
  const complete =
    !error && cells.length === expectedCells && cells.every((cell) => cell.games === config.games);
  const reference =
    config.profile === 'full' && config.games >= 5000 && config.rollouts >= 30 && config.rollouts <= 50;
  const lines = [
    '# Cast Toons — Solo Benchmark Results',
    '',
    `**Status:** ${error ? 'FAILED / PARTIAL' : complete ? 'Complete' : 'RUNNING / PARTIAL'}. ` +
      `**Sample:** ${reference ? 'Reference-sized' : 'SMOKE / EXPLORATORY — not a balance verdict'}.`,
    `Completed cells: ${cells.length}/${expectedCells}; games per cell: ${config.games}; forecasts per plan: ${config.rollouts}.`,
    '',
    '## Reproducibility and rules',
    '',
    `- Profile: ${config.profile}; master seed: ${config.seed}; workers: ${config.workers}; policy: ${metadata.policyVersion}.`,
    `- Revision: ${metadata.revision}${metadata.dirty ? ' (dirty working tree)' : ''}; Node: ${metadata.node}.`,
    `- Catalog SHA-256: \`${metadata.catalogHash}\`; benchmark spec SHA-256: \`${metadata.specHash}\`.`,
    `- Seasons: ${config.seasons.join(', ')}; packs: ${config.packs.join(', ')}; difficulties: ${config.difficulties.join(', ')}.`,
    `- Bots: ${config.bots.join(', ')}; Solo Rules: ${config.soloRules}; expansion selection: ${config.expansions}.`,
    '- Option B: spend mature Royalties only at Check Fame when Toon supply < existing Market vacancies + 2. Limit 3, except active Unicorn may spend all. No Final Flip, no retroactive hire qualification.',
    '- Tarsier follows the updated compendium: mandatory reroll; old/new value only for itself; the new die is shared by other Spotlight cards.',
    '- Game RNG, bot randomness, and forecasts use separate seeded streams. Bots do not inspect hidden Toon order, hidden setup discards, or actual future shuffle order.',
    '- Core, each eligible Button-only scenario, and matching Cameo-only scenarios are separate. S1/S2 envelopes match pack, difficulty, bot, expansion class, and Solo Rules.',
    '- Random samples currently observable legal nonempty action plans uniformly; new draws/refills end that planning window. Greedy uses static generic-board EV.',
    '- Static EV: mean per-card scored Fame across 36 generic slot/die boards; utility priors: FLY +1.5, stacking +1, hibernation +1.5, recall/wake +1, dismissal +0.6, Royalty generation +0.8, control/Button +0.5. Self-face-down cards use 25% of base, plus 1 for Bat stacking; flip/payment penalties are explicit in evaluation.ts.',
    '- Rollout: early E[Fame] +1.5×starters dismissed +0.8×Royalties gained +0.5×synergy seed; mid E[Fame]+12×P(win); end (floor(Toon/3) <=3) P(win), then E[Fame]. Archetypes add +2.5 per matching hire.',
    '- Confidence intervals are 95% Wilson intervals. Card GID is ownership-associated win rate minus this cell baseline, not a causal effect. Repeated games/looks are exploratory, not multiplicity-corrected.',
    '- Fame curves include only games reaching that turn; Button recounts replace the same-round score. Dead turns count actual Market rounds, excluding a winning cast with no Market.',
    '- Pick opportunities are distinct card-instance/round legally affordable windows; free ability hires are separate. Trigger metrics concern executed reveal/event/post-grid effects, not repeated passive scoring; offered choices and declines are distinguished.',
    '- Grid size counts final studio cards including face-down/retained cards; face-up size is shown separately. First-cast fresh reveals diagnose hibernation board-lock. SWAP delta is immediate board Fame, not long-term causal value.',
    '- Absolute healthy targets apply to Normal core/default Rollout unless a difficulty is specified. Targets are advisory and can disagree; no card tuning is automatic.',
    '',
    '```sh',
    `yarn benchmark --profile ${config.profile} --seasons ${config.seasons.join(',')} --packs ${config.packs.join(',')} --difficulties ${config.difficulties.join(',')} --bots ${config.bots.join(',')} --solo-rules ${config.soloRules} --expansions ${config.expansions} --games ${config.games} --rollouts ${config.rollouts} --seed ${config.seed} --workers ${config.workers}`,
    '```',
    '',
  ];
  if (error) lines.push('## Execution failure', '', '```text', error.replaceAll('```', "'''"), '```', '');
  lines.push(
    '## Advisory targets',
    '',
    table(
      ['Metric', 'Reference target'],
      [
        ['Easy / Normal / Hard win rate', '75–85% / 55–70% / 35–50%'],
        ['Smart minus Random/Greedy; archetype minus Smart', '+20–35 points; within ±5–8 points'],
        ['Median winning turn', '7.5–9.5'],
        ['Median Fame T1 / T3 / T5 / T7', '4–6 / 9–12 / 15–18 / 22–26'],
        ['Dead Market rounds', '<8%'],
        ['Studio size at win', '6.5–8.0; S3 7.5–9.0'],
        ['Card pick rate', '15–70%; extreme <5% / >85%'],
        ['Observational card GID', 'Within ±8 points; investigate beyond ±10'],
        ['Ability activation rate', '45–85%, interpreted by ability type'],
      ],
    ),
    '## Overview',
    '',
    table(
      [
        'Scenario',
        'Games',
        'Win rate [95% CI]',
        'Median winning turn',
        'Dead turns',
        'Grid / face-up at win',
        'Matched S1/S2 WR envelope',
      ],
      ordered.map((cell) => [
        cell.scenario.id,
        String(cell.games),
        interval(cell.wins, cell.games),
        number(quantile(cell.winningTurns, 0.5)),
        percent(cell.turns ? cell.deadTurns / cell.turns : null),
        `${number(mean(cell.winningSize))} / ${number(mean(cell.winningFaceUp))}`,
        relative(cell, ordered),
      ]),
    ),
  );
  for (const cell of ordered) {
    lines.push(
      `## ${cell.scenario.id}`,
      '',
      '### Calibration and diagnostics',
      '',
      ...diagnostics(cell, ordered, config).map((text) => `- ${text}`),
      '',
      table(
        ['Comparator', 'Win-rate gap'],
        ['random', 'greedy', 'rollout'].map((bot) => {
          const other = ordered.find(
            (other) =>
              other.scenario.season === cell.scenario.season &&
              other.scenario.bot === bot &&
              comparable(cell.scenario, other.scenario, true) &&
              other.games,
          );
          return [
            bot,
            other && cell.games ? percent(cell.wins / cell.games - other.wins / other.games) : 'N/A',
          ];
        }),
      ),
      '### Fame curve',
      '',
      table(
        ['Turn', 'Games reaching turn', 'P10', 'Median', 'P90'],
        Object.entries(cell.fame).map(([turn, histogram]) => [
          turn,
          String(Object.values(histogram).reduce((a, b) => a + b, 0)),
          number(quantile(histogram, 0.1)),
          number(quantile(histogram, 0.5)),
          number(quantile(histogram, 0.9)),
        ]),
      ),
      '### Season and expansion counters',
      '',
      table(
        ['Counter', 'Mean / rate', 'Samples'],
        Object.entries(cell.metrics)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, counter]: [string, Counter]) => [key, number(mean(counter)), String(counter.n)]),
      ),
      '### Card telemetry',
      '',
      table(
        [
          'Card',
          'Affordable / hired / all acquired',
          'Pick rate [95% CI]',
          'Owned games',
          'Ownership WR [95% CI]',
          'GID Δ',
          'Reveals / abilities / effective / whiffs',
          'Activation rate',
          'Offered / declined / suppressed',
          'Self-flip rate',
        ],
        Object.entries(cell.cards)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([id, card]) => [
            CARD_BY_ID.get(id)?.name ?? id,
            `${card.opportunities} / ${card.hires} / ${card.acquired}`,
            interval(card.hires, card.opportunities),
            String(card.ownedGames),
            interval(card.ownedWins, card.ownedGames),
            card.ownedGames && cell.games
              ? percent(card.ownedWins / card.ownedGames - cell.wins / cell.games)
              : 'N/A',
            `${card.reveals} / ${card.abilities} / ${card.activated} / ${card.whiffs}`,
            percent(card.abilities ? card.activated / card.abilities : null),
            `${card.offered} / ${card.declined} / ${card.suppressed}`,
            percent(card.reveals ? card.selfFlips / card.reveals : null),
          ]),
      ),
      '',
    );
  }
  return `${lines.join('\n')}\n`;
}
