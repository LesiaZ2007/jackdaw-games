# Jackdaw Games

One lobby, many games, everyone on their phones.

A multiplayer party and tabletop game platform where players join a shared room from their phones (or a TV/host screen) via room code or QR code.

## Games

`packages/games/` includes 23 game modules:

- **Social Deduction & Party:** Avalon, Codenames, Fandango, Fictionary, Mafia, Secret Hitler, Wavelength
- **Card & Dice:** Cambio, Kings, Poker, Solitaire, Uno, Zap
- **Board & Strategy:** Backgammon, Battleship, Catan, Maze, Monopoly, Risk, Rock Paper Scissors
- **Word & Puzzle:** Crossword, Wordhoard

## Architecture

This is a `pnpm` workspace monorepo (`Node >= 22`, `pnpm@10.18.0`):

- `apps/web` — Next.js (App Router) + React 19 + Tailwind CSS web app, deployable to Cloudflare Workers via `@opennextjs/cloudflare`
- `packages/engine` — Shared game engine primitives
- `packages/server` — Room, lobby, and multiplayer session server logic
- `packages/ui` — Shared UI components and design tokens
- `packages/games/*` — Individual game rules, bots, tests, and UIs
- `docs/` — Per-game design and rules notes

## Getting Started

```bash
pnpm install
pnpm dev
```

## Scripts

```bash
pnpm dev           # Run @jackdaw/web dev server
pnpm build         # Build @jackdaw/web
pnpm test          # Run Vitest unit tests
pnpm test:e2e      # Run Playwright end-to-end tests
pnpm lint          # Run ESLint (--max-warnings 0)
pnpm typecheck     # Typecheck all workspace packages
pnpm format:check  # Check Prettier formatting
```
