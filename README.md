# Replayground

Solo remakes of tabletop and arcade games, rebuilt with Copilot just for fun. A hub page lists every game; each game is
its own page in a single Vite multi-page app.

| Game            | Folder                  | Inspired by     |
| --------------- | ----------------------- | --------------- |
| Cast Toons      | `games/cast-toons`      | Flip Toons      |
| Agent Boulevard | `games/agent-boulevard` | Agent Avenue    |
| Got Five!       | `games/got-five`        | Got Five        |
| Crazy Race      | `games/race`            | Magical Athlete |
| Logic Vault     | `games/logic-vault`     | Turing Machine  |
| Pop Rush        | `games/pop-rush`        | Super Pang      |
| Hotline Pizza   | `games/hotline-pizza`   | Pizza Frenzy    |

## Stack

React 19 · TypeScript 6 (strict) · Vite 8 · Tailwind CSS 4 (plus plain CSS) · zustand · motion · lucide-react ·
Biome · Vitest · Yarn 4.

## Scripts

```sh
yarn dev            # hub at http://localhost:5173/, games at /games/<id>/
yarn build          # typecheck + build every page into dist/
yarn test           # all vitest projects (one per game + hub)
yarn check          # Biome lint + format check
yarn deploy         # build with the /replayground/ base and publish to GitHub Pages
```

Game-specific: `yarn benchmark:cast-toons`, `yarn test:ui:cast-toons` (Playwright smoke test).

## Layout

```
index.html, src/      hub page and game registry (src/games.ts)
shared/               code shared by games (e.g. the back-to-hub link)
games/<id>/           one folder per game: index.html, src/, docs
public/<id>/          static assets for a game (served at <base><id>/...)
```

## Adding a game

1. Create `games/<id>/index.html` loading `./src/main.tsx`, and render `<HubLink />` from `shared/HubLink`.
2. Start the game's CSS with `@import "tailwindcss" source("./");`.
3. Add an entry to `src/games.ts` (the hub test fails if a folder is missing from the registry).
4. If it has tests, add a project for it in `vite.config.ts`.
5. Use a unique localStorage key, since all games share one origin.

Pages are discovered automatically from `games/*/index.html` at build time.

The shared `shared/tdImages.ts` module builds td-images URLs and provides `useTdImage` for load/error
handling. Cast Toons and Agent Boulevard both use it. Set `VITE__TD_BASE_URL` and `VITE__TD_IMAGES` in a root
`.env` file (see `.env.example`) to configure the public artwork service.
