# Got Five!

A browser-based digital adaptation of the deduction strategy game Got Five, built with React, TypeScript, Vite, Zustand, and Ant Design.

This project lets a human player face three AI opponents while tracking deduction information, managing center-pool reveals, and trying to correctly guess the hidden rack before the others do.

## Overview

Got Five is a deduction game where players try to determine the exact arrangement of their hidden 5-tile rack by asking questions about face-up tiles in the center pool.

In this implementation, the player plays against three bot personalities:

- Logician: methodical and strict
- Gambler: aggressive and risk-prone
- Wildcard: chaotic and unpredictable

The game includes a deduction matrix, turn sequencing, persistent local state, and a round history panel.

## Features

- Human-vs-bot gameplay with three AI personalities
- Reval-before-action turn flow
- Center pool with tile reveal and reuse rules
- SORT and COMPARE deduction questions
- Color-aware deduction filtering
- Final guess flow with win/loss resolution
- Persistent local game state using browser storage
- Turn-by-turn action log and completed round history
- Responsive game board and side-panel UI

## How to play

1. Start a new game and enter your name.
2. A new round deals each player a hidden 5-tile rack.
3. On your turn, reveal a tile from the deck into the center pool.
4. Ask a question about one of the center-pool tiles:
   - SORT: determine where it fits in a rack
   - COMPARE: check whether a slot matches the tile’s dot count
5. Use the answers to narrow down the possibilities in your deduction sheet.
6. When you are confident enough, submit a final guess.
7. If your guess is correct, you win the round. If it is wrong, you are eliminated.

## Tech stack

- React 19
- TypeScript
- Vite
- Zustand
- Ant Design

## Project structure

```text
src/
  App.tsx
  App.css
  index.css
  main.tsx
  components/
    board/
    ui/
  engine/
    bots/
    core/
    store.ts
    types.ts
```

## Scripts

```bash
npm install
npm run dev
npm run build
npm run preview
npm run lint
```

## Running locally

```bash
cd got-five
npm install
npm run dev
```

Then open the local Vite URL shown in the terminal.

## Notes

- Game progress is saved in browser localStorage so a session can survive a refresh.
- The AI logic lives under `src/engine/bots` and uses deduction confidence thresholds for guessing behavior.
- The right-side panel contains the deduction sheet and historical activity log.

## License

This project is for local development and educational/game prototyping use.
