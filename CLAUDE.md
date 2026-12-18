# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

m-bler is an interior layout tool inspired by The Sims' build mode, applied to your own home. The user generates their apartment from measurements and photos, then moves their furniture around to visualize and try out new layouts, either on a 2D plan or in a 3D view. The UI follows the conventions of the build mode.

## Language

Everything in the repository is written in **English**: documentation (README, CLAUDE.md, docs), code comments, test names and user-facing UI text.

## Commands

The package manager is **bun**: do not use npm, yarn or pnpm.

```bash
bun install              # dependencies
bun run dev              # Vite dev server on http://localhost:5173
bun run build            # tsc -b, then vite build
bun run typecheck        # tsc -b only
bun run lint             # oxlint (not ESLint)
bun run test             # Vitest, single run
bun run test:watch
bun run test:coverage
bun run test:e2e         # Playwright (Chromium), starts the dev server itself

# A single test
bun run test src/store/layout-store.test.ts
bun run test -t "moves a piece of furniture"
bun run test:e2e e2e/smoke.spec.ts
```

First Playwright run on a machine: `bunx playwright install chromium`.

## Git workflow

- When starting work on a new feature, always ask the user first whether they want to work in a git worktree, then create the branch accordingly (in the worktree or in the current checkout).
- Never work directly on `main`. Every piece of work starts on a new branch created from `main`:
  - `feat/<short-name>` for a new feature;
  - `modif/<short-name>` for a change to something that already exists.
- Before opening a pull request, every check must be green:

  ```bash
  bun run typecheck && bun run lint && bun run test && bun run test:e2e
  ```

  If any of them fails, fix it before opening the PR. Do not open it with failing checks.

## Stack

Vite 8, React 19, TypeScript 7 (tsgo). TypeScript 7 no longer supports `baseUrl`: the `@/*` → `src/*` alias is set only through `paths`, and must be declared in `tsconfig.json`, `tsconfig.app.json` and `vite.config.ts`. Tailwind v4 through `@tailwindcss/vite` (no `tailwind.config`; the theme lives in `src/index.css`), shadcn (new-york style, Radix), zustand 5, zod 4, Konva through react-konva, three.js through @react-three/fiber and drei.

## Architecture

Data flows one way: **zod schema → zustand store → views**.

- `src/domain/`: business models as zod schemas. TS types are derived with `z.infer` and never written by hand. All external data (user input, imports, measurements) is validated with `.parse` when it enters the store.
- `src/store/`: the zustand store is the **single source of truth** for the layout. The 2D and 3D views keep no local business state: they read the store through narrow selectors (`useLayoutStore((s) => s.x)`) and change it through its actions (for example Konva `onDragEnd` → `moveFurniture`).
- `src/features/plan2d/`: top-down plan with Konva.
- `src/features/view3d/`: R3F scene. It is loaded with `React.lazy` in `App.tsx` to keep three.js out of the initial bundle. Keep this split.

### Units and coordinate systems

- The store uses **centimeters**, with rotation in **degrees**.
- In 2D, Konva uses store values as-is: 1 px = 1 cm for now, with the y axis pointing down.
- In 3D, **1 three.js unit = 1 m** (constant `CM = 0.01` in `View3D.tsx`). The 2D plan's `y` becomes the 3D `z`, the 3D `y` is height, and rotation is inverted around the Y axis. The store's `x/y` is the furniture's top-left corner in 2D, whereas 3D meshes are positioned by their center.

## Tests

- Vitest runs in jsdom, with globals enabled (`describe`, `it`, `vi` without imports) and jest-dom loaded by `src/test/setup.ts`. Tests sit next to the code (`*.test.ts(x)` in `src/`).
- **Konva and WebGL do not work in jsdom**: in unit tests, mock `Plan2D` and `View3D` with `vi.mock` (see `src/App.test.tsx`), and test the logic in the domain and the store. Canvas rendering is verified only with Playwright (`e2e/`).
- To reset the store between tests: `useLayoutStore.setState(initial, true)`, with `initial` captured before the tests.
