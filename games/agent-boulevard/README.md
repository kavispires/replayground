# Agent Boulevard

A browser-only remake of Agent Avenue and seeded bot laboratory built with Vite,
React, TypeScript, Tailwind CSS, zustand, Motion, and lucide-react. Rules follow
`agent_boulevard_simulation_bot_design_guide.md` with the resolution choices below.

## Setup

From the Replayground root, use Node 22.12+ and Yarn 4.

```sh
yarn install
yarn dev
```

Open `/games/agent-boulevard/` on the dev server.

The app starts in **configuration-required mode** when card definitions are blank
or invalid. Edit the nine entries in `src/data/cards.json`:

```json
{
  "id": "card-01",
  "name": "Your card name",
  "values": [2, -1, "WIN"],
  "quantity": 6,
  "imageId": "your-image-id",
  "color": "#60A5FA"
}
```

This is a schema example, **not official card data**. Keep unique stable IDs and
unique nonempty names. `values` contains integer movement values or `"WIN"`/`"LOSE"`,
for the first, second, and third-or-later recruitment. Include every reachable tier
(up to three): a one-copy card may have one value, and a two-copy card may have two.
Missing unreachable tiers are normalized by repeating the final supplied value.
`quantity` is a nonnegative integer (zero disables that card type). The catalog
must contain nine definitions, at least eight physical cards, and at least two
differently named types with positive quantities. Empty `imageId` is allowed.
`color` is a six-digit hex color (`#RRGGBB`) used for face-up card borders and artwork
frames. It does not change gameplay or invalidate saves when edited. Face-down
cards never expose these colors.
The original scaffold has blank/neutral entries; user-supplied definitions are preserved.

## Illustrative artwork

Copy `.env.example` to `.env.local`, replace the public placeholders, and restart Vite:

```dotenv
VITE__TD_BASE_URL=https://your-public-image-host.example
VITE__TD_IMAGES=your-image-folder
```

The URL convention matches td-admin: every hyphen in `imageId` becomes `/`,
then `.jpg` is appended. For example, `td-d-004` becomes
`BASE_URL/IMAGES_FOLDER/td/d/004.jpg`. Failed artwork uses the remote
`back/default.jpg`; if that also fails, a visible placeholder remains.
These variables are public browser settings, not credentials.

**Images are artwork only.** Each face-up card has its name and reachable labeled
values rendered as HTML overlays over the image: one slot for a one-copy card,
two for a two-copy card, and three otherwise. Text remains readable with missing
artwork; contextual highlighting identifies the applicable tier. Face-down cards
have no identifying overlays, card-specific image, tooltip, or accessible name.

## Play and local saves

Start on the setup screen by choosing a bot and a seed mode. **Random seed** is
the default and generates a fresh seed for every mission. Choose **Custom seed**
for a reproducible game. The active seed is available under Mission details.
New mission returns to setup; the previous mission remains resumable until replaced.

After each draft, a five-second recap shows both revealed cards, the chosen card,
and each recruitment effect. Continue or close dismisses it early; the bot waits
while it is open. Opponent information and the concealed bot hand are under Mission
details, leaving the sidebar focused on recruits. The latest reveal is inside Mission
log, the first collapsible below the table.

On mobile, the four-card hand occupies a single row and the compact pursuit track
stays pinned while scrolling the game. Use each card's Details button for a larger
view of its artwork and values.

The human offers first. Select two differently named cards: first face-up,
second face-down. Swap visibility if desired, then confirm. Your opponent recruits
one and you recruit the other. Four identical cards trigger discard/redraw.

- Both cards are recruited together. Apply both movements before checking for
  a catch; an intermediate position never ends the turn. WIN/LOSE effects take
  priority over catches. Conflicting special effects retain offerer priority.
- Positions are unwrapped for catch calculations and wrapped only for the
  14-space display. Moving backward can let the opponent catch you.
- After a nonterminal turn, refill to four. Only discarded cards are reshuffled.
  An incomplete refill is a draw; recruited cards are never recycled.
- An identical-hand redraw with no possible different-name card is a draw.
  After 64 unlucky redraws with alternatives still available, a conditioned shuffle
  guarantees a differently named hand rather than hanging the browser.

Games auto-save in versioned localStorage after state transitions. Resume or
discard a saved mission when returning. Catalog changes invalidate old saves;
corruption and blocked/quota-failed storage are reported visibly. No account or
network game service is used. Developer tools and local storage are not security
boundaries in this local single-player application.
Saves from the previous sequential-recruitment rules are incompatible; start a
new mission when the app reports that warning.

## Bot laboratory

Every bot samples up to five distinct legal offers, evaluates both possible
drafting outcomes with the real engine, and ranks the offers from worst (1) to
best (5). Difficulty controls the chance of selecting each rank:

| Difficulty | 1 (worst) | 2   | 3   | 4   | 5 (best) |
| ---------- | --------- | --- | --- | --- | -------- |
| Easy       | 35%       | 30% | 20% | 10% | 5%       |
| Medium     | 5%        | 25% | 35% | 25% | 10%      |
| Hard       | 2%        | 8%  | 20% | 30% | 40%      |

Duplicate copies do not count as distinct offers. If fewer than five offers are
possible, weights are taken from evenly spaced ranks and normalized.
When drafting, there are only two actions. All bots evaluate both actions across
five sampled hidden-card possibilities. They choose the better estimated action
with a probability of 30% (Easy), 65% (Medium), or 85% (Hard); ties are 50/50.
Bots can deliberately miss a winning move or choose a losing one.

Bots receive explicit public-information observations and their own hands.
They cannot read the opponent's actual hand, hidden offer, or deck order.
Only **Hard** counts remaining unseen copies using known cards. Easy and Medium
treat enabled card types as equally likely, without subtracting known cards or
weighting by quantity. All levels use visible recruited counts to determine effect
tiers. Scenario scoring uses simultaneous movement and values wins
above movement, but the weighted selection intentionally permits mistakes.
This is bounded scenario evaluation, not an optimal solver or a win-rate guarantee.

Choose both bot seats, a seed, and a batch size (default 100; maximum 10,000).
Starting seats alternate. Games run in a Web Worker with a maximum of 1,000 turns.
Turn-capped games are **inconclusive**, separate from rules-based draws.
Cancel between games to retain labeled partial results; navigating away terminates
the worker. Results include seat wins, draws by reason, caps, and average turns.
Identical catalog/settings/seed produce identical completed results.

## Validation

```sh
yarn typecheck
yarn lint
yarn test --project agent-boulevard
yarn build
yarn preview
```

`yarn format` applies Biome formatting and safe fixes. Tests use synthetic cards,
not production data, and cover the game engine, bot information boundaries,
card overlays/masking, save/resume, restart safety, and simulation lifecycle.

## GitHub Pages

Agent Boulevard is deployed with [Replayground](../../README.md#scripts) and is
served at `/replayground/games/agent-boulevard/` on GitHub Pages.

The app does not include expansions, an in-app card editor, online multiplayer,
authentication, or a backend.
