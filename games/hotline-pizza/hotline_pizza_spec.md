> **Replayground note:** this is the source spec for **Hotline Pizza** (`games/hotline-pizza/`). Deviations from it:
>
> - **Branding:** original name and art ("Hotline Pizza", custom vector town, toppings and customers); credited as "Inspired by Pizza Frenzy".
> - **Layout:** the spec's `src/game/...` tree lives under `games/hotline-pizza/src/{engine,art,audio,state,ui}`; the save store key is `hotline-pizza:v1`.
> - **Language:** English only.
> - **Controls:** `P` reports to the police, so pause is `Space`; `Esc` or right-click cancels. Picking up a different topping swaps the held stack, and patience freezes while held.
> - **Combos:** count consecutive correctly delivered orders of the same topping in every mode (a stack of N adds N); at 5, Pizza Frenzy fires and the combo resets.
> - **Coupons:** convert every waiting, unheld, non-criminal order to that kitchen's topping (and reveal it); $200, +$100 per use, reset daily; disabled in Simon Says.
> - **Memory / Simon Says:** patience never drains; mistakes are the only threat. Changes from Gossip, Clown and coupons reveal the affected orders.
> - **Monk:** in Memory and Simon Says (where time never slows anything), delivering him makes the next wave's preview 50% longer instead.
> - **Balance:** tuned with a headless bot (zero mistakes, one click per reaction time). Speed's spawn interval floor is 1.35 s (not 0.95 s) with gentler slopes, concurrent orders cap at 7, and late towns get more patience (Coral Lagoon 12.5 s → Olympus Crater 10.5 s). Cash goals use `GOAL_FACTOR` per mode: 0.85 for Speed, 0.42 for Memory, 0.40 for Simon Says (Day 1 goal is $150 in the wave modes).
> - **Criminals:** a criminal who runs out of patience leaves without a penalty; criminals don't count toward the quota or the Perfect Day.
> - **Bonus round:** the time bonus is scaled by the round's accuracy, so rushing out empty pizzas doesn't pay.
> - **Deliveries:** drag an order onto a kitchen and release to dispatch, or use the existing tap and key controls. Delivery cars follow connected streets and driveways; tips appear on arrival.
> - **Police:** reporting a crook sends a police car from the station to the crook's house and back (the house stays taken until the arrest). Then a Policeman orders from the station itself, one at a time; his tip drops beside the station. Days and waves wait for the police car to return.
> - **Custom pizzas:** behave like toppings (`custom:<id>`), with the standard value curve and their own saved level.

# Pizza Frenzy (Solo Edition) — Complete Build & Copilot Specification

> **How to use this file:** Drop this file into your repository (e.g., `docs/PIZZA_FRENZY_SPEC.md`). Review the **Product Defaults** table in Section 2, adjust any checkbox you want to change, and then feed the **Phased Copilot Prompts** in Section 9 to GitHub Copilot one phase at a time.

---

## 1. Project Overview

This specification describes a **solo digital recreation** of the 2005 time-management game _Pizza Frenzy_ (originally developed by Sprout Games and published by PopCap Games).

Unlike traditional cooking sims, you never bake a pizza during the main stages: you act as a rapid-fire **dispatcher** on a top-down city map, clicking incoming customer phone orders, stacking matching toppings, routing them to the right specialty kitchen, grabbing tips, and forwarding suspicious callers to the police.

### Core Goals

- Playable **solo** in a web browser (desktop mouse + mobile/tablet touch).
- Pure, headless TypeScript simulation engine (zero React or DOM imports, 100% unit-testable) paired with a crisp, proportionally scaled DOM/SVG stage.
- All three core modes: **Speed Mode**, **Memory Mode**, and **Simon Says Mode**.
- Full roster of **10 customer & criminal archetypes**, **26 toppings** with **4-tier leveling**, **12 themed cities**, **Pizza Frenzy** combos, **coupons**, and both side minigames (**Bonus Decorating** and **Design Your Own Pizza**).

### Intellectual Property Note

Game mechanics and dispatch rules are not copyrightable, but the name _Pizza Frenzy_, its logos, story, music, and artwork are copyrighted by PopCap Games / Sprout Games (EA). If you publish this app publicly, use original branding, family story, titles, and art (e.g., _Slice Dispatch_, _Hotline Pizza_, or _Crust Rush_). All city and topping names in Section 8 are original and IP-safe.

---

## 2. Product Defaults (Configure Before Coding)

Sensible defaults are pre-selected below. **Copilot should follow the checked `[x]` options** unless you change them first.

| Decision                       | Default Choice                                                                       | Alternatives                                  |
| :----------------------------- | :----------------------------------------------------------------------------------- | :-------------------------------------------- |
| **Tech stack**                 | `[x]` **TypeScript + Vite + React + Scaled DOM/SVG**                                 | _(Adapt UI layer to your existing app stack)_ |
| **Testing framework**          | `[x]` **Vitest** (for pure engine unit tests)                                        | `[ ]` Jest                                    |
| **Language**                   | `[x]` **English only**                                                               | `[ ]` Multi-language                          |
| **Campaign scope**             | `[x]` **Full 12-area catalog** (3 days each = 36 days, formula-paced)                | `[ ]` 3–4 starter areas only                  |
| **Mismatched pickup behavior** | `[x]` **Return & swap** held stack (snappier on touch; configurable toggle)          | `[ ]` Gently reject with shake                |
| **Patience while held**        | `[x]` **Freeze drain** while actively in `HeldStack`                                 | `[ ]` Tick at $0.5\times$                     |
| **Audio**                      | `[x]` **Synthesized Web Audio API SFX** with strict voice-limit throttling           | `[ ]` Howler.js + audio files                 |
| **Persistence**                | `[x]` **LocalStorage** (unlocked cities/toppings, topping levels, high scores, mute) | `[ ]` None                                    |

---

## 3. Architecture & Coordinate System

Because _Pizza Frenzy_ has no continuous collision physics—it is a **pointer-driven dispatch and state-machine game** with crisp iconography, radial patience timers, animated delivery paths, and heavy click/tap throughput—pair a **pure headless TypeScript engine** with a **scaled responsive DOM/SVG stage**. This gives you exact hit-testing, sharp typography at any DPI, and clean mouse + touch ergonomics, while a lightweight SVG overlay handles animated delivery arcs, pointer tether lines, and particle bursts.

### Logical Canvas & Scaling

- **Logical stage:** $960 \times 600$ (`16:10`, centered and letterboxed/scaled via CSS `transform` or percentage coordinates to fit both desktop and tablet viewports without clipping).
- **Playable map area:** $960 \times 510$ containing fixed `CustomerSlot` coordinates (houses/buildings), `2`–`6` `Kitchen` nodes, and `1` `PoliceStation` node.
- **Top/bottom HUD strips:** `90 px` total (`50 px` top bar for Cash/Goal, Orders Left, Star Rating, Combo/Frenzy meter, and Pause/Mute; `40 px` bottom tray for touch "Held Order" indicator, Coupon button, and active status timers like Banker/Monk).
- **Simulation loop:** Single `requestAnimationFrame` loop calling `stepSimulation(state, dt)` with clamped delta `Math.min(rawDt, 0.05)` so switching tabs never drains customer patience instantaneously. Fixed $1/60\text{ s}$ stepping is optional here, though still great for deterministic unit tests.

### Suggested Folder Structure

```text
src/game/
├── engine/
│   ├── constants.ts          # Tunable patience, payouts, frenzy thresholds, timers
│   ├── types.ts              # Strict TS interfaces & discriminated unions
│   ├── prng.ts               # Seeded mulberry32 PRNG for reproducible days/waves
│   ├── toppings.ts           # 26-topping catalog (4 upgrade tiers each)
│   ├── customers.ts          # Customer archetype definitions & spawn weights
│   ├── cities.ts             # 12 area maps (node coordinates, themes, unlock pools)
│   ├── days.ts               # Day pacing generator (36 days + Day 1 tutorial override)
│   ├── bonusPresets.ts       # 10 reference pizza patterns + coordinate expansion
│   ├── orderLogic.ts         # Pickup stacking, dispatch validation, Gossip/Clown/Police effects
│   ├── modeControllers.ts    # Wave & timer logic for Speed, Memory, and Simon Says
│   ├── bonusEngine.ts        # Pizza decorating minigame & accuracy scoring
│   └── simulation.ts         # Pure stepSimulation() + dispatchAction() + createInitialState()
├── audio/
│   └── soundEngine.ts        # Web Audio SFX with pitch-scaling & voice-limit throttling
└── ui/
    ├── GameStage.tsx         # Owns rAF loop, pointer coordinates, hotkeys, scaled map wrapper
    ├── MapNodes.tsx          # Houses/customer speech bubbles, radial patience rings, kitchens, police
    ├── DeliveryOverlay.tsx   # SVG arcs, moving courier dots, pointer tether lines, floating text
    ├── HeldTray.tsx          # Cursor badge (mouse) + docked stack pill (touch) + cancel button
    ├── GameHud.tsx           # Money/goal, 5-star satisfaction meter, combo badge, coupon bar
    ├── BonusDecorate.tsx     # 60s reference pizza matching minigame UI
    ├── PizzaDesigner.tsx     # "Design Your Own Pizza" custom topping builder
    └── Menus.tsx             # Title, Mode Select, City Map, Kitchen Setup, Daily Report, Game Over
```

_Codebase note:_ Keep all identifiers, constants, JSDoc comments, and UI strings in plain English.

---

## 4. Core Mechanics & Game Rules

### 4.1 The Core Dispatch Loop

1. **Kitchen assignment (pre-day):** Each city map has `2` to `6` active kitchens (starting small in early cities, scaling up). Each kitchen serves **exactly one topping** (or a custom-designed pizza). Before starting a day, the player can assign unlocked toppings to the available kitchens.
2. **Incoming call:** A customer pops up at an unoccupied house/building node with a ringing phone icon and a speech bubble displaying their requested topping.
3. **Pick up order (click/tap):** Clicking a customer picks up their order ticket into your **Held Stack** (rendered following the cursor on desktop, and highlighted in the docked tray on touch).
   - If the held topping is leveled up (Level 2+), you can click **additional waiting customers requesting that same topping** to stack multiple tickets before visiting the kitchen (up to the topping's `maxStack`).
   - Clicking empty space, right-clicking, or pressing `Escape` / tapping Cancel returns held orders to their waiting houses without penalty.
4. **Dispatch to kitchen:** Clicking a kitchen sends every held ticket to it:
   - **Correct match:** Awards $\text{toppingValue} \times \text{customerOrderMultiplier} \times \text{stackCount}$ immediately, marks those orders delivered, increments the combo, triggers any customer special effect (Monk, Banker, Gossip, Clown), and spawns a short animated delivery courier from the kitchen to each customer's house.
   - **Wrong match:** Breaks the combo, lowers Customer Satisfaction, flashes an error cue, and consumes the order from the day's remaining count (no payout, no special effect).
5. **Collect tips:** When a courier reaches a customer's house, a **tip icon** (coins/bills) drops beside the house. The player must click/tap it before its timer expires (`~6 s`, blinking during the final `2 s`) to collect the cash. _(Tip amounts scale with delivery speed; Movie Stars drop `$500`.)_
6. **Coupons (Speed & Memory modes):** Clicking a topping's **Coupon** button spends cash to convert waiting customers' orders (or force a matching shift) to extend a combo. Starts at **`$200`** per topping and increases by **`+$100`** on each subsequent use.

### 4.2 Toppings & 4-Tier Leveling

Each topping has **4 upgrade levels** with escalating humorous names (see Section 8.2 for the full 26-topping table). Level 1 starts at `$10` value with a `1`-order pickup capacity, and leveling happens by triggering **Pizza Frenzy**.

Recommended tunable progression table (adjust in `constants.ts`):

| Level | Base Order Value | Max Pickup Stack | Upgrade Trigger                            |
| :---: | :--------------: | :--------------: | :----------------------------------------- |
|  `1`  |      `$10`       |       `1`        | Default unlocked                           |
|  `2`  |      `$20`       |       `2`        | Trigger 1st Pizza Frenzy with this topping |
|  `3`  |      `$35`       |       `3`        | Trigger 2nd Pizza Frenzy with this topping |
|  `4`  |      `$50`       |       `4`        | Trigger 3rd Pizza Frenzy with this topping |

### 4.3 Combos & "Pizza Frenzy"

- Track `comboCount` and `comboToppingId` (consecutive correct dispatches without a mistake or hang-up; chaining **5 combos** triggers **Pizza Frenzy**).
- **On reaching 5 (`FRENZY_THRESHOLD`):**
  - **Pizza Frenzy** activates (celebratory banner, upbeat chime, bonus cash multiplier e.g. $2\times$ for `10 s` or the next burst of orders).
  - The active topping levels up by `+1` (up to Level `4`), unlocking a larger pickup stack and higher base payout.
- **Combo resets on:** Wrong kitchen dispatch, customer hang-up (patience expires), or mistakenly dispatching a Crank Caller to a kitchen.

### 4.4 Customer Satisfaction, Daily Goal & Perfect Day

- **5-Star Satisfaction Meter (`0.0` to `5.0`, in `0.5` increments):** Starts each day at `5.0` (or `4.0` so mistakes immediately sting, tunable).
  - Correct fast delivery / Frenzy: `+0.25` to `+0.5` star (capped at `5.0`).
  - Wrong kitchen, hang-up, or unaddressed criminal penalty: `-0.5` to `-1.0` star.
  - **Game Over (Day Failed):** Meter reaches `0.0`.
- **Daily Goal & Orders:** Each day specifies `totalOrders` (e.g., `8` on Day 1 tutorial, ramping up to `36` late) and a `cashGoal`. Beating the goal awards a **Sales Bonus** at the end of the day (missing the goal does not block advancing as long as you finish with stars remaining).
- **Perfect Day Blimp (Speed Mode):** If you handle **every legitimate customer order** correctly (criminal calls are excluded from this check), a blimp flies across the map at the end of the day dropping **`$30` money bags** that you click to collect.
- **Daily Report:** Displays Orders Delivered, Accuracy, Sales Bonus, Satisfaction Bonus (**`$250` per half-star**), and Total Sales.

### 4.5 Complete Customer & Special Caller Roster

| Archetype                                               | Category |      Order Bonus       | Verified Core Behavior / Spec Default                                                                                                                                                                        |
| :------------------------------------------------------ | :------- | :--------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Regulars** _(e.g., Grandma, Tourist, Kid w/ Glasses)_ | Standard | $1\times$ or $2\times$ | Standard patience and tips; visual variety per city.                                                                                                                                                         |
| **Movie Star**                                          | VIP      |       $4\times$        | **Lower patience** (hangs up faster, $0.65\times$ base), drops a huge **`$500` tip** on correct delivery.                                                                                                    |
| **Banker**                                              | Helper   |  $1\times$–$2\times$   | Correct delivery activates an **auto-collect tips** buff (`~10 s` default) that sweeps up all tips on the map for you.                                                                                       |
| **Monk**                                                | Helper   |       $1\times$        | Correct delivery **slows down time** ($0.5\times$ patience drain & spawn timer for `~8 s` default).                                                                                                          |
| **Gossip**                                              | Modifier |  $1\times$–$2\times$   | Correct delivery convinces other currently waiting customers to **change their orders to match hers** (great for setting up big stacks/combos).                                                              |
| **Clown**                                               | Modifier |  $1\times$–$2\times$   | Correct delivery **scrambles** other waiting customers' orders to different toppings (customers sharing the same original topping shift together for deterministic fairness).                                |
| **Crank Caller**                                        | Criminal |          None          | Report to **Police Station** for a **`$500` Citizen Award** + spawns a Policeman. Sending to a kitchen **ruins your combo**.                                                                                 |
| **Thief**                                               | Criminal |          None          | Report to **Police Station** for **`$500`** + spawns a Policeman. _Spec default:_ Sending to a kitchen steals `$150` cash, breaks combo, and drops `-0.5` star.                                              |
| **Graffiti Artist**                                     | Criminal |          None          | Report to **Police Station** for **`$500`** + spawns a Policeman. _Spec default:_ Sending to a kitchen splashes paint over that kitchen (obscuring its icon for `5 s`), breaks combo, and drops `-0.5` star. |
| **Policeman**                                           | Bonus    |       $4\times$        | Spawns **only after reporting a criminal** and orders the **exact same topping** as the most recently reported criminal. Special mode exceptions apply (see Section 7).                                      |

_(Note: Give criminals a subtle visual telegraph—e.g., robber mask, devilish grin, spray can, or flickering red-tinted speech border—so players can spot them during hectic waves.)_

---

## 5. Game Modes & Side Minigames

All three main modes share the same **12-area city progression**; unlocking an area in one mode unlocks it in the others.

### 5.1 Speed Mode (Real-Time Reflex)

- Customers spawn dynamically at staggered intervals throughout the day.
- Each customer has a decaying radial patience bar; base patience **shortens** in later areas.
- Supports stacking, coupons, combos, Frenzy, tips, and the **Perfect Day Blimp**.

### 5.2 Memory Mode (Concentration)

- Plays in discrete **waves** (starting at `3` customers per wave, ramping up to `8`–`9`).
- **Memorize phase:** All customers in the wave appear with visible topping bubbles for a countdown proportional to wave size ($\text{baseSeconds} + n \times \text{perCustomerSeconds}$, e.g., $2.0 + 0.9n\text{ s}$).
- **Recall phase:** Every bubble flips to a **`?`** icon. Patience pauses while you click customers and route them to their matching kitchens from memory (supports coupons).
- Wave ends once all orders are dispatched, then the next wave begins until `totalOrders` is reached.

### 5.3 Simon Says Mode (Sequence Recall)

- Plays in discrete **waves** like Memory Mode, except during the **Memorize/Reveal phase**, customers pop up **one by one** in a numbered/highlighted sequence (with a distinct chime per beat), then flip to **`?`**.
- **Recall phase:** You must pick up and dispatch customers to the right kitchen **and in the exact sequence** they appeared.
- Dispatching the right topping _out of order_ counts as a mistake (breaks combo, drops satisfaction). Coupons are disabled in Simon Says.

### 5.4 Bonus Round: Pizza Decorating Minigame

- Triggers periodically between areas (end of every area). **Cannot cause a Game Over**—regardless of score, you advance to the next area.
- **Format:** `60 seconds` to recreate **`5` target pizzas** (see Section 8.5 for the 10 pattern presets). Left panel shows the reference pizza; right panel is a blank crust; bottom tray holds the required toppings.
- Click a topping, click/tap the crust to stamp it (right-click or click placed item to remove).
- **Scoring:** Compare placed toppings against target positions using nearest-neighbor Euclidean distance within a tolerance radius (e.g., `18 px` = perfect, `32 px` = partial, outside = miss). Award accuracy bonus + **`100 points` per second remaining** (unstarted pizzas when time expires do not stack extra miss penalties).

### 5.5 Design Your Own Pizza (Optional / Post-MVP)

- Unlocks once the player has collected **`5` toppings** (after clearing City 1).
- Lets the player freely stamp unlocked toppings onto a custom pizza, name it, save it to their collection (keep at least `1` default slot), and assign it to any kitchen.

---

## 6. Complete TypeScript Data Models

```ts
// src/game/engine/types.ts

export type GameMode = 'speed' | 'memory' | 'simon_says';

export type GamePhase =
  | 'title'
  | 'city_select'
  | 'kitchen_setup'
  | 'day_ready' // Brief "DAY 1 — GO!" overlay
  | 'playing'
  | 'paused'
  | 'blimp_bonus' // Speed mode perfect-day money drop
  | 'daily_report' // Cash summary, star bonus, next day button
  | 'topping_unlock' // Pick 1 of 3 new toppings after clearing an area
  | 'bonus_decorate' // 60s pizza decorating minigame
  | 'pizza_designer' // Custom pizza editor
  | 'game_over';

export type CustomerArchetype =
  | 'regular_a'
  | 'regular_b'
  | 'movie_star'
  | 'banker'
  | 'monk'
  | 'gossip'
  | 'clown'
  | 'crank_caller'
  | 'thief'
  | 'graffiti_artist'
  | 'policeman';

export interface ToppingTier {
  level: 1 | 2 | 3 | 4;
  name: string;
  baseValue: number;
  maxStack: number;
}

export interface ToppingDefinition {
  id: string;
  color: string;
  iconKey: string;
  funFact?: string;
  isCustom?: boolean;
  tiers: readonly [ToppingTier, ToppingTier, ToppingTier, ToppingTier];
}

export interface CustomPizza {
  id: string;
  name: string;
  stamps: Array<{
    toppingId: string;
    x: number; // Normalized -1..1 on crust
    y: number;
    rotation: number;
  }>;
}

export interface Kitchen {
  id: string;
  slotIndex: number; // 0..5 (mapped to hotkeys 1..6)
  x: number; // Logical 0..960
  y: number; // Logical 0..510
  toppingId: string;
  obscuredTimer: number; // > 0 when hit by Graffiti Artist
  couponCost: number; // Starts at 200, +100 per use
  flashTimer: number; // Visual feedback on dispatch/frenzy
}

export interface CustomerSlot {
  id: string;
  x: number;
  y: number;
}

export interface ActiveOrder {
  id: number;
  slotId: string;
  archetype: CustomerArchetype;
  isCriminal: boolean;
  toppingId: string;
  isHidden: boolean; // True when flipped to '?' in Memory / Simon Says
  sequenceIndex: number | null; // 0-based expected dispatch order in Simon Says (null for Policeman)
  isHighlighted: boolean; // Active beat during Simon Says reveal
  patience: number; // Remaining seconds (Speed mode)
  maxPatience: number;
  isHeld: boolean; // Currently inside player's HeldStack
  orderMultiplier: number; // e.g. 1, 2, 4
}

export interface HeldStack {
  toppingId: string; // All held tickets must match (or single criminal)
  isCriminal: boolean;
  orderIds: number[];
}

export interface DeliveryCourier {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number; // 0..1
  duration: number; // ~0.45s
  tipAmount: number;
  color: string;
}

export interface TipDrop {
  id: number;
  slotId: string;
  x: number;
  y: number;
  amount: number;
  ttl: number;
  maxTtl: number;
}

export interface BlimpDrop {
  id: number;
  x: number;
  y: number;
  vy: number;
  amount: number; // 30
  ttl: number;
}

export type LayoutTemplate = 'central_plaza' | 'twin_avenues' | 'bottom_boulevard';
export type CityTheme = 'suburb' | 'metro' | 'beach' | 'arctic' | 'moon' | 'mars';

export interface CityDefinition {
  id: string;
  index: number; // 0..11
  name: string;
  theme: CityTheme;
  layoutTemplate: LayoutTemplate;
  basePatienceSec: number;
  kitchenSlots: Array<{ x: number; y: number }>;
  policeSlot: { x: number; y: number } | null;
  customerSlots: CustomerSlot[];
  unlockPool: string[]; // Signature topping IDs offered first on clearance
}

export interface DayDefinition {
  id: string;
  cityId: string;
  dayNumber: number;
  totalOrders: number;
  cashGoal: number;
  spawnIntervalSec: { min: number; max: number };
  maxConcurrentOrders: number;
  allowedArchetypes: CustomerArchetype[];
  criminalChance: number; // 0..0.25
  waveSizes?: number[]; // Used by Memory & Simon Says
}

export interface HudSnapshot {
  mode: GameMode;
  phase: GamePhase;
  cityName: string;
  dayNumber: number;
  cash: number;
  cashGoal: number;
  ordersRemaining: number;
  totalOrders: number;
  stars: number; // 0..5 in 0.5 steps
  comboCount: number;
  frenzyTimer: number;
  bankerTimer: number;
  monkTimer: number;
  heldCount: number;
  heldMaxStack: number;
  heldToppingId: string | null;
  heldIsCriminal: boolean;
  waveSubPhase: 'none' | 'memorize' | 'reveal' | 'recall';
  waveTimer: number;
  nextExpectedSequence: number;
  muted: boolean;
}
```

---

## 7. Edge Cases to Enforce in Copilot Prompts

Explicitly enforce these rules to avoid the most common dispatch-game bugs:

1. **Mouse vs. touch holding UX:** Touch screens have no hover cursor. Render the held order stack **both** as a lightweight badge tracking pointer coordinates (when `pointerType === 'mouse'`) **and** inside a clean docked `HeldTray` pill at the bottom (with a one-tap **Cancel** button and visible `2 / 3` stack pips).
2. **Picking up a mismatched topping while holding:** If the player is holding a Pepperoni ticket (`1/3`) and clicks a Mushroom customer, **do not punish them**—either gently reject with a shake (if preventing accidental drops) or swap the held stack to Mushroom and return Pepperoni to its house. Returning-and-swapping feels snappier on touch; make it a single boolean toggle in `constants.ts`.
3. **Patience while held:** Freeze a customer's patience drain while their ticket is actively in `HeldStack` (or keep it ticking at $0.5\times$)—freezing avoids cheap hang-ups the exact frame you click a kitchen.
4. **Criminals never stack with regular orders:** Clicking a criminal puts `isCriminal: true` into `HeldStack` (`maxStack = 1` for criminals avoids confusion). Also **exclude criminals** from the `totalOrders` quota and from the Speed Mode **Perfect Day Blimp** eligibility check.
5. **Policeman special-mode rules:** When you drop a criminal at the Police Station, spawn a **Policeman** in an empty `CustomerSlot` (or queue him if all slots are full) requesting the **same topping as the most recently reported criminal**. In **Simon Says**, set `sequenceIndex = null` so he can be dispatched at _any_ time without breaking the sequence. In **Memory Mode**, keep `isHidden = false` by default (unless Gossip or Clown later modifies his order).
6. **Gossip & Clown resolution order:** If a single stacked dispatch contains both a Gossip and a Clown, process their effects in the exact `orderIds` pickup order. For **Clown**, map each distinct topping currently on the board to a different valid kitchen topping so groups sharing an original topping shift deterministically. For **Gossip**, convert all other waiting non-criminal customers to the Gossip's topping. Never modify orders that are already `isHeld`.
7. **Banker auto-collect + new tips:** While `bankerTimer > 0`, immediately vacuum both existing `TipDrop`s _and_ any tip generated when a `DeliveryCourier` finishes arriving (awarding cash with a subtle floating `+$` popup).
8. **Simon Says sequence & stacking:** In Simon Says, only allow dispatching an order if `order.sequenceIndex === nextExpectedSequence` (or `order.sequenceIndex === null` for Policeman). When stacking multiple same-topping orders in Simon Says, validate that the stack contains _contiguous_ matching sequence indices starting at `nextExpectedSequence` (e.g., `#2` and `#3` are both Cheese), otherwise allow 1-at-a-time pickup in Simon Says for crystal clarity.
9. **Audio throttling:** Later levels spawn rapid overlapping pops, chimes, and phone rings that get harsh fast. Cap simultaneous instances of the same SFX (e.g., max `2` phone rings, minimum `60 ms` cooldown between identical chimes) and scale pitch slightly upward with `comboCount`.

---

## 8. Complete Campaign Catalog (Content & Pacing)

Split **content** from **math**: hardcode the 12 cities, 26 toppings, and 10 bonus presets below, while generating the 36 `DayDefinition` objects and exact `(x, y)` slot coordinates deterministically using the formulas and spacing rules in Sections 8.3–8.4.

### 8.1 The 12-City Campaign Catalog

The `theme` values reuse the 6-theme union (`suburb`, `metro`, `beach`, `arctic`, `moon`, `mars`) across pairs of areas.

| \#  | ID                | Name            | Theme    | Kitchens | Slots | Police | Patience | Days | New Archetype(s)                | Signature Unlocks              |
| :-: | :---------------- | :-------------- | :------- | :------: | :---: | :----: | :------: | :--: | :------------------------------ | :----------------------------- |
|  1  | `cloverdale`      | Cloverdale      | `suburb` |    2     |   8   |   No   | `18.0 s` |  3   | Regulars ($1\times$, $2\times$) | `onion`, `olive`               |
|  2  | `maple_heights`   | Maple Heights   | `suburb` |    2     |   9   |  Yes   | `16.5 s` |  3   | Crank Caller, Policeman         | `tomato`, `bell_pepper`        |
|  3  | `riverton`        | Riverton        | `metro`  |    3     |  10   |  Yes   | `15.0 s` |  3   | Banker                          | `bacon`, `ham`                 |
|  4  | `neon_midtown`    | Neon Midtown    | `metro`  |    3     |  11   |  Yes   | `14.0 s` |  3   | Movie Star                      | `meatball`, `corn`             |
|  5  | `palmside_cove`   | Palmside Cove   | `beach`  |    4     |  12   |  Yes   | `13.0 s` |  3   | Thief                           | `pineapple`, `anchovy`         |
|  6  | `coral_lagoon`    | Coral Lagoon    | `beach`  |    4     |  12   |  Yes   | `12.0 s` |  3   | Gossip                          | `shrimp`, `lobster`            |
|  7  | `frostpine_camp`  | Frostpine Camp  | `arctic` |    4     |  13   |  Yes   | `11.5 s` |  3   | Monk                            | `ice_cube`, `smoked_salmon`    |
|  8  | `glacier_village` | Glacier Village | `arctic` |    5     |  13   |  Yes   | `11.0 s` |  3   | Clown                           | `marshmallow`, `chocolate`     |
|  9  | `rapids_crossing` | Rapids Crossing | `metro`  |    5     |  14   |  Yes   | `10.5 s` |  3   | Graffiti Artist                 | `chicken_wing`, `french_fries` |
| 10  | `sunburst_atoll`  | Sunburst Atoll  | `beach`  |    5     |  14   |  Yes   | `10.0 s` |  3   | _Full roster_                   | `jalapeno`, `black_bean`       |
| 11  | `lunar_base_09`   | Lunar Base 09   | `moon`   |    6     |  15   |  Yes   | `9.5 s`  |  3   | _Full roster_                   | `rock_candy`                   |
| 12  | `olympus_crater`  | Olympus Crater  | `mars`   |    6     |  16   |  Yes   | `9.0 s`  |  3   | _Full roster_                   | `gold_leaf`                    |

**Unlock modal rule ("Pick 1 of 3"):** When clearing a city (including on replays), build the 3 choices by taking its **unowned signature unlocks first**, then padding up to 3 using the earliest unowned toppings from the global catalog. Once all 26 toppings are owned, skip the modal and award a **`+$2,000` Master Chef Bonus** instead.

### 8.2 The 26-Topping 4-Tier Catalog

Players start with **4 unlocked toppings** (enough to fill and swap the 2 kitchens on Day 1) and unlock the remaining **22** across the campaign. `Design Your Own Pizza` unlocks as soon as the player owns **5 toppings** (after clearing City 1). Each topping uses the value/stack curve from Section 4.2 (`$10/1`, `$20/2`, `$35/3`, `$50/4`).

#### Starters (Unlocked by Default)

| ID          |   Color   | Tier 1          | Tier 2      | Tier 3       | Tier 4         |
| :---------- | :-------: | :-------------- | :---------- | :----------- | :------------- |
| `cheese`    | `#F6C445` | Mozzarella      | Four-Cheese | Aged Reserve | Golden Melt    |
| `pepperoni` | `#C93B2B` | Pepperoni       | Crispy Cup  | Smoked Spice | Volcano Slice  |
| `mushroom`  | `#A98467` | Button Shroom   | Portobello  | Wild Porcini | Forest Truffle |
| `sausage`   | `#8D4B32` | Classic Sausage | Fennel Link | Tuscan Roast | Grillmaster    |

#### Unlockables (Cities 1–12)

| ID              |   Color   | Tier 1        | Tier 2          | Tier 3           | Tier 4            |
| :-------------- | :-------: | :------------ | :-------------- | :--------------- | :---------------- |
| `onion`         | `#C08497` | Sweet Onion   | Red Ring        | Caramelized      | No-Cry Pearl      |
| `olive`         | `#3D405B` | Black Olive   | Green Stuffed   | Kalamata         | Imperial Grove    |
| `tomato`        | `#E63946` | Roma Tomato   | Cherry Pop      | Sun-Dried        | Heirloom Ruby     |
| `bell_pepper`   | `#4CAF50` | Green Pepper  | Sweet Trio      | Fire-Roasted     | Rainbow Crunch    |
| `bacon`         | `#B54434` | Crisp Bacon   | Maple Glazed    | Thick-Cut        | Sizzle Crown      |
| `ham`           | `#F28482` | Deli Ham      | Honey Baked     | Parma Ribbon     | Royal Prosciutto  |
| `meatball`      | `#6F3B2C` | Mini Meatball | Herb-Rolled     | Braised Classic  | Nonna's Legend    |
| `corn`          | `#FFD166` | Sweet Corn    | Buttered Kernel | Charred Street   | Golden Harvest    |
| `pineapple`     | `#F4D35E` | Tidbit        | Grilled Ring    | Island Glaze     | Aloha Debate      |
| `anchovy`       | `#5C7AEA` | Anchovy       | Salted Fillet   | Garlic Cured     | Silver Decoy      |
| `shrimp`        | `#FF7F6B` | Bay Shrimp    | Garlic Butter   | Cajun Sear       | Captain's Catch   |
| `lobster`       | `#D62828` | Lobster Bite  | Drawn Butter    | Coastal Tail     | Five-Star Claw    |
| `ice_cube`      | `#7BDFF2` | Ice Cube      | Vanilla Chill   | Crushed Frost    | Absolute Zero     |
| `smoked_salmon` | `#FA8072` | Lox Slice     | Dill Cured      | Cedar Plank      | Fjord Platinum    |
| `marshmallow`   | `#FFF1E6` | Mini Puff     | Toasted Camp    | S'more Swirl     | Cloud Nine        |
| `chocolate`     | `#5C3317` | Milk Choco    | Dark Ganache    | Hazelnut Drizzle | Velvet Fondue     |
| `chicken_wing`  | `#D97724` | Crispy Wing   | Honey BBQ       | Tangy Buffalo    | Five Golden Wings |
| `french_fries`  | `#E9B44C` | Classic Fries | Crinkle Cut     | Garlic Parmesan  | Midnight Basket   |
| `jalapeno`      | `#2D936C` | Green Slice   | Pickled Zing    | Blistered Heat   | Dragon Breath     |
| `black_bean`    | `#3B2F2F` | Black Bean    | Spiced Mash     | Fiesta Simmer    | Beanstalk Beans   |
| `rock_candy`    | `#B388EB` | Sugar Crystal | Berry Quartz    | Comet Pop        | Nebula Geode      |
| `gold_leaf`     | `#EAB308` | Gold Flake    | 24-Karat        | Stardust Foil    | Galactic Mint     |

### 8.3 Map Layout Rules & Spawn Weights

Use **3 reusable layout templates** and a strict spacing contract inside the $960 \times 510$ playable area instead of hardcoding \~150 raw coordinates:

- **Safe margins:** $x \in [70, 890]$, $y \in [85, 455]$ (extra top margin leaves room for customer speech bubbles and radial patience rings).
- **Minimum distances (center-to-center):**
  - `CustomerSlot` to `CustomerSlot`: $\ge 105\text{ px}$
  - `Kitchen` to `Kitchen`: $\ge 120\text{ px}$
  - `CustomerSlot` to `Kitchen` / `Police`: $\ge 115\text{ px}$
- **3 layout templates** (assign cyclically across cities `0..11`, plus tiny seeded jitter $\pm 10\text{ px}$ for variety):
  - **`central_plaza`** (Cities 1, 4, 7, 10): Kitchens arranged in a neat center cluster/arc; Police centered directly below them; houses ringing the outer perimeter.
  - **`twin_avenues`** (Cities 2, 5, 8, 11): Kitchens split evenly down the left and right edges (1–3 per side); Police top-center; houses in two staggered vertical columns down the middle.
  - **`bottom_boulevard`** (Cities 3, 6, 9, 12): Kitchens + Police lined up along a bottom main street (easiest for mouse flicks and tablet thumbs); houses fanned across the upper two-thirds in a gentle grid.

#### Archetype Spawn Weights

Use relative weights when rolling a non-criminal customer from the city's allowed pool (criminals roll first via `criminalChance`, then pick uniformly among unlocked criminals):

| Archetype    | Weight | Order Multiplier | Patience Factor | Note                                                       |
| :----------- | :----: | :--------------: | :-------------: | :--------------------------------------------------------- |
| `regular_a`  |  `35`  |    $1\times$     |   $1.0\times$   | Always allowed                                             |
| `regular_b`  |  `25`  |    $2\times$     |   $1.0\times$   | Always allowed                                             |
| `banker`     |  `10`  |    $1\times$     |   $1.0\times$   | Auto-collect tips (`10 s`)                                 |
| `movie_star` |  `8`   |    $4\times$     |  $0.65\times$   | Drops `$500` tip                                           |
| `gossip`     |  `8`   |    $2\times$     |   $1.0\times$   | Converts waiting orders to hers                            |
| `monk`       |  `8`   |    $1\times$     |   $1.0\times$   | Slows time (`8 s`, skip in Memory/Simon recall)            |
| `clown`      |  `6`   |    $2\times$     |   $1.0\times$   | Scrambles waiting orders                                   |
| `policeman`  |  `0`   |    $4\times$     |   $1.1\times$   | **Never random-spawned** — only after reporting a criminal |

### 8.4 Day Pacing Formula (Replaces 36 Manual Objects)

With `3` days per city (`globalDay = cityIndex * 3 + dayNumber`, from `1` to `36`), generate each `DayDefinition` deterministically and keep a single manual override for `globalDay === 1` (`totalOrders: 8`, `cashGoal: 200`, `criminalChance: 0`, `spawnIntervalSec: { min: 2.8, max: 3.8 }`, `maxConcurrentOrders: 3`):

```ts
// src/game/engine/days.ts

export function generateDayDefinition(city: CityDefinition, dayNumber: 1 | 2 | 3): DayDefinition {
  const globalDay = city.index * 3 + dayNumber; // 1..36
  const totalOrders = Math.min(36, 10 + Math.floor(globalDay * 0.72));
  const avgPayoutPerOrder = 45 + city.index * 16; // Scales with expected topping levels
  const cashGoal = Math.round((totalOrders * avgPayoutPerOrder * 0.85) / 50) * 50;

  const minInterval = Math.max(0.95, 2.5 - globalDay * 0.045);
  const maxInterval = Math.max(minInterval + 0.5, 3.6 - globalDay * 0.055);
  const maxConcurrentOrders = Math.min(city.customerSlots.length - 1, 3 + Math.floor(globalDay / 4));
  const criminalChance = city.policeSlot ? Math.min(0.22, 0.08 + city.index * 0.012) : 0;

  // Partition totalOrders into waves for Memory & Simon Says (starts at 3..4, ramps to 7..9)
  const waveBase = Math.min(8, 3 + Math.floor(city.index / 2));
  const waveSizes: number[] = [];
  let remaining = totalOrders;
  let w = 0;
  while (remaining > 0) {
    const size = Math.min(remaining, Math.min(9, waveBase + Math.floor(w / 2)));
    waveSizes.push(size);
    remaining -= size;
    w++;
  }

  return {
    id: `${city.id}_d${dayNumber}`,
    cityId: city.id,
    dayNumber,
    totalOrders,
    cashGoal,
    spawnIntervalSec: { min: Number(minInterval.toFixed(2)), max: Number(maxInterval.toFixed(2)) },
    maxConcurrentOrders,
    allowedArchetypes: getAllowedArchetypesForCity(city.index),
    criminalChance: Number(criminalChance.toFixed(3)),
    waveSizes,
  };
}
```

### 8.5 Bonus Decorating Minigame Presets

Define each reference pizza by **pattern + count** and expand it deterministically on a normalized unit crust (`radius = 0.82` so nothing clips the edge):

- **`ring`:** $n$ stamps spaced evenly at radius `0.58`.
- **`double_ring`:** Outer ring of $n - 3$ at `0.68`, inner ring of `3` at `0.30`.
- **`cross`:** 4 radial arms at $0^\circ / 90^\circ / 180^\circ / 270^\circ$ + 1 center stamp.
- **`bullseye`:** 1 center stamp + `ring` of $n - 1$ around it.
- **`spiral`:** $n$ stamps increasing angle by $65^\circ$ and radius from `0.15` to `0.72`.
- **`smiley`:** 2 eyes at $(\pm 0.30, -0.25)$, 1 nose at $(0, 0)$, and an arc of $n - 3$ across the bottom.

| ID              | Name          | Layers (Topping Pool Slot + Pattern + Count)                     |
| :-------------- | :------------ | :--------------------------------------------------------------- |
| `classic_ring`  | Classic Ring  | `A: ring(6)`                                                     |
| `garden_cross`  | Garden Cross  | `A: cross(5)`, `B: ring(4)`                                      |
| `bullseye_pie`  | Bullseye      | `A: bullseye(5)`, `B: bullseye(7)`                               |
| `happy_slice`   | Happy Slice   | `A: smiley(7)`                                                   |
| `vortex`        | Turbo Vortex  | `A: spiral(6)`, `B: ring(4)`                                     |
| `twin_orbit`    | Twin Orbit    | `A: double_ring(8)`, `B: cross(5)`                               |
| `fiesta_wheel`  | Fiesta Wheel  | `A: ring(6)`, `B: ring(6)` (offset $30^\circ$), `C: bullseye(1)` |
| `meteor_shower` | Meteor Shower | `A: spiral(7)`, `B: double_ring(7)`                              |
| `double_smile`  | Party Face    | `A: smiley(8)`, `B: ring(6)`                                     |
| `grand_supreme` | Grand Supreme | `A: double_ring(9)`, `B: cross(5)`, `C: ring(4)`                 |

_(During a bonus round, map `A`, `B`, `C` to toppings the player currently owns so the tray never shows locked art.)_

---

## 9. Phased Copilot Build Plan & Prompts

Feed Copilot **one phase at a time**, keeping the engine pure and unit-tested before layering UI and side modes.

| Phase                               | Scope                                                                                                                                                                                          | Done Criteria                                                                                                                    |
| :---------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- |
| **1. Core Engine (Speed Mode)**     | `constants.ts`, `types.ts`, `prng.ts`, `toppings.ts` (4 starters), `customers.ts`, `orderLogic.ts`, `simulation.ts`.                                                                           | Zero DOM imports. Unit tests verify pickup/cancel, matching/mismatching dispatch, star drain to `game_over`, and tip expiration. |
| **2. Interactive Map UI & Loop**    | `GameStage.tsx`, `MapNodes.tsx`, `DeliveryOverlay.tsx`, `HeldTray.tsx`, `GameHud.tsx` (`960x600` scaled stage, radial patience rings, mouse + touch support, hotkeys `1`–`6` & `P`).           | Full Speed Mode day playable end-to-end with crisp placeholder SVG icons and clean desktop/tablet scaling.                       |
| **3. Special Callers & Police**     | Movie Star, Banker, Monk, Gossip, Clown, Crank Caller, Thief, Graffiti Artist, Policeman, Police Station node, and `coupon` mechanic (`$200` + `$100` scaling).                                | All 10 archetypes work per spec; criminals award `$500` and spawn Policeman; Gossip/Clown/Banker/Monk interactions unit-tested.  |
| **4. Combos, Frenzy & Progression** | 5-combo **Pizza Frenzy**, 4-tier topping leveling (value + `maxStack`), **Perfect Day Blimp** (`$30` bags), `Daily Report` (`$250`/half-star), `topping_unlock` (1 of 3), `localStorage` save. | Completing a day persists unlocked toppings/cities and topping levels; stacking up to 4 identical orders works cleanly.          |
| **5. Memory & Simon Says Modes**    | `modeControllers.ts` handling `memorize` -> `recall` (`?` flip) and `reveal` -> `recall` (strict sequence), including Policeman exceptions and disabling coupons in Simon Says.                | All 3 core modes playable across shared city maps with distinct wave pacing and accurate error handling.                         |
| **6. Full Catalog Data & Tests**    | `toppings.ts` (all 26), `cities.ts` (all 12 + 3 layout templates), `days.ts` (36 formula-paced days + Day 1 tutorial), `bonusPresets.ts` (all 10).                                             | `catalog.test.ts` passes: unique IDs, valid unlock refs, safe margins, minimum node spacing, and exact `waveSizes` sums.         |
| **7. Bonus Minigames & Polish**     | `BonusDecorate.tsx` (60s / 5 pizzas / `100 pts/s`), `PizzaDesigner.tsx` (unlocks at 5 toppings), `Menus.tsx`, `soundEngine.ts` (throttled Web Audio SFX).                                      | Complete loop from Title -> Kitchen Setup -> Days -> Bonus Round -> Unlock -> Next City; mute & pause work reliably.             |

### Ready-to-Paste Copilot Prompts

#### Phase 1 — Core Engine (Speed Mode)

> Read `docs/PIZZA_FRENZY_SPEC.md` (Sections 3, 4.1, 4.4, 6, and 7). Create the headless game engine for a solo _Pizza Frenzy_–style order-dispatch web game under `src/game/engine/` (`constants.ts`, `types.ts`, `prng.ts`, `toppings.ts`, `customers.ts`, `orderLogic.ts`, `simulation.ts`) using strict TypeScript with zero React or DOM imports, plain English strings only. Implement **Speed Mode** basics in a `960x600` logical space:
>
> 1. Seeded spawning of regular customers (`1x`, `2x`) on open `CustomerSlot`s with decaying patience timers, requesting toppings assigned to active `Kitchen`s.
> 2. Pure action dispatcher (`pickUpOrder`, `cancelHeld`, `dispatchToKitchen`, `collectTip`) supporting a `HeldStack` (matching toppings only; cancel returns orders without penalty).
> 3. Correct dispatch awards `toppingValue * customerMultiplier`, decrements `ordersRemaining`, and launches a `DeliveryCourier` (`0.45s`) that spawns a clickable `TipDrop` (`6s` TTL).
> 4. Wrong dispatch or expired patience lowers the 5-star rating (`0..5`, `0.5` steps) and breaks combo; reaching `0` triggers `game_over`. Finishing all orders transitions to `daily_report`. Include Vitest unit tests covering pickup/cancel, match vs. mismatch, tip spawning/expiry, and game over.

#### Phase 2 — Interactive Map UI & Loop

> Build the responsive UI layer (`src/game/ui/`: `GameStage.tsx`, `MapNodes.tsx`, `DeliveryOverlay.tsx`, `HeldTray.tsx`, `GameHud.tsx`) driving the Phase 1 engine via `requestAnimationFrame` (clamping raw frame delta to `0.05s`) and emitting throttled `HudSnapshot` updates. Render the `960x600` stage as a proportionally scaled DOM/SVG container (great for both mouse and touch) with clean placeholder icons: house nodes with speech bubbles and animated SVG radial patience rings, numbered kitchen cards (`1`–`6` hotkeys + click/tap), Police Station placeholder (`P` hotkey), animated SVG delivery arcs + moving courier dots, clickable `TipDrop` badges (blinking last `2s`), and floating `+$` popups. Support both desktop (cursor-following stack badge + right-click/Esc cancel) and touch (docked `HeldTray` pill showing stack count and Cancel button).

#### Phase 3 — Special Callers & Police

> Read `docs/PIZZA_FRENZY_SPEC.md` (Sections 4.5, 7, and 8.3). Add the full customer archetype roster, weighted spawning, Police Station dispatch, and Coupons to the engine and UI:
>
> - **Movie Star** (`4x`, `0.65x` patience, `$500` tip).
> - **Banker** (triggers `10s` auto-collect for existing and newly arriving tips).
> - **Monk** (`1x`, slows patience drain and spawn timers to `0.5x` for `8s`).
> - **Gossip** (converts other waiting non-held, non-criminal orders to match her topping).
> - **Clown** (remaps other waiting non-held, non-criminal toppings deterministically to different active kitchen toppings).
> - **Criminals** (**Crank Caller**, **Thief**, **Graffiti Artist**): excluded from `totalOrders` and perfect-day checks; visually telegraphed; reporting to the **Police Station** awards `$500` and spawns a **Policeman** (`4x`, requesting the same topping as the most recently reported criminal). Sending to a kitchen breaks combo (Crank Caller), steals `$150` + `-0.5` star (Thief), or obscures that kitchen for `5s` + `-0.5` star (Graffiti Artist).
> - **Coupons** (per kitchen, starts at `$200`, `+$100` each use): spends cash to shift waiting orders toward that kitchen's topping. Add unit tests for every archetype, Police/Policeman spawning, and Gossip+Clown resolution order.

#### Phase 4 — Combos, Frenzy & Progression

> Read `docs/PIZZA_FRENZY_SPEC.md` (Sections 4.2, 4.3, and 4.4). Implement combos, **Pizza Frenzy**, topping leveling, and progression:
>
> 1. Track consecutive correct dispatches; reaching **5** triggers **Pizza Frenzy** (`10s` frenzy multiplier + visual burst) and levels the active topping up by `+1` (max Level `4`, with escalating `baseValue` `10/20/35/50` and `maxStack` `1/2/3/4`). Allow stacking multiple identical-topping waiting orders up to `maxStack`.
> 2. On completing a **Speed Mode** day with zero missed/wrong legitimate orders, run the `blimp_bonus` phase: a blimp drifts across the top of the map dropping clickable **`$30` money bags**.
> 3. Build `daily_report` (orders delivered, accuracy, sales bonus if `cash >= cashGoal`, satisfaction bonus of `$250` per half-star), `topping_unlock` (pick `1` of `3` toppings after clearing an area's final day, awarding `+$2,000` Master Chef Bonus if all 26 are owned), and `localStorage` persistence for unlocked cities, toppings, topping levels, and high scores.

#### Phase 5 — Memory & Simon Says Modes

> Read `docs/PIZZA_FRENZY_SPEC.md` (Sections 5.2, 5.3, and 7). Add `src/game/engine/modeControllers.ts` and UI updates for **Memory Mode** and **Simon Says Mode** sharing the same city maps and unlocking rules:
>
> - **Memory Mode:** Discrete waves (`waveSizes`). Show all topping bubbles for `2.0 + waveSize * 0.9` seconds (`memorize`), then flip bubbles to `?` (`recall`). Pause patience drain during recall. Keep coupons enabled.
> - **Simon Says Mode:** Discrete waves. Highlight and reveal customers one by one with a sequential beat (`reveal`), then flip to `?` (`recall`). Require dispatching orders in exact `sequenceIndex` order (disable coupons). Out-of-order dispatch breaks combo and deducts satisfaction.
> - **Policeman exceptions:** In Memory Mode, Policeman's order stays visible (`isHidden = false`) unless altered by Gossip/Clown. In Simon Says, Policeman has `sequenceIndex = null` and can be dispatched at any point in the sequence. Add unit tests verifying wave transitions, strict sequence enforcement, and Policeman exceptions.

#### Phase 6 — Full Campaign Catalog & Validation Tests

> Read `docs/PIZZA_FRENZY_SPEC.md` (Section 8). Populate the full English-only campaign catalog:
>
> 1. `src/game/engine/toppings.ts`: all 26 toppings (4 starters + 22 unlockables), 4 tiers each, plus 1 short playful English `funFact` per topping.
> 2. `src/game/engine/cities.ts`: all 12 cities using the 3 deterministic layout templates (`central_plaza`, `twin_avenues`, `bottom_boulevard`) inside `960x510` with seeded jitter.
> 3. `src/game/engine/days.ts`: `generateDayDefinition` + `globalDay === 1` tutorial override (`totalOrders: 8`, `cashGoal: 200`, `criminalChance: 0`).
> 4. `src/game/engine/bonusPresets.ts`: all 10 presets with pattern-to-coordinate expansion on a unit crust (`radius = 0.82`). Add a Vitest unit test in `src/game/engine/__tests__/catalog.test.ts` that asserts:
>
> - All 26 topping IDs are unique, have 4 tiers, and every city's `unlockPool` references valid IDs.
> - Every city's `customerSlots`, `kitchenSlots`, and `policeSlot` stay inside safe margins (`x` in `[70, 890]`, `y` in `[85, 455]`) and obey minimum center-to-center spacing (`105px` slot-slot, `120px` kitchen-kitchen, `115px` slot-kitchen/police).
> - Every generated day's `waveSizes` sum exactly to `totalOrders`, and `globalDay === 1` has `criminalChance === 0`.

#### Phase 7 — Bonus Minigames, Menus & Polish

> Read `docs/PIZZA_FRENZY_SPEC.md` (Sections 5.4, 5.5, and 7). Complete the game with:
>
> 1. `src/game/engine/bonusEngine.ts` + `BonusDecorate.tsx`: `60s` minigame to recreate `5` reference pizzas by stamping toppings onto a crust; score via nearest-neighbor position accuracy (`18px` perfect, `32px` partial) + `100` points per second remaining; never causes game over.
> 2. `PizzaDesigner.tsx`: unlocks after collecting `5` toppings; lets the player stamp unlocked toppings onto custom pizzas, name/save/delete them (keeping at least `1`), and assign them to kitchens.
> 3. `Menus.tsx` (Title, Mode Select, City Map, Kitchen Setup, Pause, Game Over) and `soundEngine.ts` (Web Audio synthesizer with pitch-scaling on combo, mute toggle, and strict per-sound throttling so overlapping phone rings/chimes never clip).
