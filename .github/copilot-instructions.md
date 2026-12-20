# Replayground Copilot instructions

## App boundaries

- Keep Replayground a single Vite multi-page app. Each game owns its HTML entry, UI, rules, and state under `games/<id>/`; the hub lives in `src/`. Games never import from each other.
- **Shared code:** When a second page needs the same behavior, move the reusable part into `shared/` and import it via `@shared/`. Shared modules stay independent of the hub and games.
- **Game entry changes:** Follow [Adding a game](../README.md#adding-a-game) when adding or renaming a game. Keep its folder, hub entry, and Vitest project in sync. Distinguish the remake's title from its source game's attribution in `src/games.ts`.
- **Links and assets:** Use `import.meta.env.BASE_URL` for runtime links and public asset URLs so they work on GitHub Pages under `/replayground/`. Use `gameUrl` from `src/games.ts` for hub links to games.

## Gameplay and UI

- Keep rules in the game's existing engine or reducer. Use Zustand for game session state and React state for transient UI. Preserve existing save keys on branding changes and give new games unique keys; all pages share one browser origin.
- **Bots and simulations:** Preserve seeded reproducibility where supported, and base bot decisions only on information visible to that player. For Cast Toons card changes, check `games/cast-toons/CARD_COMPENDIUM.md`; for Agent Boulevard simulation changes, check `games/agent-boulevard/agent_boulevard_simulation_bot_design_guide.md`.
- Use Tailwind and plain CSS. Keep Tailwind scanning scoped to each page; add an explicit `@source` for `shared/` if the page renders shared components with utility classes.
- **td-images:** Use `@shared/tdImages` for artwork URLs and image fallbacks. Read the host settings from the root environment as documented in [`.env.example`](../.env.example). Keep card text and gameplay usable when artwork is unavailable.

## Verification

- Use the root Yarn scripts and strict TypeScript configuration. For code changes, run `yarn check`, `yarn typecheck`, and `yarn test --project <name>` for each affected Vitest project listed in `vite.config.ts`. For shared changes, include the consuming pages' tests.
- For entry-point, navigation, or public asset changes, run `GITHUB_PAGES=true yarn build` and verify affected pages and links under the production base.
- Leave changes uncommitted unless the user explicitly requests a commit. Push or deploy only when explicitly requested.
