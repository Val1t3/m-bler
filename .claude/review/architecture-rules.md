# Architecture rules

Rules the code reviewer checks in **phase 2** (the design choices behind the change). Ids are cited in findings (`[A-DF-2]`). Same severities as `code-rules.md`.

Phase 2 looks at the change as a whole: where the code lives, which way data flows, what it couples together, and what it will cost to change later. A finding here is about a *decision*, so it must say what the alternative is and what it buys.

## Data flow: zod schema → zustand store → views

- **A-DF-1 (blocker)**: data flows one way. Views never hold scene state: no `useState` copy of the room, walls, openings, models or instances in `Plan2D`, `View3D` or their children.
- **A-DF-2 (blocker)**: `layout-store` is the single source of truth for the **scene** (room, models, layouts and their instances). Another store, a React context or a module-level variable holding scene data is a finding.
- **A-DF-5 (major)**: state is put in the right place. UI state that is not part of the scene (selection, active tool, view mode `2d | both | 3d`, units, grid size, catalog filters, collapsed panels) goes in `ui-store`, not in `layout-store` (it would pollute undo history and persistence). View state (2D viewport pan/zoom, 3D camera, hover, a gesture in progress) stays local to its feature; state that crosses two features (the catalog drag onto the plan, `catalogDrag`; the open dialog, `dialog`; the status bar's `flash`) is the exception and goes in `ui-store`, since features never import each other. A form's typed draft (inspector field, dialog form) may stay local until it is committed through a store action.
- **A-DF-6 (major)**: derived data (current layout, conflicts, counters) is computed by selectors in `store/selectors.ts` or by pure domain functions, never stored alongside the data it derives from.
- **A-DF-3 (major)**: views change the layout only through store actions. A view that computes a new layout and calls `setState` directly bypasses validation and is a finding.
- **A-DF-4 (blocker)**: all external data (user input, imports, measurements, files, URL params, localStorage) is validated with zod when it enters the store. Imported JSON goes through the tolerant parser in `domain/import.ts`, not ad-hoc checks.

## Layers and dependencies

- **A-LY-1 (blocker)**: dependency direction is `features → store → domain`. `src/domain/` imports nothing from React, the store, Konva or three.js. `src/store/` imports nothing from `src/features/`.
- **A-LY-6 (major)**: `layout-store` never imports `ui-store`. An action that creates something returns its id, and the caller selects it; `ui-store` follows the scene (it drops a selection whose item is gone), never the reverse.
- **A-LY-2 (blocker)**: business rules (furniture outlines, SAT collisions, snapping, wall outlines straight and curved, window and door placement, door swing, room stats) are pure functions in `src/domain/geometry/`, tested there, and used by the store or the views. Konva and R3F components only draw the state and turn gestures into store actions. Business logic written inside a canvas component is a finding: it cannot be unit-tested, since canvases don't run in jsdom.
- **A-LY-3 (major)**: features do not import from each other. `plan2d` and `view3d` share code only through `src/domain/`, `src/store/` or `src/lib/`.
- **A-LY-4 (minor)**: code goes where the target layout in CLAUDE.md puts it (`features/shell`, `catalog`, `plan2d`, `view3d`, `inspector`, `dialogs`, `keyboard`; `lib/` for generic helpers with no business meaning). A folder outside that layout needs a reason.
- **A-LY-7 (blocker)**: `server/` holds only what runs in Node next to the Vite dev and preview servers. `src/` never imports from `server/`; `server/` takes from `src/` only the domain and `lib/`. What both sides exchange is a zod schema in `src/domain/`, validated on each side.
- **A-LY-8 (blocker)**: the relay to Claude (`server/claude-room`) keeps its safeguards: loopback callers and same origin only, JSON of a limited size, one call at a time, no shell, no tool for Claude, no API key or other provider from its environment or the settings files, no photo written to the disk or logged, and a process stopped with its request.
- **A-LY-5 (major)**: a PR that creates a *(planned)* folder or adds a rule updates the Architecture section of CLAUDE.md in the same PR.

## Domain model

- **A-DM-1 (major)**: the data model follows CLAUDE.md: a `Scene` holds a `room` (outline, height, walls, openings), the catalog `models` and `layouts` of `instances` (`modelId`, `x`, `y`, `rotation`). A new business concept gets its own zod schema in `src/domain/`, with units documented in a comment, before it is used anywhere.
- **A-DM-5 (major)**: model and instance stay separate: per-piece data (position, rotation) lives on the instance, shared data (name, shape, size, color) on the model. Duplicating model fields onto instances is a finding.
- **A-DM-2 (major)**: schemas stay serializable (plain data, no class instances, no functions, no three.js or Konva objects) so the layout can be saved, imported and exported.
- **A-DM-3 (major)**: identifiers are stable strings, never array indexes.
- **A-DM-4 (minor)**: schema changes that affect saved data think about migration: a new required field without a `.default()` breaks existing layouts.

## Rendering: 2D and 3D

- **A-RD-1 (blocker)**: `View3D` stays loaded with `React.lazy` from `App.tsx`. No static import of `three`, `@react-three/*` or of a module that imports them may reach the initial bundle (check `App.tsx`, `main.tsx`, the store, the domain and anything shared).
- **A-RD-2 (major)**: 2D and 3D render the same store data: a feature added to one view either appears in the other or the PR says why not.
- **A-RD-3 (major)**: coordinate conversions (y ↔ z, rotation sign, cm ↔ m, world ↔ screen) live in one place per view, not repeated inline in every shape. three.js geometry builders are pure functions in `features/view3d/geometry.ts`; geometry shared by both views lives in `domain/geometry/`.
- **A-RD-4 (minor)**: heavy work per frame (`useFrame`, Konva `onDragMove`) does not write to the store on every frame unless it is needed; prefer committing on drag end.

## UI conventions

- **A-UI-1 (major)**: the UI follows the conventions of The Sims' build mode (tool palette, catalog, direct manipulation on the plan). A new interaction that goes against them must be justified in the PR.
- **A-UI-2 (major)**: UI primitives come from shadcn (`src/components/ui/`) and styling from Tailwind classes and the theme in `src/index.css` (`light-dark()` tokens mapped onto shadcn variables and app tokens like `--wall`, `--floor`, `--plan`). No new CSS framework, no `tailwind.config`, no second palette.
- **A-UI-3 (minor)**: keyboard shortcuts go through the pure keymap in `features/keyboard/`, not through `keydown` listeners scattered in components.

- **A-UI-4 (major)**: controls stay usable with the keyboard and readable: a button is explained with `WithTooltip` rather than `title`, a toggle carries `aria-pressed` or `aria-expanded`, no component hides the global focus outline, text keeps a contrast of 4.5:1 in both color schemes (red text uses `--danger`, not `--destructive`), and a dialog gives the focus back (`useReturnFocus`).

## Testability

- **A-TE-1 (major)**: the dev-only test hooks (`window.__MBLER__`, `src/test-hooks.ts`) stay out of production builds and expose stores, never internals of a component. A new store is registered there so e2e tests can reach it.

## Tooling and build

- **A-TB-1 (blocker)**: the toolchain is bun, Vite 8, TypeScript 7 (tsgo), oxlint, Vitest and Playwright. Introducing npm/yarn/pnpm, ESLint, Jest, Webpack or another tool that duplicates one of these is a finding.
- **A-TB-2 (major)**: the `@/*` alias stays declared in `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` and `vite.config.ts`, through `paths` only (no `baseUrl`).
- **A-TB-3 (major)**: a new dependency is weighed against bundle size and the existing stack. Anything heavy that is used by only one view is lazy-loaded with it.

## Scope and evolvability

- **A-SC-1 (major)**: the PR does one thing. Unrelated refactors or features mixed in are a finding (suggest splitting).
- **A-SC-2 (minor)**: no speculative abstraction: no generic system, plugin layer or config option without a second real use case. Duplication twice is fine; three times is a signal.
- **A-SC-3 (minor)**: a decision that will be hard to reverse (save format, coordinate system, store shape) is called out in the PR description or a doc comment.
