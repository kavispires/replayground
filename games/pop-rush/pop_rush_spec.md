> **Replayground note:** this is the source spec for **Pop Rush** (`games/pop-rush/`). Deviations from it:
>
> - **Branding:** original name and art ("Pop Rush", modern vector visuals); credited as "Inspired by Super Pang".
> - **Layout:** the spec's `src/game/{engine,renderer,audio,ui}` tree lives under `games/pop-rush/src/`, plus `state/` for the persisted zustand store (`pop-rush:v1`).
> - **Language:** English only; `{ en, pt }` names are plain strings.
> - **Determinism:** the PRNG state is a number inside the simulation state, and the engine reports pops, hits and pickups through `state.events` for the renderer and audio.
> - **Clarifications:** ceiling bounce uses `vy = max(|vy| * 0.85, 40)`; the top tile of a ladder is a one-way platform; Clock and Star balloons split normally and trigger on every pop; hexagon danger weight is `3 - tier`.

# Super Pang (Solo Edition) — Complete Build & Copilot Specification

> **How to use this file:** Drop this file into your repository (e.g., `docs/SUPER_PANG_SPEC.md`). Review the **Product Defaults** table in Section 2, adjust any checkbox you want to change, and then feed the **Phased Copilot Prompts** in Section 8 to GitHub Copilot one phase at a time.

---

## 1. Project Overview

This specification describes a **solo digital recreation** of the classic 1990 arcade action-puzzle game _Super Pang_ (released in North America as _Super Buster Bros._).

_Super Pang_ lives or dies by **predictable, deterministic arcade physics** — specifically, keeping every balloon tier bouncing to the **exact same peak height** regardless of where it spawned, and decoupling a fixed-timestep simulation from the UI layer.

### Core Goals

- Playable **solo** in a web browser (desktop and mobile/tablet touch).
- Pure, headless TypeScript simulation engine (zero React or DOM imports, 100% unit-testable) running at a strict `60 Hz` fixed timestep.
- Both classic modes: **Tour Mode** (handcrafted stages with timer and obstacles) and **Panic Mode** (endless survival with rainbow gauge leveling).
- Full arsenal of **4 weapons**, **6 utility/bonus pickups**, **zero-gravity hexagons**, and **combo scoring** (`1×` to `8×`).

### Intellectual Property Note

Game mechanics and physics are not copyrightable, but the name _Super Pang_ / _Super Buster Bros._, its logos, music, and artwork are copyrighted by Mitchell Corporation / Capcom. If you publish this app publicly, use original placeholder art, titles, and branding (e.g., _Pop Arcade_, _Harpoon Panic_, or _Sphere Split_).

---

## 2. Product Defaults (Configure Before Coding)

Sensible defaults are pre-selected below. **Copilot should follow the checked `[x]` options** unless you change them first.

| Decision                | Default Choice                                                                 | Alternatives                                  |
| :---------------------- | :----------------------------------------------------------------------------- | :-------------------------------------------- |
| **Tech stack**          | `[x]` **TypeScript + Vite + React + HTML5 Canvas 2D**                          | _(Adapt UI layer to your existing app stack)_ |
| **Testing framework**   | `[x]` **Vitest** (for pure engine unit tests)                                  | `[ ]` Jest                                    |
| **Starting lives**      | `[x]` **3 lives** (with 1-Up milestones)                                       | `[ ]` Configurable (3 / 5)                    |
| **Tour Mode MVP count** | `[x]` **10 handcrafted stages** (data-driven for easy expansion to 40)         | `[ ]` 5 starter stages / `[ ]` All 40         |
| **Audio**               | `[x]` **Synthesized Web Audio API retro SFX** (no external asset files needed) | `[ ]` Howler.js + audio files                 |
| **Localization**        | `[x]` **Small `{ en, pt }` dictionary** for user-facing strings                | `[ ]` English only                            |
| **Persistence**         | `[x]` **LocalStorage** (separate high scores for Tour & Panic, mute state)     | `[ ]` None                                    |

---

## 3. Architecture & Coordinate System

Keep the entire simulation in a **pure, headless TypeScript engine** with zero React or DOM imports. React renders only menus, overlays, and the HUD from a throttled `HudSnapshot` pushed **only** when tracked values actually change (never 60 re-renders per second).

### Virtual Resolution & Scaling

- **Logical canvas:** `384 × 240` (matching the original arcade cabinet's `384×240 @ 60 Hz` output, scaled cleanly via CSS `image-rendering: pixelated` or crisp vector integer scaling).
- **Playable arena:** `368 × 192` — an `8px` solid border on the left, right, and top, leaving a `40px` bottom HUD strip (score, high score, lives, active weapon, mode badge, timer or rainbow gauge).
- **Arena bounds constants:**
  - `ARENA_LEFT = 8`
  - `ARENA_RIGHT = 376`
  - `ARENA_TOP = 8`
  - `ARENA_BOTTOM = 200`
- **Grid unit:** `8 × 8 px` (`46` columns × `24` rows inside the arena). Defining stages on an integer tile grid makes platforms, ladders, and hitboxes exact.
- **Fixed timestep:** Run physics at a strict `FIXED_DT = 1 / 60` (`16.6667 ms`) using an accumulator inside `requestAnimationFrame`. Clamp incoming frame delta to `Math.min(rawDt, 0.05)` so switching browser tabs never tunnels balloons through walls.

### Suggested Folder Structure

```text
src/game/
├── engine/
│   ├── constants.ts        # Tunable physics, radii, speeds, scores (single source of truth)
│   ├── types.ts            # All strict TS interfaces & unions
│   ├── prng.ts             # Seeded mulberry32 PRNG (used by Panic Mode & drop tables)
│   ├── physics.ts          # Movement, gravity, circle-vs-AABB bounce, split math
│   ├── collision.ts        # Rope/bullet hits, player hurtbox, pickups, ladders
│   ├── panicSpawner.ts     # Endless wave director & rainbow level-up progression
│   ├── stages.ts           # Tour Mode stage definitions (grid-based)
│   └── simulation.ts       # Pure stepSimulation(state, input, dt) + createInitialState()
├── renderer/
│   ├── canvasRenderer.ts   # Layered 2D draw calls (bg → tiles → ladders → ropes → player → balloons → pickups → FX)
│   └── sprites.ts          # Procedural geometric/retro placeholder visuals (easy to swap for sheets later)
├── audio/
│   └── soundEngine.ts      # Web Audio wrapper with mute toggle & pop pitch-scaling
└── ui/
    ├── GameCanvas.tsx      # Owns rAF loop, keyboard/touch listeners, pushes HudSnapshot
    ├── GameHud.tsx         # Score, lives, timer/gauge, combo badge, weapon icon
    ├── TouchControls.tsx   # Responsive on-screen D-pad + Fire button (pointer events)
    └── Menus.tsx           # Title, Mode Select, Pause, Stage Clear, Game Over
```

_Codebase note:_ Keep all identifiers, constants, and multi-line JSDoc comments in English. Store user-facing strings in a small localization dictionary (`{ en, pt }`).

---

## 4. Core Mechanics & Physics Spec

### 4.1 Balloons (Standard Gravity-Bound)

Every standard balloon has **constant horizontal speed** ($\pm v_x$) and experiences downward gravity $g$. The critical arcade trick: **ignore coefficient of restitution**. Whenever a balloon bounces off the floor or the top of a platform, **overwrite** $v_y = -\text{tier.bounceVy}$ computed directly from its desired apex height $h$:

$$
v_y = -\sqrt{2 \cdot g \cdot h}
$$

Recommended defaults (`GRAVITY = 280 px/s²`, `BASE_VX = 62 px/s` — keep tunable in `constants.ts`):

| Tier | Name       | Radius (`px`) | Max Bounce Height (`px`) | Floor Bounce $v_y$ (`px/s`) | Base Points |
| :--: | :--------- | :-----------: | :----------------------: | :-------------------------: | :---------: |
| `0`  | XL (Giant) |     `24`      |          `150`           |           `-290`            |    `50`     |
| `1`  | Large      |     `16`      |          `122`           |           `-261`            |    `100`    |
| `2`  | Medium     |     `10`      |           `92`           |           `-227`            |    `150`    |
| `3`  | Small      |      `5`      |           `62`           |           `-186`            |    `200`    |

- **Splitting:** Popping tier $t < 3$ removes it and spawns **two** balloons of tier $t + 1$ at `(x - offset, y)` and `(x + offset, y)` (where `offset = childRadius * 0.5`), clamped inside arena bounds, moving `vx = -BASE_VX` and `vx = +BASE_VX`. Both receive a gentle upward **split hop**:

  $$
  v_y = -\min(\text{child.bounceVy} \times 0.72,\; 165)
  $$

  _(Never use full floor bounce height, or high splits slam straight into the ceiling.)_ Popping tier `3` destroys it with a pop burst.
- **Ceiling / underside hits:** Reversing `vy = Math.abs(vy) * 0.85` (or `Math.max(vy, 40)` if slow) sends it downward cleanly without sticking.
- **Wall / block-side hits:** Flip the sign of `vx` and push the circle out along the minimum translation vector (MTV).
- **Colors:** Red (standard), Blue (optional slightly faster `1.15× vx`), Green (visual variety or slightly altered arc per stage).

### 4.2 Special Balloon Variants

- **Hexagons (Zero-Gravity):** 3 tiers (`radius`: `20`, `12`, `6`). Travel in straight diagonal lines with **zero gravity** ($g = 0$), reflecting perfectly off all walls, ceilings, floors, and solid blocks like a billiard ball. When popped, they split into two smaller hexagons diverging at mirrored diagonal angles ($\pm v_x, \pm v_y$).
- **Clock / Star Balloons (Panic Mode):** Rare flashing balloons.
  - **Clock balloon:** Triggers a temporary freeze when popped (`5 s`).
  - **Star balloon:** Clears/pops all active balloons on screen cleanly with bonus points.

### 4.3 Player Movement & Ladders

- **Visual size vs. hurtbox:** Render roughly `20 × 28 px`, but use a **forgiving hurtbox** of `12 × 22 px` centered horizontally and anchored to the player's feet `(x, y)`. Arcade players expect grazing a balloon's outer pixel to feel like a close call, not a cheap death.
- **Horizontal movement:** `PLAYER_SPEED = 115 px/s` with snappy instant acceleration and stop on normal floors. On **ice tiles**, apply low friction/deceleration so the player slides smoothly (`~0.25 s` drift) while still able to shoot.
- **Shooting:** Fires strictly upward from `(player.x, player.y - player.height * 0.8)`. Brief `60 ms`–`80 ms` shoot-pose lock (optional; keep crisp so movement feels responsive). Players **can** fire while standing on a ladder.
- **Ladders:**
  - Pressing `Up` while overlapping a ladder snaps the player smoothly to the ladder's center `x` and enters `climb` state.
  - Pressing `Down` while standing at the top of a ladder descends onto it (passing through the top ledge).
  - Players can step left/right off a ladder only when their feet are aligned with a solid floor/platform (or at the top/bottom exit).
- **Invulnerability & hit:**
  - If shielded, a balloon hit consumes the shield and grants `1.5 s` of blinking invulnerability.
  - Without a shield, losing a life triggers a short freeze-frame (`0.6 s`), knockback animation, resets the current weapon to `single` (in Tour Mode; stays `double` in Panic Mode), and either restarts the stage (Tour) or respawns with brief invulnerability and clears nearby balloons (Panic).

### 4.4 Weapons & Pickups

Only **one weapon** is active at a time (picking up a new weapon replaces the old one). **Utility items** trigger immediately and stack independently of your weapon.

| Pickup                   | Type    | Duration / Limit                 | Behavior                                                                                                                                                                        |
| :----------------------- | :------ | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Single Harpoon**       | Default | Max `1` active                   | Extends upward from fire point at `320 px/s`. **Entire vertical shaft is a hitbox.** Vanishes immediately on hitting a balloon, breakable block, solid ceiling, or solid block. |
| **Double Harpoon**       | Weapon  | Max `2` active                   | Same as Single, allows two simultaneous ropes on screen.                                                                                                                        |
| **Power Wire (Grapple)** | Weapon  | Max `1` active                   | Hooks into the ceiling or any unbreakable block for `3.5 s` as a persistent vertical wire trap. Vanishes when a balloon touches it or the timer expires.                        |
| **Machine Gun**          | Weapon  | Rapid burst (`~110 ms` cooldown) | Fires pairs/triplets of small fast bullets (`480 px/s`) in a slight upward V-spread. **No trailing shaft** (only bullets hit), and **cannot destroy breakable blocks**.         |
| **Shield**               | Utility | Until 1 hit                      | Absorbs one lethal balloon contact (blinks `1.5 s` after breaking).                                                                                                             |
| **Hourglass**            | Utility | `8 s`                            | Scales balloon horizontal speed, gravity, and velocities down to `0.5×` smoothly.                                                                                               |
| **Clock**                | Utility | `5 s`                            | Completely freezes all balloons and hexagons in place (blinks during final `1.5 s` as a warning). Player can still move and pop freely.                                         |
| **Dynamite**             | Utility | Instant (staggered)              | Splits every non-smallest balloon on screen down to the smallest tier (`tier 3`) in quick `250 ms` waves — huge score potential, very dangerous.                                |
| **Fruit / Food**         | Bonus   | Instant                          | Awards bonus points (`500`–`4,000`, escalating per consecutive stage pickup).                                                                                                   |
| **1-Up**                 | Bonus   | Instant (rare)                   | Grants `+1` life.                                                                                                                                                               |

- **Pickup physics:** Dropped pickups fall under light gravity until resting on a floor/platform, remain for `6 s`, blink during the final `2 s`, then despawn.

### 4.5 Stage Geometry (Tile Types)

- `empty`: Open air.
- `solid`: Indestructible block. Blocks player, balloons bounce off all 4 sides, terminates harpoons/bullets, anchors Power Wire.
- `breakable`: Glass/brick block. Has `1`–`3` HP (optional cracks). Destroyed by harpoons/Power Wire (**not** Machine Gun). Can hide a **guaranteed pickup** (`hiddenPickup`) or spawn drops on break. Balloons bounce off it until broken.
- `invisible`: Behaves identically to `solid` (or `breakable`), but is **invisible** until hit by a harpoon or brushed by a balloon, at which point it shimmers and reveals itself.
- `ladder`: Climbable vertical strip.
- `ice`: Top surface acts as `solid` with slippery horizontal movement for the player.

### 4.6 Scoring & Combo Multiplier

- Track `lastPoppedTier` and `comboCount` (resets if you pop a **different** tier or lose a life).
- Consecutive pops of the **same balloon tier** scale points: `1× → 2× → 4× → 8×` (cap at `8×`).
  - _Example:_ Popping four Small balloons (`200` base) in a row yields `200`, `400`, `800`, `1,600`.
- **Stage clear bonus (Tour):** `remainingSeconds × 100` points (plus optional "No-Miss" bonus).
- **Extra lives:** Award a 1-Up at milestone scores (e.g., `50,000`, `150,000`, then every `200,000`).

---

## 5. Game Modes

### 5.1 Tour Mode (Campaign / MVP Core)

- Structured sequence of handcrafted stages (start with **10 distinct stages** for MVP covering every mechanic: open room, center pillar, breakable ceiling, ladder split, invisible wall, hexagons, ice floor, Dynamite trap, etc.; data-driven so expanding to 40 is pure data).
- Each stage has a **countdown timer** (default `99 s`; running out of time costs a life and restarts the stage).
- Clearing all balloons and hexagons finishes the stage → Stage Clear overlay with time bonus → brief transition to next stage.
- Players start with `3` lives.

### 5.2 Panic Mode (Endless Survival)

- Single open arena (no blocks, no ladders, no countdown timer).
- Player is **permanently locked to Double Harpoon** (no weapon drops; no standard pickups except Clock/Star balloons).
- Balloons continuously enter from the top of the screen (falling in above the top border before ceiling collision engages — give newly spawned Panic balloons `enteringArena = true` so they don't bounce off the top edge).
- **Rainbow Gauge & Leveling:** Every balloon/hexagon popped adds progress to the bottom rainbow bar (e.g., `12`–`20` points of fill, scaling slightly with level). Filling it advances `panicLevel` (`1` → `99`), triggers a brief flash + chime, and ramps spawn rate, max active balloons, tier mix, and occasional hexagon waves.
- **Danger State:** If total active "weight" — calculated as $\sum (4 - \text{tier})$ across all balloons — exceeds `18`, tint the background border / pulse the HUD and optionally speed up music to mirror the classic arcade tension.

---

## 6. Complete TypeScript Data Models

```ts
// src/game/engine/types.ts

export type GameMode = 'tour' | 'panic';
export type GamePhase =
  | 'title'
  | 'ready' // "READY!" freeze before round starts (1.2s)
  | 'playing'
  | 'paused'
  | 'player_hit' // Brief knockback / freeze (1.2s)
  | 'stage_clear' // Score tally (2.5s or press Fire)
  | 'game_over'
  | 'victory'; // Cleared final Tour stage

export type WeaponType = 'single' | 'double' | 'grapple' | 'machine_gun';
export type PickupType = WeaponType | 'shield' | 'hourglass' | 'clock' | 'dynamite' | 'fruit' | 'extra_life';

export type BalloonTier = 0 | 1 | 2 | 3; // 0 = XL, 3 = Small
export type BalloonKind = 'standard' | 'hexagon';
export type BalloonSpecial = 'none' | 'clock' | 'star';
export type TileType = 'empty' | 'solid' | 'breakable' | 'invisible' | 'ladder' | 'ice';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  firePressed: boolean; // Edge-triggered (true only on the tick pressed)
  fireHeld: boolean; // True while held (for Machine Gun)
  pausePressed: boolean;
}

export interface Player {
  x: number; // Horizontal center
  y: number; // Feet (bottom edge)
  vx: number;
  vy: number;
  facing: -1 | 1;
  state: 'idle' | 'run' | 'climb' | 'shoot' | 'fall' | 'hit';
  shootLockTimer: number;
  fireCooldown: number;
  weapon: WeaponType;
  hasShield: boolean;
  invulnTimer: number;
  onIce: boolean;
  onLadder: boolean;
}

export interface Balloon {
  id: number;
  kind: BalloonKind;
  special: BalloonSpecial;
  tier: BalloonTier;
  color: 'red' | 'blue' | 'green' | 'gold';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number; // Visual spin for hexagons
  enteringArena: boolean;
}

export interface Projectile {
  id: number;
  kind: 'harpoon' | 'grapple' | 'bullet';
  x: number;
  baseY: number; // Anchor at floor/platform where fired
  tipY: number; // Current top edge moving upward
  vx: number; // 0 for ropes, slight spread for bullets
  vy: number;
  anchored: boolean; // True when grapple hooks into ceiling/block
  anchorTimer: number; // Remaining stick duration for grapple
}

export interface Pickup {
  id: number;
  type: PickupType;
  x: number;
  y: number;
  vy: number;
  ttl: number; // Seconds remaining before despawn
}

export interface BlockTile {
  col: number;
  row: number;
  type: TileType;
  hp: number;
  revealed: boolean; // Relevant for 'invisible'
  hiddenPickup?: PickupType;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
}

export interface StageDefinition {
  id: number;
  code: string; // e.g. "01-01"
  name: { en: string; pt: string };
  theme: 'sunset' | 'night' | 'temple' | 'glacier' | 'city';
  timeLimit: number;
  blocks: Array<{
    col: number;
    row: number;
    w: number;
    h: number;
    type: TileType;
    hp?: number;
    hiddenPickup?: PickupType;
  }>;
  playerSpawn: { col: number; row: number };
  balloons: Array<{
    kind: BalloonKind;
    tier: BalloonTier;
    color: Balloon['color'];
    col: number;
    row: number;
    dirX: -1 | 1;
    dirY?: -1 | 1; // For hexagons
  }>;
}

export interface HudSnapshot {
  mode: GameMode;
  phase: GamePhase;
  score: number;
  highScore: number;
  lives: number;
  weapon: WeaponType;
  hasShield: boolean;
  stageIndex: number;
  stageCode: string;
  timeRemaining: number;
  comboMultiplier: 1 | 2 | 4 | 8;
  panicLevel: number;
  panicGauge: number; // 0..1
  inDanger: boolean;
  freezeTimer: number;
  slowTimer: number;
  muted: boolean;
}
```

---

## 7. Edge Cases to Enforce in Copilot Prompts

Explicitly enforce these rules to avoid the most common arcade-clone bugs:

1. **Full-shaft harpoon hitbox:** A harpoon/grapple is a vertical line segment from `(x, tipY)` to `(x, baseY)` (or a thin `3px`-wide AABB), **not** a small box at `tipY`. A balloon bouncing sideways into the trailing rope must pop it and consume the rope.
2. **One rope = one hit per tick:** If two balloons touch the same rope on the exact same frame, pop **only the lowest or closest one** (or process the first hit and immediately mark the rope consumed) so a single shot doesn't double-kill unintentionally.
3. **Splitting near walls/ceilings:** Always clamp spawned child balloons to `[ARENA_LEFT + r, ARENA_RIGHT - r]` and `[ARENA_TOP + r, ARENA_BOTTOM - r]`, and run a quick solid-block push-out check so a child never spawns embedded inside a platform.
4. **Circle-vs-AABB corner resolution:** Find the closest point `(cx, cy)` on the block rect to the balloon center `(bx, by)`. If $\text{dist}^2 < r^2$, push the balloon out along the normalized vector `(bx - cx, by - cy)`. Reflect `vx` if $|n_x| > |n_y|$, otherwise reflect `vy` (and apply the tier's fixed `bounceVy` **only** when $n_y < 0$, i.e., bouncing off a *top* surface).
5. **Harpoon stops on first block:** Only `tipY` tests against `solid`/`breakable`/`invisible` blocks. If `tipY` crosses a block's bottom edge:
   - `solid` / `invisible`: reveal if invisible; destroy harpoon (or set `anchored = true` if grapple).
   - `breakable`: decrement `hp` (destroy if `0`, spawn `hiddenPickup` if present), then destroy harpoon/grapple.
6. **Panic Mode entry flag:** Newly spawned balloons start above `ARENA_TOP` with `enteringArena = true`. Skip top-ceiling bounce until `balloon.y - balloon.radius >= ARENA_TOP`, then flip `enteringArena = false`.
7. **Dynamite staggering:** Queue remaining split waves (`dynamiteWavesRemaining` + `dynamiteTimer`) instead of looping synchronously in one frame — splitting an XL balloon instantaneously into 8 tiny ones in the exact same pixel is visually unreadable and feels buggy.
8. **Input buffering / edge triggering:** Compute `firePressed` once per simulation tick (don't tie it directly to `keydown` auto-repeat, or holding Space will spam single harpoons unevenly). Clear `firePressed` after each fixed `stepSimulation()` so a slow frame running 2 steps doesn't fire twice.

---

## 8. Phased Copilot Build Plan & Prompts

Feed Copilot **one phase at a time**, verify it runs and passes tests, and keep the diff small.

| Phase                             | Scope                                                                                                                                                                                                        | Done Criteria                                                                                                            |
| :-------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| **1. Engine Core & Physics**      | `constants.ts`, `types.ts`, `prng.ts`, `physics.ts`, `collision.ts`, `simulation.ts` (single open room, 1–2 balloons, player move + single harpoon).                                                         | Pure TS with zero DOM imports. Unit tests verify fixed apex bounce height, splitting, full-shaft hit, and wall clamping. |
| **2. Canvas Renderer & Loop**     | `canvasRenderer.ts`, `sprites.ts`, `GameCanvas.tsx` (fixed-timestep accumulator + keyboard controls).                                                                                                        | Playable 60 FPS loop in the browser; smooth scaling on desktop & tablet; tab-switch does not tunnel balloons.            |
| **3. Tiles & Ladders**            | `stages.ts` (5 starter stages), `solid`, `breakable`, `invisible`, `ice`, `ladder` collision and climbing state machine.                                                                                     | Player can climb/descend ladders, shoot from ladders, slide on ice, break blocks, and reveal invisible walls.            |
| **4. Weapons, Pickups & Scoring** | Double Harpoon, Power Wire (grapple), Machine Gun, Shield, Hourglass, Clock, Dynamite, Fruit, 1-Up, combo multiplier (`1×`–`8×`), floating score popups.                                                     | All 4 weapons and all utility items behave per spec; Machine Gun cannot break blocks; Dynamite staggers splits.          |
| **5. Tour & Panic Modes**         | Full state machine (`ready`, `stage_clear`, `player_hit`, `game_over`, `victory`), 10 Tour stages, `panicSpawner.ts` (Hexagons, Clock/Star balloons, rainbow bar, danger state), `localStorage` high scores. | Both modes playable end-to-end with distinct high scores and clean restarts.                                             |
| **6. Polish, Touch & Audio**      | `Menus.tsx`, `GameHud.tsx`, `TouchControls.tsx`, `soundEngine.ts` (synthesized Web Audio retro SFX with combo pitch-up), hit-stop, screen shake, pop particles.                                              | Comfortable on keyboard and touch; pause/resume and mute work cleanly; zero console warnings.                            |

### Ready-to-Paste Copilot Prompts

#### Phase 1 — Engine Core & Physics

> Read `docs/SUPER_PANG_SPEC.md` (Sections 3, 4.1, 4.3, 6, and 7). Create the headless game engine for a solo _Super Pang_ web clone under `src/game/engine/` (`constants.ts`, `types.ts`, `prng.ts`, `physics.ts`, `collision.ts`, `simulation.ts`) using strict TypeScript with zero React or DOM imports. Use a logical `384×240` coordinate space with a playable arena of `368×192` (`8px` left/right/top borders, `40px` bottom HUD). Run with `FIXED_DT = 1 / 60`. Implement:
>
> 1. Player movement (`115 px/s`), forgiving hurtbox (`12×22` centered on bottom `x, y`), and upward Single Harpoon (`320 px/s`).
> 2. Standard balloons across 4 tiers (`0..3`, radii `24, 16, 10, 5`, max bounce heights `150, 122, 92, 62`, `GRAVITY = 280`, `BASE_VX = 62`). On floor bounce, **overwrite** `vy = -Math.sqrt(2 * g * h)` so apex height is always exact.
> 3. Splitting on hit: tier `< 3` spawns two `tier + 1` children moving opposite `±BASE_VX` with upward hop `-Math.min(child.bounceVy * 0.72, 165)`, clamped inside arena bounds.
> 4. Full-shaft harpoon collision (segment from `tipY` to `baseY`, `3px` wide) consuming the rope on the first hit so one rope cannot pop two balloons on the same tick. Export `createInitialState()` and `stepSimulation(state, input, dt)` plus Vitest unit tests covering fixed bounce height, splitting, full-shaft hits, and bounds clamping.

#### Phase 2 — Canvas Renderer & Loop

> Build `src/game/renderer/canvasRenderer.ts`, `src/game/renderer/sprites.ts`, and `src/game/ui/GameCanvas.tsx` to run the engine from Phase 1 at a fixed `1/60s` timestep using an accumulator inside `requestAnimationFrame` (clamp raw frame delta to `0.05s`). Render clean retro geometric placeholder graphics at logical `384×240` scaled responsively to fit the viewport while preserving aspect ratio. Include a keyboard handler supporting Arrow keys / WASD + Space/Z to fire + P/Escape to pause, ensuring `firePressed` is edge-triggered and cleared after each fixed tick. Emit a `HudSnapshot` callback only when tracked HUD fields change.

#### Phase 3 — Tiles & Ladders

> Read `docs/SUPER_PANG_SPEC.md` (Sections 4.3, 4.5, and 7). Add grid-based stage geometry (`8×8` tiles) to the engine and renderer: `solid`, `breakable` (with `hp` and optional `hiddenPickup`), `invisible` (reveals on hit/contact), `ice` (low horizontal friction for the player), and `ladder`. Implement circle-vs-AABB bounce using closest-point MTV resolution (apply fixed tier `bounceVy` only when bouncing off a top surface, `ny < 0`). Stop harpoons at `tipY` when hitting solid/invisible/breakable blocks. Implement player ladder climbing (snap to ladder center on Up/Down, allow firing while climbing, step off at valid floor alignment). Add 5 starter Tour Mode stages in `src/game/engine/stages.ts`.

#### Phase 4 — Weapons, Pickups & Scoring

> Read `docs/SUPER_PANG_SPEC.md` (Sections 4.4 and 4.6). Implement all weapons, pickups, and scoring in the engine and renderer:
>
> - Weapons: `single` (max 1), `double` (max 2), `grapple` (max 1, sticks to ceiling/solid blocks for `3.5s` until expired or hit), `machine_gun` (rapid `110ms` burst, slight upward spread, no trailing shaft, **cannot** damage `breakable` blocks).
> - Pickups: `shield` (absorbs 1 hit + `1.5s` invuln), `hourglass` (`8s` at `0.5×` balloon speed), `clock` (`5s` full balloon freeze, blinks last `1.5s`), `dynamite` (staggered `250ms` waves splitting all non-smallest balloons down to tier 3), `fruit`, `extra_life`. Pickups fall under light gravity, rest on floors, blink during final `2s` of their `6s` TTL, and despawn.
> - Scoring: same-tier consecutive pop multiplier (`1× → 2× → 4× → 8×`), floating score popups, and extra lives at score milestones.

#### Phase 5 — Tour & Panic Modes

> Read `docs/SUPER_PANG_SPEC.md` (Sections 4.2 and 5). Complete the game loop and add both **Tour Mode** (10 handcrafted stages with escalating mechanics, `99s` timer, time bonus on clear, full `GamePhase` transitions: `title`, `ready`, `playing`, `paused`, `player_hit`, `stage_clear`, `game_over`, `victory`) and **Panic Mode** (`src/game/engine/panicSpawner.ts`). In Panic Mode: open arena, no timer, player locked to `double` harpoon, balloons spawn above `ARENA_TOP` with `enteringArena = true` until fully inside. Add zero-gravity **Hexagon** balloons (3 tiers, straight diagonal reflection, mirrored split angles) and rare flashing **Clock** and **Star** balloons. Add the bottom rainbow gauge that levels up (`1..99`) to ramp difficulty, plus a danger state when total active balloon weight exceeds `18`. Persist separate high scores in `localStorage`.

#### Phase 6 — Polish, Touch & Audio

> Add `Menus.tsx`, `GameHud.tsx`, `TouchControls.tsx` (responsive pointer-event D-pad + Fire button for touch devices), and `src/game/audio/soundEngine.ts` (lightweight Web Audio API synthesizer for pops with pitch rising on combo multiplier, harpoon shoot, block break, pickup, freeze, hit, and stage clear, plus a mute toggle). Add subtle polish in the renderer: pop particles, brief hit-stop (`40ms`) on XL pops, and slight screen shake on player hit or dynamite waves. Keep all UI strings in a `{ en, pt }` dictionary.
