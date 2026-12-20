# Got Five! - Development Plan & Architecture

_A Single-Player Digital Adaptation against AI_

## 1. Game Rules & Mechanics

**Got Five!** is a deduction board game where players must logically figure out the 5 secret tiles hidden on their own racks, which they cannot see but everyone else can [cite: 1.1.1].

### Components

-   **60 Tiles:** Numbered 1 through 60, evenly distributed across 5 colors [cite: 1.1.1, 1.1.3]. Each tile also has 1, 2, or 3 dots at the bottom [cite: 1.2.2].
-   **Player Racks:** Holds 5 tiles facing outward [cite: 1.1.1].
-   **Deduction Sheets:** Grids showing all 60 numbers for crossing out impossibilities [cite: 1.1.1, 1.1.3].

### Setup

1.  Each player receives 5 random tiles (one of each color) placed on their rack facing the other players [cite: 1.1.3].
2.  Crucially, another player (or the game engine) sorts these 5 tiles in **ascending numerical order** from left to right on the rack [cite: 1.1.3].
3.  A starting pool of 5 face-up tiles is revealed in the center [cite: 1.1.3].

### The Turn Loop

On your turn:

1.  **Reveal:** Flip over a new tile from the supply and add it to the face-up center pool [cite: 1.1.3].
2.  **Ask a Question:** Choose any face-up tile in the pool and ask an opponent to do one of two things:
    -   **Categorize (Sort):** The opponent indicates exactly where the chosen tile would slot into your 5 hidden tiles to maintain ascending numerical order [cite: 1.2.3, 1.3.1].
    -   **Compare:** The opponent compares the chosen tile's dot count to a specific tile on your rack, answering whether they have the same number of dots [cite: 1.2.2, 1.3.1].
3.  **Deduce:** Use the information to cross off impossible numbers on your deduction sheet [cite: 1.2.2]. Since you can see your opponents' tiles and the center pool, you automatically know those numbers are not yours [cite: 1.2.2, 1.2.3].
4.  **Declare:** At any time, if you think you know your 5 numbers exactly, you shout "Got Five!" and guess them [cite: 1.2.3]. If you are right, you win immediately; if wrong, you are eliminated [cite: 1.2.3].

---

## 2. Platform Implementation Details

We will enforce a strict separation of concerns between the Game State (Truth) and the View Layer.

### Core Tech Stack

-   **Vite:** Blazing fast development server and build tool.
-   **React:** Renders the UI and reacts to Zustand state changes.
-   **TypeScript:** Enforces strict typings for `Tile`, `Player`, `Color`, and `Action`.
-   **Zustand:** Headless state management. It will house the game state outside the React component tree to avoid excessive re-renders when AI matrices update.
-   **Ant Design (antd):** UI component library for polished layouts, grids, modals, and typography.

### Component Implementation breakdown

-   **The Engine (`/engine/store.ts`):**
    -   Maintains the `Deck` (array of unrevealed tiles), `CenterPool` (face-up tiles), and `Players` (array of objects containing racks and deduction matrices).
    -   Exposes `dispatch` actions like `executeTurn(playerId, action, targetTile, targetSlot)`.
-   **The Board UI (`/components/board/GameTable.tsx`):**
    -   Uses Ant Design `Row` and `Col` to position player racks around a central hub.
-   **Player Racks (`/components/board/Rack.tsx`):**
    -   Maps over a player's 5 slots. If `isHuman`, it renders the back of the tiles (just showing color). If `isBot`, it renders the numbers and dots face up.
-   **Deduction Sheet (`/components/ui/DeductionSheet.tsx`):**
    -   An Ant Design `Checkbox.Group` or grid of toggleable tags allowing the human player to cross out numbers manually.
-   **Action Prompts (`/components/ui/ActionModal.tsx`):**
    -   When the human clicks a center tile, an AntD `Modal` opens to select `Sort` or `Compare`, and which opponent to target.

---

## 3. AI Opponent Specifications

The Bots rely on a core `DeductionEngine` that sweeps their possibility matrix whenever new information is revealed. What differentiates them is their _personality_ (heuristic weighting) and guessing threshold.

### Core Deduction Sweep (All Bots)

-   **Passive Deduction:** Bots instantly cross off any number they see on opponent racks or the center pool.
-   **Sort Logic:** If a "Sort" reveals a tile (e.g., 25) goes into slot 3, the Bot eliminates all numbers 25 and above from slots 1 and 2, and all numbers 25 and below from slots 4 and 5.
-   **Compare Logic:** Eliminates numbers based on dot counts (e.g., if target tile has 2 dots, and answer is "No", eliminate all 2-dot numbers from that slot's possibilities).

### Personalities

#### A. The Logician (High difficulty)

-   **Playstyle:** Methodical and mathematically perfect.
-   **Action Weighting:** Heavily favors **Sort**. It evaluates the center pool and selects the tile closest to the median of its remaining possibilities to cut the search space in half (Binary Search).
-   **Guessing Threshold:** 100% certainty. It will only declare "Got Five!" when exactly 1 possibility remains per slot.

#### B. The Gambler (Medium difficulty)

-   **Playstyle:** Risk-tolerant, looking for lucky snipes.
-   **Action Weighting:** Heavily favors **Compare**. It targets tiles that have rare dot counts (e.g., 3 dots) to quickly eliminate large chunks of a specific color if it gets a hit.
-   **Guessing Threshold:** ~75% certainty. If a slot is narrowed down to 2-3 numbers, it will randomly roll to take a guess, risking elimination for a faster win.

#### C. The Wildcard (Low difficulty)

-   **Playstyle:** Mimics a distracted or illogical human.
-   **Action Weighting:** Completely random. Might ask questions that mathematically provide zero new information.
-   **Guessing Threshold:** Chaotic. It waits until certainty is around 50%, then takes massive leaps of faith, often eliminating itself.
