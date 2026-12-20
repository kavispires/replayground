# FlipToons — Solo Simulator Benchmarks & Bot Specification

A technical and balance-testing specification for simulating solo _FlipToons_ across Seasons 1–5. Anchor all tuning around **relative calibration**: run the exact same bot suite on official **Season 1 and Season 2** first to establish your target performance envelope, then tune **Seasons 3–5** to land inside that band.

Because solo _FlipToons_ is a strict race against deck exhaustion—hitting **30+ Fame in a single Check Fame phase** before the Toon deck can no longer refill the 5-card market, with no Final Flip—every metric measures both **Fame velocity** and **variance control**.

---

## 1. Simulation Setup & Core Solo Clock

Implement the simulator strictly around the official solo ruleset so telemetry reflects tabletop play:

- **Market & Economy:** Five price slots (**3, 4, 7, 10, 15** Fame) sorted lowest-to-highest rank; up to **2 actions** per Market phase (Hire or Dismiss, any mix). Dismiss costs **5 Fame** and is illegal if the player has fewer than 4 cards in their deck.
- **The Solo Clock:** Before dealing the opening 5-card market from the 53-card Toon deck, remove cards according to difficulty:
  - **Easy (Slapstick Starter):** Remove 17 cards (31 cards in draw pile after initial market)
  - **Normal (Wacky Workload):** Remove 20 cards (28 cards in draw pile after initial market)
  - **Hard (Maniacal Mayhem):** Remove 23 cards (25 cards in draw pile after initial market)
- **End-of-Turn Market Burn:** After each Market phase, refill the market to 5 cards, **discard the leftmost and rightmost cards**, and refill back to 5. On Normal difficulty, burning 2–4 cards per turn creates a tight **8 to 11 turn clock**.
- **Sample Size:** Run **5,000–10,000 games** per deck, difficulty, and bot pairing. This keeps win-rate noise within roughly $\pm 1\%$ and provides sufficient appearances for 1-copy Rank 21–25 cards and Rank 27 Cameos.
- **Season 5 Solo Ruling (Lock Before Coding):** Because official solo mode skips the Final Flip, explicitly configure how `ROYALTIES` interact with the 30-Fame win trigger:
  - _Option A (Strict Economy):_ Royalties never count toward the 30-Fame win threshold.
  - _Option B (Final-Turn Cushion):_ Up to 3 Royalties may be added to Fame only on the final turn before the Toon deck runs dry.

---

## 2. Benchmark Parameters & Telemetry

Track both **macro deck health** and **per-card telemetry**. Target ranges below assume Normal difficulty (20 cards removed) using the primary Rollout EV Bot, calibrated against Seasons 1–2.

### Macro & Per-Card Targets

| Metric                                                             | Healthy Target (Normal Solo)                                | What It Catches When Off-Target                                                                                                                |
| :----------------------------------------------------------------- | :---------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| **Win Rate Curve** _(Easy / Normal / Hard)_                        | **Easy:** 75–85%<br>**Normal:** 55–70%<br>**Hard:** 35–50%  | Flat curve across difficulties means RNG dominates skill; over 80% on Normal means the deck snowballs too easily.                              |
| **Skill Gap** _(Smart Bot minus Greedy/Random)_                    | **+20% to +35% win rate**                                   | Below +15% means the deck autopilots itself (synergies do not matter); above +45% means casual play feels punishing.                           |
| **Median Winning Turn**                                            | **Turns 7.5 – 9.5**                                         | Winning on Turn 5–6 signals unchecked slot-expansion or economy; winning mostly on Turn 10–11 means the deck struggles to beat 5 Fame/slot.    |
| **Fame Curve** _(Median by Turn)_                                  | **T1:** 4–6 · **T3:** 9–12<br>**T5:** 15–18 · **T7:** 22–26 | Dip on T1–T2 flags weak Starting Packs or overpriced early ranks; flatline on T6–T8 flags weak mid-to-late capstones.                          |
| **Dead-Turn Rate** _(Turns with 0 actions)_                        | **Under 8% of turns**                                       | High dead-turn rate means early Fame is too swingy (watch Season 4 spot cards and Season 5 low-Fame Royalty engines).                          |
| **Avg. Revealed Grid Size at Win**                                 | **6.5 – 8.0 cards**<br>_(Season 3: 7.5 – 9.0)_              | Over 9.5 cards consistently means stackers or `FLY` cards trivialize the 30-Fame threshold.                                                    |
| **Card Pick Rate** _(Hired $\div$ seen & affordable)_              | **15% – 70% per card**                                      | Under 5% indicates a dead/unplayable card; over 85% indicates an auto-pick that crowds out decisions.                                          |
| **Card Win-Rate Delta (GID)** _(Deck WR with card minus baseline)_ | **Within $\pm 8\%$ of season avg.**                         | Above +10% flags an overtuned outlier (check Rank/Base Fame); below -10% flags a trap card.                                                    |
| **Ability Trigger / Whiff Rate**                                   | **45% – 85% firing rate**                                   | Flags orphaned mechanics—e.g., `WAKE` never seeing a face-down card, `RECALL` hitting an empty pile, or `FLY` overflowing over 50% of reveals. |

### Season-Specific Telemetry Counters

- **Season 3 (`FLY` + `RECALL` + `WAKE`):** Sky Row overflow dismissals per game, average number of valid `RECALL` targets when a `RECALL` card flips, and `WAKE` whiff rate.
- **Season 4 (`HIBERNATE` + `SWAP` + `WAKE`):** Average cards hibernating per turn (watch for board-lock where fewer than 2 fresh cards deal), average net Fame gained per `SWAP`, and Space 1 / Space 6 hit rates.
- **Season 5 (`ROYALTIES` + `SPOTLIGHT` + `WAKE`):** Unspent Royalties remaining at game end (high leftovers indicate too many generators or too few sinks), average Spotlight die value on wins vs. losses, and Ocelot/Emu self-flip rate.

---

## 3. Bot Personas (4-Bot Suite)

Run all four bot personas on every deck so neither brittle combos nor overtuned stat-sticks go unnoticed:

### 1. Random Legal Bot _(Luck Floor)_

- Uniformly chooses among all legal 1- and 2-action combinations (passes only if no action is affordable).
- **Purpose:** Measures raw baseline luck. If this bot wins more than 15–20% on Normal, base Fame across the deck is inflated.

### 2. Naive Greedy Bot _(Casual Human Proxy)_

- Evaluates every card using a static **expected Fame** lookup table (base Fame plus average conditional bonus on a generic board).
- Always hires the highest-EV affordable card and dismisses the lowest-EV face-up card in its grid whenever dismissing improves average deck Fame more than hiring.
- **Purpose:** Verifies whether the deck plays intuitively without deep combo planning and catches raw stat-sticks that outperform synergies.

### 3. Rollout EV Bot _(Primary Benchmark — "Smart Human")_

Because shuffling and flipping a 6-to-12-card deck takes microseconds, this bot simulates its own next turn during the Market phase instead of relying on brittle hand-coded synergy rules:

1. Enumerate every legal 0-, 1-, and 2-action combination in the Market (typically 15–40 candidates per turn).
2. For each candidate action pair, build the resulting hypothetical deck and run $N = 30\text{ to }50$ fast Monte Carlo flips.
3. Score each candidate using a **phase-aware objective function** based on estimated turns remaining ($\text{turnsLeft} \approx \lfloor \text{toonDeckSize} / 3 \rfloor$):
   - **Early Game (Turns 1–3):**
     $$\text{Score} = \mathbb{E}[\text{Fame}] + 1.5 \cdot \text{StartersDismissed} + 0.8 \cdot \text{RoyaltiesGained} + 0.5 \cdot \text{SynergySeedBonus}$$
     _(Prevents skipping slow early investments like Hen, Sparrow, Tortoise, or Mink.)_
   - **Mid Game (Turns 4–6):**
     $$\text{Score} = \mathbb{E}[\text{Fame}] + 12 \cdot P(\text{Fame} \ge 30)$$
   - **Endgame ($\text{turnsLeft} \le 3$):**
     $$\text{Score} = P(\text{Fame} \ge 30) \quad (\text{tiebreak by } \mathbb{E}[\text{Fame}])$$
     _(Encourages high-variance finishing lines like Dingo, Bull, or triggering a Cameo when safe 26-Fame lines cannot win.)_

### 4. Archetype-Forced Bots _(Synergy Stress Testers)_

- Clone the Rollout EV Bot and add a flat **+2.5 hiring bias** toward cards sharing a specific mechanic or tag (e.g., _All-In `FLY`_, _All-In `RECALL`_, _All-In `HIBERNATE`_, _All-In `SWAP`_, _All-In `SPOTLIGHT`_, _All-In `ROYALTIES`_).
- **Purpose:** Tests whether chasing a season's headline mechanic actually wins games or acts as a trap. Every headline archetype should land within $\pm 5\text{–}8\%$ of the general Rollout EV Bot's win rate.

---

## 4. Deterministic Micro-Heuristics for Interactive Keywords

Keep mid-flip and end-of-grid decisions fast and deterministic so they execute cleanly inside the Rollout EV Bot's inner Monte Carlo loop:

| Keyword / Choice                         | Fast Bot Heuristic                                                                                                                                                                                                                               |
| :--------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`SWAP`** _(End-of-grid)_               | Brute-force all legal swaps on the completed grid (at most 15 pairs for "any two", at most 4 for "adjacent") and keep the highest-Fame configuration.                                                                                            |
| **`SWAP`** _(Mid-flip)_                  | Swap only if the move immediately activates a positional bonus (e.g., Space 1 for Lemur, Corner for Wallaby) or moves a high-rank card away from an adjacent dismisser.                                                                          |
| **`HIBERNATE`** _(Target choice)_        | Score each eligible face-up card by its current Fame; lock the highest card scoring **at least 5 Fame** (or highest Base Fame if none reach 5). Never lock a Rank 0 starter unless forced.                                                       |
| **`RECALL`** _(To grid/stack)_           | Pick the dismissed card that adds the most immediate Fame (ignoring reveal abilities when specified).                                                                                                                                            |
| **`RECALL`** _(To deck)_                 | Pick the dismissed card with the highest Base Fame + Rank (skipping Rank 0 cards unless recalling Ant/Hamster with a known dismisser in the deck).                                                                                               |
| **`WAKE`**                               | Wake the face-down card with the highest net Fame gain. For Warthog (wake + re-activate), evaluate each face-down target and keep the highest resulting board total.                                                                             |
| **`SPOTLIGHT`** _(Die control / Reroll)_ | For Lobster, Narwhal, and Unicorn, evaluate all legal die values (only 6 states) and choose the maximum board total. For Toucan, reroll whenever the current die produces lower total Fame than the average across faces 1–6.                    |
| **`ROYALTIES`** _(Spending)_             | Include banked Royalties inside the Rollout EV action enumerator so every unlocked hire/dismiss is evaluated automatically; apply a small retention penalty if the deck contains upkeep cards (Ocelot, Manatee) or spenders (Mandrill, Wolf).    |
| **`CAMEO` (Rank 27)**                    | **Activate** if it wins immediately (30+ Fame), OR if $\text{turnsLeft} \le 2$, OR if it is Turn 2–4 and Dragon purges 3+ starters; otherwise **flip face-down to save**.                                                                        |
| **Big Button (Rank 26)**                 | Activate **grid recast** if current Fame is at least 4 points below the deck's expected Fame (or on the final 1–2 turns when under 30). Activate **market refresh** if the best available market action improves deck EV by less than +0.5 Fame. |

---

## 5. Diagnostic Red Flags & Tuning Guide

| Simulation Symptom                                                  | Likely Root Cause                                                                                | Recommended Design Fix                                                                                                   |
| :------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| **Smart Bot wins over 80% on Normal**                               | Too many cheap slot-expanders (`FLY`, stackers) or unchecked Royalty generation.                 | Raise Ranks by +2 to +3 on top-performing stackers, or lower Base Fame by 1 on Ranks 1–8.                                |
| **Archetype Bot lags Smart Bot by over 12%**                        | Too few enablers (high whiff rate) or payoffs are buried too high in Ranks 20–25.                | Add 1 copy to a low-rank enabler (trimming a generic mid-rank card to hold 53 copies) or move a payoff into Ranks 10–15. |
| **High win rate on Easy, collapse on Hard**                         | Engine takes too many turns to come online (slow early ramp).                                    | Increase Turn 1–3 Fame on the Starting Pack or lower the Rank of 1–2 key early enablers.                                 |
| **Single card has +15% GID Win-Rate Delta**                         | Under-ranked or under-taxed mechanic (e.g., permanent `HIBERNATE` or free `RECALL`).             | Add a drawback, tighten the trigger condition, or shift its Rank upward into the 10–15 Fame price slots.                 |
| **Extreme variance** _(e.g., Turn 7 P10 is 8 Fame, P90 is 34 Fame)_ | Over-reliance on all-or-nothing conditions (Spotlight rolls or Space 1/6 without enough `SWAP`). | Increase copy count of glue/control cards (Lobster, Gecko, Chameleon) by 1.                                              |
