# mobler

Lay out your apartment the way you would in The Sims' build mode.

mobler rebuilds your home from your measurements and photos. You then move your furniture around to try out new layouts, on a top-down 2D plan or in a 3D view.

> **Project status:** one rectangular room at a time. Create it from its measurements, draw interior walls, place windows and doors, drag furniture from the catalog, and see the result on the plan and in 3D. Lengths are shown in centimeters or in feet and inches. The scene is saved in the browser, and can be exported and imported as JSON. Generating a room from photos is not there yet.

## Requirements

- [bun](https://bun.sh) ≥ 1.4. It is the project's only package manager: do not use npm, yarn or pnpm.

## Getting started

```bash
bun install
bun run dev          # http://localhost:5173
```

## Scripts

| Command | Purpose |
|---|---|
| `bun run dev` | Vite dev server |
| `bun run build` | Type check, then production build into `dist/` |
| `bun run preview` | Serve the production build |
| `bun run typecheck` | TypeScript type check |
| `bun run lint` | Lint with oxlint |
| `bun run test` | Unit tests (Vitest) |
| `bun run test:watch` | Unit tests in watch mode |
| `bun run test:coverage` | Unit tests with a coverage report |
| `bun run test:e2e` | End-to-end tests (Playwright, Chromium) |

Before running the e2e tests for the first time, install the browser:

```bash
bunx playwright install chromium
```

## Stack

| Role | Tool |
|---|---|
| Language | TypeScript |
| Framework | React + Vite |
| 2D plan | Konva (react-konva) |
| 3D view | three.js (React Three Fiber + drei) |
| State management | zustand |
| Data validation and typing | zod |
| UI | shadcn/ui + Tailwind CSS v4 |
| Tests | Vitest + Testing Library, Playwright |

## Structure

```
src/
├── domain/        # Business models (zod schemas, derived types)
├── store/         # zustand stores: the scene (source of truth) and the interface state
├── features/
│   ├── shell/     # Page layout, header, tools, status bar
│   ├── catalog/   # Furniture tray, dragged onto the plan
│   ├── plan2d/    # Top-down plan (Konva)
│   ├── view3d/    # 3D scene (React Three Fiber), loaded on demand
│   ├── inspector/ # Properties of the room or of the selection
│   ├── dialogs/   # Room, furniture, export / import
│   └── keyboard/  # Shortcuts
├── components/ui/ # Generated shadcn components
└── lib/           # Utilities
e2e/               # Playwright tests
```

Data flows one way: zod schemas validate what enters the zustand store, and the 2D and 3D views read from that store. Dimensions are stored in centimeters, whatever the units shown; the 3D view converts them to meters.

To add a shadcn component:

```bash
bunx --bun shadcn@latest add <component>
```
