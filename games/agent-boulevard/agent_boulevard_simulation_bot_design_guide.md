# Agent Boulevard: Simulation & Bot Design Guide

This document outlines the architecture for **Agent Boulevard**, a single-player adaptation of Agent Avenue (Standard Mode) against an AI opponent.

---

## 1. Data Structures

Because the game rules rely purely on card names, quantities, and the 3-tier value arrays, your simulation and bot logic do not need to hardcode specific agents. Everything can be calculated dynamically from your card definitions.

### Card Definition (Input)

```typescript
type CardValue = number | 'WIN' | 'LOSE'; // e.g., [2, 3, -1] or [1, 1, 'WIN']

interface CardDefinition {
  name: string;
  values: [CardValue, CardValue, CardValue]; // Index 0 = 1st copy, 1 = 2nd, 2 = 3rd+
  quantity: number; // Parsed from your string property
}
```

### Game State

```typescript
interface PlayerState {
  id: 'HUMAN' | 'BOT';
  position: number; // Tracks total spaces moved (0 to 14+). Starts at 0 and 7.
  hand: CardDefinition[]; // Max 4 cards
  tableau: Record<string, number>; // Tracks count of recruited agents, e.g., { "Double Agent": 2 }
}

interface GameState {
  deck: CardDefinition[];
  discard: CardDefinition[]; // Used if deck runs out (reshuffle)
  players: {
    HUMAN: PlayerState;
    BOT: PlayerState;
  };
  activePlayer: 'HUMAN' | 'BOT';
  winner: 'HUMAN' | 'BOT' | null;
}
```

---

## 2. Core Simulation Loop (Standard Mode)

### Setup

1. **Build Deck:** Expand your `CardDefinition` list based on `quantity` and shuffle.
2. **Board Positions:** Set `HUMAN.position = 0` and `BOT.position = 7` (opposite sides of a 14-space circular track).
3. **Deal:** Each player draws 4 cards.

### Turn Phases

1. **Offer (Active Player):**
   - The active player selects 2 cards from their hand with **different names**.
   - _Edge Case:_ If a player holds 4 identical cards, they discard their hand and draw 4 new cards before offering.
   - One card is designated `FACE_UP`, the other `FACE_DOWN`.
2. **Draft (Opponent):**
   - The opponent chooses either the `FACE_UP` or `FACE_DOWN` card.
   - The opponent recruits their chosen card; the active player recruits the unchosen card.
3. **Resolve Recruiting (Simultaneous or Active Player First):**
   - Add the recruited card to the player's `tableau` (incrementing the count for that card's `name`).
   - Look up the effect at `card.values[Math.min(count - 1, 2)]`.
   - If `number`: Add to `player.position` (can be negative, moving backward).
   - If `'WIN'` (Codebreaker 3rd copy): Set `winner = player`.
   - If `'LOSE'` (Daredevil 3rd copy): Set `winner = opponent`.
4. **Check Catch Condition:**
   - Because the track has 14 spaces and players start 7 spaces apart, a player catches their opponent when their net lead increases by 7 spaces:
   - `HUMAN` wins if `HUMAN.position - BOT.position >= 7` (adjusted for initial offset: if Human starts at 0 and Bot at 7, Human catches Bot when `HUMAN.position >= BOT.position`, and Bot catches Human when `BOT.position - HUMAN.position >= 14`).
   - _Tip for cleaner math:_ Track `distanceToTarget` for each player (both start at `7`). When a player moves $+X$, their `distanceToTarget` decreases by $X$, and the opponent's `distanceToTarget` increases by $X$. **If `distanceToTarget <= 0`, that player wins!**
5. **Cleanup:**
   - Both players draw back up to 4 cards from the deck.
   - Swap `activePlayer`.

---

## 3. Bot Logic & Decision Engine

In _Agent Boulevard_, the bot has two distinct tasks: **Drafting** (picking between a known card and a mystery card) and **Offering** (splitting two cards to bait the human).

To keep the bot fast and smart without needing deep neural networks, use a **Utility Scoring Function** combined with **Probability Estimation**.

### Step A: Evaluating a Card for a Specific Player

Write a helper function `evaluateCardFor(card, player, opponent)` that returns a numerical score representing how good that card is for `player`:

- **Immediate Win (`'WIN'` or `distanceToTarget - move <= 0`):** Return `+1000`
- **Immediate Loss (`'LOSE'`):** Return `-1000`
- **Movement Score:** `move * 10` (Moving forward is good; moving backward is bad).
- **Setup Potential (Future Value):**
  - Look at the _next_ tier in `card.values` (e.g., if this is their 1st copy, look at index `1`).
  - If the next tier is `'WIN'`, add `+25` (threatening a win on a future turn).
  - If the next tier is `'LOSE'`, add `-25` (putting them in danger of losing later).
  - If the next tier has high movement (e.g., $+3$), add `+10`.

### Step B: Bot as the Drafter (Choosing Face-Up vs. Face-Down)

When the human offers a `faceUpCard` and a `faceDownCard`, the bot compares the known value of the `faceUpCard` against the **Expected Value (EV)** of the unknown `faceDownCard`.

1. **Calculate Face-Up Score:**
   `scoreUp = evaluateCardFor(faceUpCard, BOT, HUMAN)`
2. **Calculate Face-Down Expected Value (Card Counting):**
   - Look at all unseen cards (Deck + Human's Hand).
   - Filter out any card that shares a `name` with `faceUpCard` (since players must offer two _differently named_ cards).
   - Average the `evaluateCardFor(unknownCard, BOT, HUMAN)` across all remaining valid cards to get `expectedScoreDown`.
3. **Apply Bluff Adjustment (Psychology):**
   - Humans rarely put a game-winning card face-down unless they are reverse-bluffing. However, humans _frequently_ put a 3rd Daredevil (`'LOSE'`) or a heavy negative-movement card face-down.
   - Apply a slight pessimism penalty to the mystery card: `adjustedScoreDown = expectedScoreDown - 5`.
4. **Decision:**
   - If `scoreUp >= adjustedScoreDown`, pick `FACE_UP`. Otherwise, pick `FACE_DOWN`.

### Step C: Bot as the Offerer (Splitting 2 Cards)

When it is the bot's turn to offer, it generates all valid pairs of differently named cards from its 4-card hand (up to 6 pairs, 12 permutations of Face-Up/Face-Down).

For each permutation `(upCard, downCard)`:

1. **Simulate Human Choice:**
   - Calculate `humanValueUp = evaluateCardFor(upCard, HUMAN, BOT)`.
   - Estimate what the human thinks `downCard` is worth (`humanEstDown`), using the same card-counting logic from the human's perspective.
   - Predict that the human will take `upCard` if `humanValueUp > humanEstDown` (or use a softmax probability if you want the bot to account for human unpredictability).
2. **Calculate Net Outcome for Bot:**
   - **Scenario 1 (Human takes `upCard`, Bot gets `downCard`):**
     `netScore1 = evaluateCardFor(downCard, BOT, HUMAN) - evaluateCardFor(upCard, HUMAN, BOT)`
   - **Scenario 2 (Human takes `downCard`, Bot gets `upCard`):**
     `netScore2 = evaluateCardFor(upCard, BOT, HUMAN) - evaluateCardFor(downCard, HUMAN, BOT)`
3. **Select Best Offer:**
   - Weight `netScore1` and `netScore2` by the probability of the human making each choice.
   - Pick the `(upCard, downCard)` pair with the highest expected net score.

---

## 4. Recommended Difficulty Tuning

Once the base logic works, you can easily add difficulty settings by tweaking two parameters:

- **Easy Bot:** Ignores card counting (assumes `expectedScoreDown = 0`) and adds random noise (`±15`) to its evaluations so it occasionally falls for obvious traps.
- **Medium Bot:** Uses the exact heuristic and card-counting logic outlined above.
- **Hard Bot:** Tracks the exact cards the human has previously seen/drawn (if applicable) and runs a **1-turn lookahead** (checking if giving the human a 2nd copy of a card enables a lethal combo with cards still in the deck).
