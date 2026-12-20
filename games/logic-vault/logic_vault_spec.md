# Logic Vault — Design Specification

> Logic Vault is Replayground's solo remake of _Turing Machine_. This is the original build spec it was
> implemented from; the code lives in `src/` (engine in `src/engine`, reducer and stores in `src/state`).
> Differences from the spec: state is a zustand store around the pure reducer, tests sit next to the code,
> and the generator also rejects puzzles a rule-aware player could solve before asking anything.

---

## Original specification: Turing Machine (Solo Edition)

> **How to use this file:** Drop this file into your repository (e.g., `docs/TURING_MACHINE_SPEC.md`). Review the **Product Defaults** table in Section 2, adjust any checkbox you want to change, and then feed the **Phased Copilot Prompts** in Section 11 to GitHub Copilot one phase at a time.

---

## 1. Project Overview

This specification describes a **solo digital recreation** of the deduction board game _Turing Machine_ (originally designed by Yoann Levet and Fabien Gridel).

In the physical game, 45 punch cards and 95 verification cards act as a clever analog lookup table for the $5^3 = 125$ possible boolean answers. In software, we eliminate the physical cards completely and evaluate every rule directly in code using precomputed 125-bit bitmasks.

### Core Goals

- Playable **solo** in a web/mobile app with zero paper required.
- **Built-in deterministic puzzle generator** (seeded) that strictly guarantees a **unique solution** and **no redundant Verifiers**.
- Faithful to the official rulebook, including **Classic**, **Extreme**, **Nightmare**, **Handicap**, and optional **Beat the Machine** AI par scoring.
- Cleanly decoupled into **Static Data**, **Pure Logic Engine** (100% unit-testable, zero UI dependencies), and **UI / State**.

### Intellectual Property Note

Game mechanics and mathematical rules are not copyrightable, but the name _Turing Machine_, its logo, and its artwork are copyrighted by Le Scorpion Masqué. If you ever publish this app publicly, use original branding, titles, and iconography (e.g., _Logic Vault_, _Codebreaker 125_, or _Proto-Verifier_).

---

## 2. Product Defaults (Configure Before Coding)

Because a few design choices are subjective, sensible defaults are pre-selected below. **Copilot should follow the checked `[x]` options** unless you change them first.

| Decision                      | Default Choice                                                       | Alternatives                                             |
| :---------------------------- | :------------------------------------------------------------------- | :------------------------------------------------------- |
| **Solo wrong final guess**    | `[x]` **Strict (Instant Game Over)** — matches official rulebook     | `[ ]` Allow retries with a mistake counter / penalty     |
| **Note-taking assistance**    | `[x]` **Manual + Optional Auto-Assist Toggle** (off by default)      | `[ ]` Strictly manual only / `[ ]` Auto-assist always on |
| **Game modes in v1**          | `[x]` **Classic first**, Extreme & Nightmare in Phase 6              | `[ ]` Classic only                                       |
| **Puzzle generation**         | `[x]` **Endless seeded random + Daily Challenge** (date as seed)     | `[ ]` Endless random only                                |
| **AI "Beat the Machine" par** | `[x]` **Included as Phase 6** (optional Web Worker)                  | `[ ]` Omit AI solver                                     |
| **Tech stack**                | `[x]` **TypeScript + React + Tailwind CSS** (Vitest for unit tests)  | _(Adapt UI layer to your existing app stack)_            |
| **Persistence**               | `[x]` **LocalStorage** (stats, current game state, daily completion) | `[ ]` Backend / none                                     |

---

## 3. Complete Game Rules (Digital Specification)

### 3.1 Domain & Code Space

- A **code** is an ordered tuple of 3 digits, each from $1$ to $5$.
- Total possible codes: $5^3 = 125$ (`111` through `555`).
- Always pair **color and shape** for accessibility and clarity:
  - **Index 0 (`B`):** Blue Triangle (`▲`)
  - **Index 1 (`Y`):** Yellow Square (`■`)
  - **Index 2 (`P`):** Purple Circle (`●`)

### 3.2 Verifiers & Criteria

- Each puzzle has $k$ active **Verifiers**, where $k \in \{4, 5, 6\}$, labeled `A`, `B`, `C`, `D`, `E`, `F`. Unused slots are hidden or visually disabled.
- Each Verifier displays **one Criteria Card** (in Classic/Nightmare) or **two Criteria Cards** (in Extreme).
- Each Criteria Card lists between $2$ and $9$ possible rules (**Criteria**).
- **Secretly**, each Verifier enforces **exactly one** active criterion for the entire game.
- **Critical distinction:** When you question a Verifier, it does **not** check your proposal against the secret code. It checks whether your proposal satisfies **that Verifier's hidden criterion**.

### 3.3 The Solo Round Loop

1. **Compose Proposal:** Select a 3-digit code `[B, Y, P]` where each digit is in $\{1, 2, 3, 4, 5\}$. Repeating a previous round's proposal is technically allowed, though rarely useful.
2. **Question Verifiers ($0$ to $3$ times):**
   - Click a Verifier to test your current proposal against its hidden criterion.
   - **Proposal Lock:** The moment you ask your **first** question in a round, your proposal is **locked** for the rest of that round. You cannot change digits until you start a new round.
   - **Response:** Returns **`PASS` (`✓`)** if `activeCriterion.test(proposal) === true`, or **`FAIL` (`✗`)** otherwise.
   - **Round Cap:** You may ask **at most $3$ questions per round**. You may ask **fewer** ($1$ or $2$, or even $0$) before ending the round.
   - **No Duplicate Queries:** You cannot question the same Verifier twice in the same round with the same proposal.
   - **Note on re-querying in later rounds:** You _are_ allowed to query the same Verifier again in a **later** round with a different proposal.
3. **Deduce:** Update your personal note sheet (cross out eliminated digits and toggle criteria states).
4. **End Round or Submit Final Guess:**
   - **Next Round:** Clears/unlocks the proposal picker, increments the round counter, and resets the round's question count to $0$.
   - **Submit Final Guess:** Open a confirmation modal to enter your secret 3-digit code. (Can be done at any time, even after $0$ questions in the current round.)
     - **Win:** Guess matches `puzzle.solution`. Record score as `(rounds, totalQuestions)`.
     - **Loss (Strict):** Guess does not match `puzzle.solution`. Game ends immediately and reveals the solution and every Verifier's hidden criterion.

### 3.4 Scoring

- Primary metric: **Fewest rounds**.
- Tie-breaker: **Fewest total questions asked**.
- _(Optional "Beat the Machine")_ You win against the Machine if `(playerRounds < parRounds)` OR `(playerRounds === parRounds && playerQuestions <= parQuestions)`.

### 3.5 Additional Modes

- **Extreme Mode:** Each Verifier displays **2 distinct Criteria Cards** side by side. Only **1 single criterion** across both cards combined is active.
- **Nightmare Mode:** The player sees the $k$ Verifier buttons (`A`–`F`) and the $k$ Criteria Cards in a **separate shuffled list**. The player does **not** know which Criteria Card belongs to which Verifier slot.
- **Handicap Mode:** On **Round 1 only**, pre-fill $1$ or $2$ question slots as "used" (leaving only $2$ or $1$ questions available on the opening round).

---

## 4. Rulebook Edge Cases & "The X Paradox"

Copilot **must** implement these exact semantics and write dedicated unit tests for every single one:

1. **Card 20 — Repetitions:**
   - `none`: all 3 digits are distinct (e.g., `125`).
   - `pair`: exactly one digit appears twice (e.g., `121`, `335`).
   - `triple`: all 3 digits are identical (e.g., `222`).
2. **Card 21 — Exact Pair:**
   - `true` (has a pair): **exactly two** digits are identical (e.g., `313`).
   - `false` (no pair): all distinct (`231`) **OR** all three identical (`333`). **A triple is NOT a pair.**
3. **Card 22 — Ascending / Descending Order:**
   - Strictly monotonic only.
   - `ascending`: $B < Y < P$ (e.g., `135`).
   - `descending`: $B > Y > P$ (e.g., `541`).
   - `neither`: anything else, including ties like `223` or `444`.
4. **Card 24 — Consecutive Increasing (Adjacent Only):**
   - Checks adjacent pairs `(B, Y)` and `(Y, P)` for `second === first + 1`.
   - `3-digit`: $Y = B + 1$ and $P = Y + 1$ (e.g., `345`).
   - `2-digit`: exactly one adjacent pair satisfies `second === first + 1` (e.g., `312`, `235`).
   - `none`: neither adjacent pair increases by $1$ (e.g., `132` is `none` because `1` and `2` are not adjacent; `135` is `none` because they are not consecutive).
5. **Card 25 — Consecutive Increasing OR Decreasing (Adjacent Only):**
   - Checks `Math.abs(second - first) === 1` for `(B, Y)` and `(Y, P)`.
   - `3-digit`: strictly `123`/`345` OR `321`/`543` — i.e., `(Y - B === 1 && P - Y === 1) || (Y - B === -1 && P - Y === -1)`. _(Note: `121` or `232` has two consecutive steps, NOT a 3-digit sequence, so check direction! In `121`, `12` is a 2-digit sequence, so `121` counts as `2-digit`.)_
   - `2-digit`: at least one adjacent pair differs by $\pm 1$, but not a 3-digit monotonic consecutive run (e.g., `312`, `254`, `121`).
   - `none`: neither adjacent pair differs by $\pm 1$ (e.g., `135`, `531`).
6. **Cards 14–15 vs. Cards 34–35 (Smallest / Largest):**
   - **Cards 14–15 are STRICT:** `B` is smallest means $B < Y$ and $B < P$. On a code like `113`, **no** color passes Card 14.
   - **Cards 34–35 allow TIES:** `B` is smallest means $B \le Y$ and $B \le P$. On `113`, **both** `B` and `Y` pass Card 34.
7. **Overlapping Criteria ("The X Paradox"):**
   - On Standard cards (`1–25`), criteria on a single card are **mutually exclusive** (`mutuallyExclusive: true`). Every code passes at most one criterion on the card.
   - On Advanced cards (`26–48`), criteria often **overlap** (`mutuallyExclusive: false`). For example, on Card 36, the code `444` (sum $= 12$) is a multiple of **both** $3$ and $4$. On Card 26 (`? < 3`), the code `125` passes **both** `B < 3` and `Y < 3`.
   - **Auto-assist & solver rule:** NEVER eliminate all other criteria just because one returned `PASS`. Always apply the exact filter:
     - If `PASS`: eliminate any criterion `c` where `c.test(proposal) === false`.
     - If `FAIL`: eliminate any criterion `c` where `c.test(proposal) === true`.

---

## 5. System Architecture & File Structure

Keep the engine completely pure (no React imports, no `Math.random()`, no `window`/`localStorage`).

```text
src/
├── engine/
│   ├── types.ts          # All TypeScript interfaces & types
│   ├── codes.ts          # 125 codes list, index helpers, BigInt bitmask helpers
│   ├── cards.ts          # All 48 Criteria Cards + precomputed bitmasks
│   ├── prng.ts           # Deterministic seeded PRNG (hash + mulberry32)
│   ├── generator.ts      # Seeded puzzle generator (uniqueness + minimality)
│   ├── solver.ts         # (Phase 6) AI solver for "Beat the Machine" par score
│   └── __tests__/
│       ├── cards.test.ts     # Unit tests for all 48 cards & edge cases
│       ├── generator.test.ts # 500-puzzle invariant tests per difficulty
│       └── solver.test.ts    # AI solver accuracy & speed tests
├── state/
│   ├── gameReducer.ts    # Pure state machine for solo play & scratchpad
│   └── useGameStore.ts   # Hook wrapping reducer + LocalStorage persistence
├── components/
│   ├── HeaderBar.tsx         # Seed, Mode, Round/Question counter, New Game
│   ├── VerifierBoard.tsx     # Grid of active Verifiers (A–F) + Criteria Cards
│   ├── CriteriaCardView.tsx  # Single card with clickable 3-state criterion chips
│   ├── ProposalPicker.tsx    # 3-digit [▲, ■, ●] selector + lock indicator
│   ├── HistoryTable.tsx      # Past rounds, proposals, and ✓/✗ results
│   ├── NoteSheet.tsx         # 3×5 digit elimination grid + freeform notes
│   ├── FinalGuessModal.tsx   # Submit final code with confirmation
│   └── EndGameModal.tsx      # Win/Loss summary, par score, full reveal
└── App.tsx
```

---

## 6. Complete TypeScript Data Model

```ts
// src/engine/types.ts

export type Digit = 1 | 2 | 3 | 4 | 5;
export type Code = readonly [Digit, Digit, Digit]; // [Blue ▲, Yellow ■, Purple ●]
export type ColorIndex = 0 | 1 | 2;
export type VerifierLabel = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export type Difficulty = 'easy' | 'standard' | 'hard';
export type GameMode = 'classic' | 'extreme' | 'nightmare';
export type Handicap = 0 | 1 | 2;

export type NoteMark = 'neutral' | 'eliminated' | 'confirmed';

export interface Criterion {
  id: string; // e.g. "c04_y_lt_4"
  shortLabel: string; // e.g. "■ < 4"
  description: string; // e.g. "Yellow is less than 4"
  test: (code: Code) => boolean;
}

export interface CriteriaCard {
  id: number; // 1..48
  tier: 'standard' | 'advanced'; // 1..25 = standard, 26..48 = advanced
  title: string; // e.g. "Yellow compared to 4"
  mutuallyExclusive: boolean; // false for overlapping cards (mostly 26..48)
  criteria: readonly Criterion[];
}

export interface ActiveVerifier {
  label: VerifierLabel;
  cardIds: readonly number[]; // length 1 in Classic/Nightmare, 2 in Extreme
  activeCriterionId: string; // HIDDEN from UI until game ends
}

export interface ParScore {
  rounds: number;
  questions: number;
}

export interface Puzzle {
  seed: string;
  mode: GameMode;
  difficulty: Difficulty;
  verifierCount: 4 | 5 | 6;
  solution: Code; // HIDDEN from UI until game ends
  verifiers: readonly ActiveVerifier[];
  shuffledCardIds?: readonly number[]; // Used in Nightmare mode
  par?: ParScore;
}

export interface QuestionRecord {
  verifier: VerifierLabel;
  passed: boolean;
}

export interface RoundRecord {
  roundNumber: number; // 1-based
  proposal: Code;
  questions: readonly QuestionRecord[];
  handicapSlots: number; // 0, 1, or 2 (only > 0 on round 1)
}

export interface NoteSheetState {
  // Eliminated digits per color: digitEliminated[colorIndex][digit]
  digitEliminated: Record<ColorIndex, Record<Digit, boolean>>;
  // Keyed by `${verifierLabel}:${criterionId}` (or `card:${cardId}:${criterionId}` in Nightmare)
  criterionMarks: Record<string, NoteMark>;
  freeformNotes: string;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface GameState {
  puzzle: Puzzle;
  handicap: Handicap;
  autoAssist: boolean;
  status: GameStatus;
  rounds: readonly RoundRecord[];
  currentProposal: Code;
  currentRoundQuestions: readonly QuestionRecord[];
  finalGuess: Code | null;
  notes: NoteSheetState;
}
```

### Reducer Actions (`gameReducer.ts`)

- `SET_PROPOSAL_DIGIT`: `{ color: ColorIndex; digit: Digit }` — **Ignored** if `currentRoundQuestions.length > 0` or `status !== 'playing'`.
- `ASK_VERIFIER`: `{ label: VerifierLabel }` — **Ignored** if `status !== 'playing'`, already asked `label` this round, or `currentRoundQuestions.length + activeHandicapSlots >= 3`. Evaluates `activeCriterion.test(currentProposal)`, appends to `currentRoundQuestions`, and if `autoAssist` is `true`, updates `notes.criterionMarks` (Classic/Extreme only; never auto-assist in Nightmare).
- `END_ROUND`: Pushes current round to `rounds` (only if at least 1 question was asked, or if the user explicitly confirms ending an empty round), resets `currentRoundQuestions = []`.
- `SUBMIT_GUESS`: `{ guess: Code }` — Sets `finalGuess = guess`, `status = isEqual(guess, puzzle.solution) ? 'won' : 'lost'`. If `currentRoundQuestions.length > 0`, also commits the current round to `rounds` so the final score is accurate.
- `CYCLE_CRITERION_MARK`: `{ key: string }` — Cycles `neutral -> eliminated -> confirmed -> neutral`.
- `TOGGLE_DIGIT_ELIMINATED`: `{ color: ColorIndex; digit: Digit }`.
- `TOGGLE_AUTO_ASSIST`: Flips boolean.
- `SET_FREEFORM_NOTES`: `{ text: string }`.
- `START_NEW_GAME`: `{ puzzle: Puzzle; handicap: Handicap }`.

---

## 7. Complete 48 Criteria Cards Catalog

Shorthand: `B = code[0]` (Blue ▲), `Y = code[1]` (Yellow ■), `P = code[2]` (Purple ●). `sum = B + Y + P`. `count(x) = [B, Y, P].filter(d => d === x).length`.

> _Note:_ Because this app generates its own puzzles directly from these definitions, the exact card IDs follow the standard _Turing Machine_ 48-card structure (1–25 Standard, 26–48 Advanced). You can freely tweak any card's wording or add custom cards without breaking the generator.

### Standard Cards (1–25) — All `mutuallyExclusive: true`

|   ID   | Title                    | Criteria (Exact Predicates)                                                                                                         |
| :----: | :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------- |
| **1**  | ▲ compared to 1          | `B === 1`, `B > 1`                                                                                                                  |
| **2**  | ▲ compared to 3          | `B < 3`, `B === 3`, `B > 3`                                                                                                         |
| **3**  | ■ compared to 3          | `Y < 3`, `Y === 3`, `Y > 3`                                                                                                         |
| **4**  | ■ compared to 4          | `Y < 4`, `Y === 4`, `Y > 4`                                                                                                         |
| **5**  | ▲ parity                 | `B % 2 === 0` (even), `B % 2 === 1` (odd)                                                                                           |
| **6**  | ■ parity                 | `Y % 2 === 0` (even), `Y % 2 === 1` (odd)                                                                                           |
| **7**  | ● parity                 | `P % 2 === 0` (even), `P % 2 === 1` (odd)                                                                                           |
| **8**  | Number of 1s             | `count(1) === 0`, `1`, `2`, `3`                                                                                                     |
| **9**  | Number of 3s             | `count(3) === 0`, `1`, `2`, `3`                                                                                                     |
| **10** | Number of 4s             | `count(4) === 0`, `1`, `2`, `3`                                                                                                     |
| **11** | ▲ compared to ■          | `B < Y`, `B === Y`, `B > Y`                                                                                                         |
| **12** | ▲ compared to ●          | `B < P`, `B === P`, `B > P`                                                                                                         |
| **13** | ■ compared to ●          | `Y < P`, `Y === P`, `Y > P`                                                                                                         |
| **14** | Strictly smallest        | `B < Y && B < P`, `Y < B && Y < P`, `P < B && P < Y`                                                                                |
| **15** | Strictly largest         | `B > Y && B > P`, `Y > B && Y > P`, `P > B && P > Y`                                                                                |
| **16** | Even vs. Odd count       | `evenCount > oddCount`, `oddCount > evenCount`                                                                                      |
| **17** | Number of evens          | `evenCount === 0`, `1`, `2`, `3`                                                                                                    |
| **18** | Sum parity               | `sum % 2 === 0` (even), `sum % 2 === 1` (odd)                                                                                       |
| **19** | ▲ + ■ compared to 6      | `B + Y < 6`, `B + Y === 6`, `B + Y > 6`                                                                                             |
| **20** | Repetitions              | `distinct === 3` (none), `distinct === 2` (pair), `distinct === 1` (triple)                                                         |
| **21** | Exact pair               | `distinct === 2` (1 pair), `distinct !== 2` (no exact pair)                                                                         |
| **22** | Strict order             | `B < Y && Y < P` (asc), `B > Y && Y > P` (desc), `else` (neither)                                                                   |
| **23** | Total sum vs. 6          | `sum < 6`, `sum === 6`, `sum > 6`                                                                                                   |
| **24** | Consecutive increasing   | `Y===B+1 && P===Y+1` (3), `(Y===B+1) !== (P===Y+1)` (2), `else` (none)                                                              |
| **25** | Consecutive (either dir) | `((Y-B===1 && P-Y===1) \|\| (Y-B===-1 && P-Y===-1))` (3), `Math.abs(Y-B)===1 \|\| Math.abs(P-Y)===1` (2, when not 3), `else` (none) |

### Advanced Cards (26–48) — All `mutuallyExclusive: false`

|   ID   | Title                      | Criteria (Exact Predicates)                                         |
| :----: | :------------------------- | :------------------------------------------------------------------ |
| **26** | A color is $< 3$           | `B < 3`, `Y < 3`, `P < 3`                                           |
| **27** | A color is $< 4$           | `B < 4`, `Y < 4`, `P < 4`                                           |
| **28** | A color is $= 1$           | `B === 1`, `Y === 1`, `P === 1`                                     |
| **29** | A color is $= 3$           | `B === 3`, `Y === 3`, `P === 3`                                     |
| **30** | A color is $= 4$           | `B === 4`, `Y === 4`, `P === 4`                                     |
| **31** | A color is $> 1$           | `B > 1`, `Y > 1`, `P > 1`                                           |
| **32** | A color is $> 3$           | `B > 3`, `Y > 3`, `P > 3`                                           |
| **33** | A color's parity           | `B` even, `B` odd, `Y` even, `Y` odd, `P` even, `P` odd             |
| **34** | Smallest (or tied)         | `B <= Y && B <= P`, `Y <= B && Y <= P`, `P <= B && P <= Y`          |
| **35** | Largest (or tied)          | `B >= Y && B >= P`, `Y >= B && Y >= P`, `P >= B && P >= Y`          |
| **36** | Sum is a multiple of       | `sum % 3 === 0`, `sum % 4 === 0`, `sum % 5 === 0`                   |
| **37** | Sum of two colors $= 4$    | `B + Y === 4`, `B + P === 4`, `Y + P === 4`                         |
| **38** | Sum of two colors $= 6$    | `B + Y === 6`, `B + P === 6`, `Y + P === 6`                         |
| **39** | A color vs. 1              | `B===1`, `B>1`, `Y===1`, `Y>1`, `P===1`, `P>1`                      |
| **40** | A color vs. 3              | `B<3`, `B===3`, `B>3`, `Y<3`, `Y===3`, `Y>3`, `P<3`, `P===3`, `P>3` |
| **41** | A color vs. 4              | `B<4`, `B===4`, `B>4`, `Y<4`, `Y===4`, `Y>4`, `P<4`, `P===4`, `P>4` |
| **42** | Strict smallest or largest | `B` min, `Y` min, `P` min, `B` max, `Y` max, `P` max                |
| **43** | ▲ vs. another color        | `B<Y`, `B===Y`, `B>Y`, `B<P`, `B===P`, `B>P`                        |
| **44** | ■ vs. another color        | `Y<B`, `Y===B`, `Y>B`, `Y<P`, `Y===P`, `Y>P`                        |
| **45** | Count of 1s or 3s          | `count(1) === 0, 1, 2, 3`, `count(3) === 0, 1, 2, 3`                |
| **46** | Count of 3s or 4s          | `count(3) === 0, 1, 2, 3`, `count(4) === 0, 1, 2, 3`                |
| **47** | Count of 1s or 4s          | `count(1) === 0, 1, 2, 3`, `count(4) === 0, 1, 2, 3`                |
| **48** | Two colors compared        | `B<Y`, `B===Y`, `B>Y`, `B<P`, `B===P`, `B>P`, `Y<P`, `Y===P`, `Y>P` |

---

## 8. Bitmask Engine & Puzzle Generator Specification

### 8.1 Precomputed 125-Bit Truth Tables (`codes.ts`)

Map every code `(b, y, p)` to an integer index $i \in [0, 124]$:

```ts
export const ALL_CODES: readonly Code[] = (() => {
  const list: Code[] = [];
  for (let b = 1; b <= 5; b++)
    for (let y = 1; y <= 5; y++) for (let p = 1; p <= 5; p++) list.push([b as Digit, y as Digit, p as Digit]);
  return list;
})();

export const ALL_CODES_MASK = (1n << 125n) - 1n;

export const codeToIndex = ([b, y, p]: Code): number => (b - 1) * 25 + (y - 1) * 5 + (p - 1);

export const popcount = (mask: bigint): number => {
  let count = 0;
  let m = mask;
  while (m > 0n) {
    m &= m - 1n;
    count++;
  }
  return count;
};

export const isPowerOfTwo = (mask: bigint): boolean => mask > 0n && (mask & (mask - 1n)) === 0n;
```

At module load, compute `CRITERION_MASKS: Map<string, bigint>` once. Bit `i` is `1n` iff `criterion.test(ALL_CODES[i])` is `true`.

### 8.2 Deterministic Seeded PRNG (`prng.ts`)

Use `cyrb128` (or `xmur3`) to hash any string seed into a 32-bit integer, then `mulberry32` to return floats in $[0, 1)$. This ensures identical seeds always produce identical puzzles across browsers and enables **Daily Challenges** (e.g., `seed = "daily-2026-12-21"`).

### 8.3 Difficulty Presets

| Difficulty | Verifier Count ($k$) | Allowed Card IDs | Notes                                                                                  |
| :--------- | :------------------: | :--------------: | :------------------------------------------------------------------------------------- |
| `easy`     |         $4$          |      `1–20`      | Gentle introductory cards, mutually exclusive                                          |
| `standard` |      $4$ or $5$      |      `1–25`      | Full classic board-game feel                                                           |
| `hard`     |   $4$, $5$, or $6$   |      `1–48`      | Mix of standard and overlapping advanced cards (require at least 2 cards from `26–48`) |

### 8.4 Strict Generator Invariants

Every generated puzzle **must** satisfy both rulebook guarantees:

1. **Unique Solution:**

   $$
   \text{popcount}\left(\bigcap_{i=0}^{k-1} M_i\right) = 1
   $$
2. **Minimality (No Redundant Verifiers):** For every $i \in \{0, \dots, k-1\}$,

   $$
   \text{popcount}\left(\bigcap_{j \ne i} M_j\right) \ge 2
   $$

   _(Why: Advanced players rely on knowing every single Verifier is strictly necessary to eliminate dead-end hypotheses.)_

### 8.5 Generation Algorithm (Solution-First)

1. Initialize PRNG from `seed`.
2. Choose $k$ (either explicitly passed or sampled from the difficulty preset).
3. Repeat up to `maxAttempts` (e.g., `20_000`): a. Pick a random `solutionIndex` in `[0, 124]` and set `solBit = 1n << BigInt(solutionIndex)`. b. Filter eligible cards to those that have **at least one** criterion `c` where `(mask(c) & solBit) !== 0n` and `mask(c) !== ALL_CODES_MASK` (never pick a tautology). c. If fewer than $k$ eligible cards remain, continue. d. _(Optional quality check for `hard`)_ Ensure at least 2 sampled cards are from `26–48`. e. Sample $k$ distinct cards. For each card, pick one valid criterion matching `solBit`. f. **Check Uniqueness:** Compute `fullMask = masks.reduce((a, b) => a & b, ALL_CODES_MASK)`. If `fullMask !== solBit` (not unique), continue. g. **Check Minimality:** For each `i` from `0` to `k - 1`, compute `withoutI` (AND of all masks except `i`). If `isPowerOfTwo(withoutI)` (i.e., `popcount === 1`), continue. h. **Build Puzzle:**
   - Assign labels `A`, `B`, `C`, ...
   - **Extreme mode:** For each Verifier, sample 1 decoy card from the remaining unused eligible cards and attach it so `cardIds.length === 2` (shuffle the 2 IDs so the true card isn't always first).
   - **Nightmare mode:** Store `shuffledCardIds` as a PRNG-shuffled copy of all `k` card IDs.
   - Return the `Puzzle`.
4. If `maxAttempts` is exceeded, throw a descriptive error (with 48 cards and $k \le 6$, generation typically succeeds in $1$–$50$ attempts, taking $< 5\text{ ms}$).

---

## 9. Optional AI Solver ("Beat the Machine" Par Score)

To compute `puzzle.par = { rounds, questions }`:

- **State:** Maintain a list of remaining valid criteria for each Verifier: `candidates[0..k-1]`.
- **Goal:** Determine the unique `code` such that **all** remaining valid criteria combinations (that also satisfy uniqueness & minimality, if you want a "meta-aware" bot) agree on that single `code`.
- **Round loop (max 10 rounds safety cap):**
  1. For each of the 125 possible proposals `p`, evaluate the top `3` Verifiers that still have `candidates[i].length > 1`, scoring each `(p, verifier)` by **worst-case split** `Math.max(passCount, failCount)` (lower is better; `0` means no info, skip it).
  2. Pick the proposal `p` with the best combined score across up to 3 Verifiers.
  3. Ask the chosen Verifiers **one by one** (highest information gain first). After each answer, prune `candidates[i]` using the exact `PASS`/`FAIL` rule.
  4. **Early stop:** Immediately check if only $1$ code remains consistent across all Verifiers. If so, stop asking questions and return `{ rounds, questions }`.
- **Performance:** Run in a **Web Worker** (or asynchronously after rendering the puzzle) for 6-verifier Hard/Extreme puzzles so the UI never blocks.

---

## 10. UX, UI & Interactive Note Sheet Specification

### 10.1 Layout Wireframe (Desktop)

```text
+-------------------------------------------------------------------+
| [LOGO]   Seed: #daily-2026-12-21   Mode: Classic (Standard)       |
| Round 2 | Questions: 4 | Par: 3R / 7Q   [Auto-Assist: OFF] [New]  |
+-------------------------------------------------------------------+
| VERIFIERS                                                         |
| +-------------+  +-------------+  +-------------+  +-------------+ |
| | [A] Ask ✓   |  | [B] Ask     |  | [C] Ask ✗   |  | [D] Ask     | |
| | Card 4      |  | Card 9      |  | Card 11     |  | Card 14     | |
| | [■ < 4]     |  | [0× 3s]     |  | [▲ < ■]     |  | [▲ min]     | |
| | [■ = 4]     |  | [1× 3s]     |  | [▲ = ■]     |  | [■ min]     | |
| | [■ > 4]     |  | [2× 3s]     |  | [▲ > ■]     |  | [● min]     | |
| |             |  | [3× 3s]     |  |             |  |             | |
| +-------------+  +-------------+  +-------------+  +-------------+ |
+-----------------------------------+-------------------------------+
| PROPOSAL & HISTORY                | INTERACTIVE NOTE SHEET        |
| Proposal (Locked: 2/3 asked):     |    ▲    ■    ●                |
|   [▲ 4]   [■ 2]   [● 1]           |    5   [5]   5  (click to X)  |
|   [End Round]  [Submit Guess]     |    4    4    4                |
|                                   |    3    3    3                |
| Round | Code  | A | B | C | D     |    2    2    2                |
|   1   | 3 3 2 | ✓ |   | ✗ | ✗     |    1    1   [1]               |
|   2   | 4 2 1 | ✓ |   | ✗ |       |                               |
|                                   | Notes: [____________________] |
+-----------------------------------+-------------------------------+
```

### 10.2 Key UX Details

- **Clickable Criteria Chips:** Every criterion inside a card is a button that cycles through:
  1. `neutral` (default subtle border)
  2. `eliminated` (dimmed + strikethrough)
  3. `confirmed` (highlighted green border + check icon)
- **Proposal Lock Clarity:** Once 1 question is asked, show a lock badge on the proposal picker and disable digit changes with a tooltip: _"Proposal locked for this round. End round to change it."_
- **Color + Shape Accessibility:** Never rely on color alone. Always render `▲` (blue `#2563EB`), `■` (amber `#D97706`), and `●` (purple `#7C3AED`).
- **Endgame Reveal Modal:** Show whether the player won/lost, their final guess vs. the true code, their `(rounds, questions)` vs. Par, and a full breakdown of every Verifier's hidden criterion with a short proof showing it passes the solution.
- **Mobile Responsiveness:** Stack the Verifiers in a 1- or 2-column grid, keep the Proposal Picker sticky at the bottom, and put the Note Sheet & History in swipeable tabs or a collapsible drawer.

---

## 11. Phased Copilot Implementation Plan & Prompts

Copy and paste **one prompt at a time** into GitHub Copilot Chat. Verify each phase passes tests before moving to the next.

### Phase 1 — Core Data, Masks & 48 Cards

> **Prompt:** Read `docs/TURING_MACHINE_SPEC.md` (Sections 4, 5, 6, 7, and 8.1). Implement `src/engine/types.ts`, `src/engine/codes.ts`, and `src/engine/cards.ts` with all 48 Criteria Cards and precomputed 125-bit `BigInt` truth tables. Then write comprehensive Vitest unit tests in `src/engine/__tests__/cards.test.ts` verifying every card, especially the edge cases in Section 4 (Cards 14–15, 20, 21, 22, 24, 25, 34–35, and 36). Do not build any UI yet.

### Phase 2 — Seeded PRNG & Puzzle Generator

> **Prompt:** Read `docs/TURING_MACHINE_SPEC.md` (Section 8.2–8.5). Implement `src/engine/prng.ts` (string hash + `mulberry32`) and `src/engine/generator.ts` using the solution-first algorithm with strict **Unique Solution** and **Minimality** checks. Support `easy`, `standard`, and `hard` difficulties as well as `classic`, `extreme`, and `nightmare` modes. Write unit tests in `src/engine/__tests__/generator.test.ts` that generate 200 puzzles per difficulty and assert 100% pass uniqueness, minimality, and deterministic seeding.

### Phase 3 — Game State Machine & Persistence

> **Prompt:** Read `docs/TURING_MACHINE_SPEC.md` (Sections 2, 3, and 6). Implement `src/state/gameReducer.ts` and `src/state/useGameStore.ts` (with LocalStorage persistence). Enforce all rules: proposal locks after the 1st question, max 3 questions per round (accounting for Round 1 handicap), no querying the same Verifier twice in one round, strict solo endgame on wrong final guess, and optional `autoAssist` using the exact non-exclusive filtering rule. Add unit tests for the reducer.

### Phase 4 — Playable Core UI

> **Prompt:** Read `docs/TURING_MACHINE_SPEC.md` (Section 10). Build the playable solo UI using React and Tailwind CSS: `HeaderBar`, `VerifierBoard`, `CriteriaCardView`, `ProposalPicker`, `HistoryTable`, `FinalGuessModal`, and `EndGameModal`, wired up in `App.tsx`. Pair color and shape (`▲` blue, `■` amber, `●` purple) everywhere. Ensure the full solo loop works end-to-end in Classic mode.

### Phase 5 — Interactive Note Sheet & Polish

> **Prompt:** Read `docs/TURING_MACHINE_SPEC.md` (Section 10). Add `NoteSheet.tsx` with the clickable 3×5 digit elimination grid and freeform notes textarea. Make every criterion chip inside `CriteriaCardView` cycle `neutral -> eliminated -> confirmed`. Add a "New Game" modal allowing the user to pick Difficulty, Mode, Handicap, custom Seed, or Today's Daily Challenge. Polish responsive layout for mobile and desktop.

### Phase 6 — AI Solver ("Beat the Machine") & Stats

> **Prompt:** Read `docs/TURING_MACHINE_SPEC.md` (Section 9). Implement `src/engine/solver.ts` to compute `{ rounds, questions }` par scores for generated puzzles, with early stopping as soon as 1 code remains. Run it cleanly without blocking the UI (using a Web Worker or async scheduling). Display the Par score in the header and `EndGameModal`, and add a lightweight Stats modal tracking games played, win rate, best score, and daily streak in LocalStorage.
