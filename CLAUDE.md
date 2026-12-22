# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

mobler is an interior layout tool inspired by The Sims' build mode, applied to your own home. The user generates their apartment from measurements and photos, then moves their furniture around to visualize and try out new layouts, either on a 2D plan or in a 3D view. The UI follows the conventions of the build mode.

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

Building a room from photos also needs the Claude CLI on the machine, signed in with a subscription (`claude auth login`). No test calls it.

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
- Then run `/review-pr` (see "Code review" below) and fix every blocker before opening the PR.

## Code review

A local review agent checks every branch before it becomes a PR. Run it in Claude Code:

```bash
/review-pr               # current branch against main (committed and uncommitted changes)
/review-pr 12            # an open PR, by number
/review-pr feat/walls    # another branch
/review-pr 12 --comment  # offer to post the report on the PR (asks for confirmation)
/review-pr --nits        # also report nits
```

It reviews in two phases, first the code, then the architecture choices, and cites rule ids in its findings.

To understand a finding, run `/explain` and paste the finding(s) copied from the report: one bullet, a section or the whole report. For each one it shows the files involved, the rule id and its meaning, why the code breaks it, and one or more ways to fix it. It changes no code: it offers to apply the fix you pick.

```bash
/explain <pasted finding(s)>   # explains every pasted finding, read at the review target named in the report
```

- `.claude/agents/code-reviewer.md`: the agent (read-only: it never edits, commits or posts).
- `.claude/hooks/reviewer-readonly-guard.mjs`: a `PreToolUse` hook declared in the agent's frontmatter, so it applies only to that agent. It blocks Bash commands that write files, change git history (`git add`, `commit`, `push`, `reset`, `checkout`…) or act on a PR (`gh pr create`, `comment`, `review`, `merge`…). Project subagent hooks run only once the folder is trusted in Claude Code.
- `.claude/review/code-rules.md`: code and good-practice rules (ids `C-*`).
- `.claude/review/architecture-rules.md`: architecture rules (ids `A-*`).
- `.claude/skills/typescript-vite/`: TypeScript 7 and Vite 8 expertise, preloaded into the agent.
- `.claude/skills/review-pr/`: the `/review-pr` command.
- `.claude/skills/explain/`: the `/explain` command.

The same agent gates every PR in CI: the `review` job of `.github/workflows/ci.yml` runs it through `anthropics/claude-code-action`, posts its report as a PR comment, and fails unless the verdict is "✅ ready to merge". It needs the `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) or `ANTHROPIC_API_KEY` repository secret. On PRs, the action uses `.claude/` and `CLAUDE.md` from the base branch, so changes to the agent or the rules apply only once merged.

When a convention in this file changes, update the matching rule in `.claude/review/` in the same PR.

### Automatic review after every code change

Whenever Claude changes code in this repository, it runs the local `code-reviewer` subagent on its own changes before reporting the work as done, then fixes what is relevant:

1. Once the change is written (and, when it touches source, tests or config, `bun run typecheck && bun run lint && bun run test` pass), call the Agent tool with `subagent_type: "code-reviewer"` on the current branch (committed and uncommitted changes against `main`), asking for the report in the user's language.
2. Weigh each finding instead of applying it blindly. Fix every blocker and major that holds up, and the minors whose fix is small and in scope. When a finding is wrong or out of scope, don't apply it: say why.
3. If the fixes were substantial (more than a few lines, or another file touched), run the reviewer once more on the result, giving it the findings already dismissed and why so it does not raise them again. Apply the relevant fixes from this second pass without running a third one, then list what is left.
4. In the final message, summarize the review: findings fixed, findings dismissed with the reason, and pre-existing issues the reviewer pointed out.

This applies to every code change, not only before a PR: source, tests, config, scripts, hooks, and the agent, skill and review-rule files under `.claude/` (they count as code even though they are Markdown). Changes limited to prose documentation (README, CLAUDE.md, `docs/`) are exempt. When a subagent writes the code, the main session runs the review once the subagent has handed back. Unlike `/review-pr`, whose skill only reports and leaves fixing to the caller, this loop is expected to apply the fixes.

## Stack

Vite 8, React 19, TypeScript 7 (tsgo). TypeScript 7 no longer supports `baseUrl`: the `@/*` → `src/*` alias is set only through `paths`, and must be declared in `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` and `vite.config.ts`. Tailwind v4 through `@tailwindcss/vite` (no `tailwind.config`; the theme lives in `src/index.css`), shadcn (new-york style, Radix), zustand 5, zod 4, Konva through react-konva, three.js through @react-three/fiber and drei.

## Architecture

The app is a port of the "room planner" prototype (a single-file Claude artifact) into this stack. Data flows one way: **zod schema → zustand store → views**. The target layout below is built phase by phase: folders not created yet are marked *(planned)*.

```
src/
  domain/            zod schemas + pure business logic, no React
    scene, room, furniture-model, instance, wall, opening   schemas, types from z.infer
    catalog.ts        categories, furniture templates, createModel, demo scene, empty scene
    photo-room.ts     schemas exchanged with the relay to build a room from photos, measurements to ask for
    generated-scene.ts  the scene of a room generated from photos (pure)
    import.ts         tolerant parsing of imported JSON (English values only), serialization
    geometry/         pure functions: math, furniture outlines (L-shaped corner sofa), SAT collisions
                      and conflicts, snapping, room stats, windows and doors (openings.ts: host wall, placement, resizing, problems, floor swept by a door),
                      interior walls (walls.ts: arc, outline, segments for the collisions, edits)
  store/
    layout-store.ts   the scene (single source of truth) + actions, undo/redo history, persistence
    history.ts        pure undo/redo stacks (50 steps), used by the layout store
    ui-store.ts       selection, active tool, view mode, units, grid size, catalog filters, catalog drag, panels, fit requests,
                      the open dialog, the status bar's flash message
    selectors.ts      derived data: current layout, conflicts, problems and host walls of the windows and doors, furniture in the way of a door, counters (memoized)
    use-units.ts      the units the user picked (hook)
    duplicate-opening.ts  duplicates a window or a door and selects the copy, or flashes that its wall is full (three callers)
  features/
    shell/            AppShell (page grid), AppHeader (room name, New room, units, undo/redo, export), StatusBar (counters,
                      flash message), ViewModeSwitch (2D / both / 3D), ToolBar (select, walls, window, door) and PlanHint, ViewErrorBoundary
    catalog/          CatalogTray (tabs, search, category filter, ×N badges, fold), FurnitureThumbnail,
                      catalog-entries.ts (pure list and filter), useCatalogDrag (drag a thumbnail onto the plan)
    plan2d/           Konva plan: viewport.ts (pure world ↔ screen math, fit, zoom, pan) + useViewport,
                      RoomLayer and GridPattern, FurnitureShape (rotation handle), WallShape and WallOverlay (length, handles), OpeningShape, DoorLeaf and OpeningOverlay (windows and doors),
                      DropGhost, ClearanceLines, usePlanInteractions (select, move, rotate, pan, draw and reshape walls,
                      place, slide and resize windows and doors), MiniToolbar, WallToolbar and OpeningToolbar, GridSizeSelect
    view3d/           R3F scene, lazy-loaded: geometry.ts (pure: plan → 3D coordinates, furniture and wall geometry, window and door holes and panels, cut walls,
                      default camera), CameraRig (orbit, pan, zoom, fit), Room3D (parquet, outer walls), Furniture3D and
                      InteriorWall3D, Window3D and Door3D (on SelectableSolid: edges, tint, click), Lights
    inspector/        InspectorPanel (foldable): RoomInspector, FurnitureInspector, WallInspector, OpeningInspector; Field / LengthField / SelectField commit on the
                      native change event (Enter, blur), one undo step per edit
    dialogs/          AppDialogs renders the dialog requested in ui-store: RoomDialog (RoomStartChoice, then EmptyRoomForm
                      or PhotoRoomSteps, driven by usePhotoRoom), FurnitureDialog (new, from a template, edit, delete),
                      ExportImportDialog, ConfirmDialog; photo-files.ts (reduces the photos), photo-room-api.ts (calls the relay)
    keyboard/         keymap.ts (pure: key press → command) + useKeyboardShortcuts (runs it on the stores)
  lib/                cn, ids, number formatting, units.ts (lengths, areas and volumes shown and read in cm or feet and inches),
                      length-tags.ts (lengths inside messages), relay-path.ts, color validation, useThemeColors (theme tokens for the canvases)
  components/         WithTooltip (themed tooltip around a button, used by every feature), LengthInput (length field of the forms)
  components/ui/      shadcn components (do not edit by hand, not linted)
server/
  claude-room/        the relay to Claude, a Vite plugin for local servers: plugin.ts (mounts it), handler.ts (HTTP, checks),
                      claude-cli.ts (runs `claude -p`), prompts.ts
```

### Data model

A `Scene` holds a `room` (name, rectangular `outline`, ceiling `height`, interior `walls`, `openings`: windows and doors), the furniture catalog `models` (name, category, shape `box | cylinder | angle`, size `[width, depth, height]`, color, link) and `layouts`, each a list of `instances` (`modelId`, `x`, `y`, `rotation`). Several instances can share one model: editing the model changes all of them. Only `currentLayout` is shown in the UI.

### Rules

- `src/domain/`: TS types are derived with `z.infer` and never written by hand. All external data (user input, imports, localStorage) is validated with zod when it enters the store.
- Scene data coming from outside (imported file, localStorage) goes through `parseScene` / `parseSceneJson` in `domain/import.ts`: they repair what they can, then validate with `SceneSchema`.
- **Business logic lives in `domain/geometry` as pure functions** (collisions, snapping, wall, window and door geometry). Konva and R3F components only draw the state and turn gestures into store actions. This is what makes the logic testable, since canvases do not run in jsdom.
- `src/store/`: the layout store is the **single source of truth** for the scene. Views read it through narrow selectors (`useLayoutStore((s) => s.x)`) and change it through its actions. Update actions that validate user input return an error message (`string | undefined`) that the inspector shows.
- Actions that create something return its id (`placeFurniture`, `duplicateInstance`…), so the caller can select it: the layout store never imports `ui-store`. `ui-store` drops a selection whose item no longer exists in the scene.
- Form input has its own zod schemas with user-facing messages (`FurnitureDraftSchema`, `RoomDraftSchema`, `WallDraftSchema`, `OpeningDraftSchema`); the store actions validate with them.
- History: one snapshot per discrete action. A drag calls `beginGesture()` on its first move, then updates without snapshots, and `endGesture()` when it ends, so one drag is one undo step. The history is not persisted.
- Persistence: zustand `persist` saves only the scene (key `mobler-scene-v1`) and, in `ui-store`, the units, the grid size and the collapsed panels (key `mobler-ui-v1`). On load the scene goes through `parseScene`, and the demo scene stays if it cannot be repaired.
- UI state that is not part of the scene (selection, tool, view mode `2d | both | 3d`, units, grid size, catalog filters, collapsed panels) goes into `ui-store`. The 2D viewport (pan/zoom) and the 3D camera are view state and stay local to their feature; "Recenter" reaches them through the `fitRequest` counter of `ui-store`.
- The view mode is not persisted: it starts from `defaultViewMode` (plan and 3D view, or the plan alone between 1000 and 1300 px wide, where two views side by side are too small). At 1000 px and below, the page is one column and the views are stacked.
- Features never import each other: what two features share goes through a store. A drag from the catalog onto the plan is `catalogDrag` in `ui-store` (not persisted): the tray starts it past a 5 px threshold and ends it on release, placing the piece at the drop target; the plan sets that target (snapped, null off the plan) while the pointer is over it and draws the ghost. Escape cancels it through the keymap.
- Dialogs are opened from several features (the furniture form from the catalog, the plan's mini toolbar and the header), so the request is `dialog` in `ui-store` (`openDialog` / `closeDialog`, not persisted) and `features/dialogs/AppDialogs` renders it. Short warnings after an action go through `showFlash`; the status bar shows them for 5 s.
- "New room" replaces the whole scene, catalog included, in one undo step: `createRoom` starts over from `emptyScene`, and a room built from photos goes through `generatedScene` then `importScene`.
- A room from photos takes two calls to Claude: `/analyze` (what is in the room, what to measure), then `/generate` (where everything goes). They keep no session: the second one sends the photos and the first answer again. The steps, the photos and the measurements are a form draft, local to `RoomDialog`; the store changes only at the end. The dimensions of the room and the typed measurements are imposed by `generatedScene`, whatever Claude answers.
- The relay (`server/claude-room`) runs the user's Claude CLI, so it spends their subscription: it answers only the page it serves, from the same computer, one room at a time, and it takes API keys and other providers out of the environment and ignores the settings files, which may hold some. Claude gets no tool, and neither the photos nor the session are written to the disk. A call that is cancelled stops the process. It exists only with `vite` and `vite preview`, never on a deployed site.
- `plugin.ts` loads the rest of the relay on the first request with `runnerImport`, which resolves `@/`. It is loaded with the Vite config, where `@/` does not resolve: its own imports stay relative, with their extension. The relay is not reloaded by HMR: restart the dev server after a change in `server/`.
- Dialogs have no Radix trigger, so their content spreads `useReturnFocus`, which gives the focus back to the control that opened them.
- The inspector shows the store's values and keeps what the user types as a local draft until it is committed; the store action validates it and returns the message shown under the fields. A refused value puts the stored one back.
- The plan's Konva stage carries the viewport transform (scale and offset), so every shape is drawn in world centimeters; only `plan2d/viewport.ts` converts to screen pixels. Gestures go through `usePlanInteractions`, with one undo step per drag (`beginGesture` on the first move). Keyboard shortcuts go through the pure keymap in `features/keyboard/keymap.ts`, never through `keydown` listeners in components.
- Interior walls: `a` and `b` are the ends of the center line; `bulge` is the signed height of the arc of a curved wall, positive on the right going from `a` to `b` on the plan. A full wall takes its height from the room (`wallHeight`), never from its own `height`. `updateWall` serves both the inspector and the handles of the plan. An action that changes a wall keeps its windows and doors valid: they are moved back inside it, only full walls hold them, and deleting the wall deletes them.
- Interior walls never leave the room (`isWallInRoom`, checked by `SceneSchema`): the center line stays on the floor, and the body goes no further than the outer walls, so that a slanted wall can still join one. Drawing and dragging stop at the outer walls, `moveWall`, `updateRoom` and imports bring walls back with `fitWallInRoom`, and `updateWall` refuses typed ends, length or bulge that would take the wall out (a new thickness or type moves it back inside instead).
- A wall being drawn is gesture state local to `usePlanInteractions`; it enters the scene on release (`addWall`), and Escape gives it up. The tool stays active for the next wall. A building tool needs the plan: `setTool` leaves the 3D-only view, and `setViewMode('3d')` goes back to the select tool.
- Windows and doors (`openings`, a union discriminated by `type`: `window | door`): `host` is a side of the room or a full interior wall, `position` the distance from the start of that wall to the center of the opening. It never leaves its wall (`fitOpening`), but it may be too high for the ceiling or overlap another one: `openingProblem` reports it, the plan draws it in red, the inspector explains it, and the 3D view leaves it out (`selectBuildableOpenings`).
- The window and door tools preview the opening in the closest wall (`nearestHost`), a gesture state local to `usePlanInteractions`, and a press places it; a press on an existing one takes it instead. The tool stays active.
- Doors: `sill` is always 0. `hinge` (`start | end`) is the end of the door that holds the hinges, and `swing` the side of the wall it opens to, going from `a` to `b`: `right` is the inside of the room for its sides. The interface names both as they appear on the plan (`planSide`), never "start" or "right". `doorSwing` gives the leaf and the floor it sweeps; furniture on that floor is an issue like the others (`door` in `Issue`), drawn in red but never prevented. A door that opens out of the room blocks nothing (`doorClearance`). Only furniture is checked: a wall or another door in the way is not reported.
- In 3D, windows and doors are holes in an extruded wall, 5 mm smaller than the opening on every side so that the wall stays in one piece; a pane or a closed leaf fills them (`panelGeometry`). Those of a cut outer wall are hidden with it, and let the clicks through (`raycastIfShown`).
- `src/features/view3d/` is loaded with `React.lazy` in `App.tsx` to keep three.js out of the initial bundle. Keep this split.
- The 3D view draws on demand (`frameloop="demand"`): a frame is rendered when the scene, the camera or a prop changes, so anything that changes three.js objects outside React props must call `invalidate()`. An outer wall that stands between the camera and the room is cut down to a low wall (`hidesRoom`), as in build mode. Geometries and textures built with `useMemo` are freed with `useDisposable`.
- Accessibility: a button is explained with `WithTooltip`, not with `title`, so that keyboard users see it too; its name stays its text or `aria-label`. Escape closes an open tooltip first, before it reaches the keymap. The focus outline is one global rule in `src/index.css`, outside the layers so that it wins over the shadcn utilities; a scrolling container that would clip it sets `--focus-offset`. Text colors keep a contrast of 4.5:1 (WCAG AA) in both schemes: `--destructive` is a fill, red text uses `--danger`. `prefers-reduced-motion` turns every transition and animation off.
- Theme: the peach / cream / teal palette is defined once in `src/index.css` as `light-dark()` tokens, mapped onto the shadcn variables plus app tokens (`--warm`, `--warn`, `--danger`, `--wall`, `--floor`, `--plan`, `--grid`, `--window`, `--door`; `--furniture-*` and `--conflict-outline` stay the same in both schemes, since they sit over the color the user picked). Konva and three.js cannot read CSS variables: read them with `useThemeColors` (`lib/theme-colors.ts`), through `usePlanColors` in 2D and `useSceneColors` in 3D. The materials and lights of the 3D view (`--view3d-*`, `--parquet-*`, `--light-*`) are the same in both schemes, except its backdrop. Fonts: Nunito (text) and Fredoka (headings, `font-display`), from `@fontsource`. A canvas does not redraw when a font arrives: `CenteredText` starts its text over with `useFontLoaded`.

### Units and coordinate systems

- The store uses **centimeters**, with rotation in **degrees**.
- The units of `ui-store` (`metric` by default, or `imperial`) only change what is shown and typed: the scene, the exported JSON and the calculations stay in centimeters, and switching makes no undo step. Every length on screen goes through `lib/units.ts` (`formatLength`, `formatArea`…), and every length typed through `LengthInput` (dialogs) or `LengthField` (inspector), which hand over centimeters. Feet and inches are rounded to a quarter inch on screen, so a field left as it was shown is never saved again.
- The domain and the store ignore the units: they write the lengths of their messages as tags in cm (`lib/length-tags.ts`), and the view shows the message with `formatMessage`. A limit is rounded to the inside of the allowed range. Errors about an imported file stay in cm, like the file.
- The grid sizes depend on the units (`GRID_SIZES`), and switching takes the closest one. The arrow keys move by 1 cm or 1/2 inch, from the quarter inch shown (`nudgeLength`), since the scene is rounded to the millimeter.
- The store's `x/y` for a piece of furniture is its **center**; rotation turns around that center.
- In 2D, Konva uses world coordinates in centimeters with the y axis pointing down; the viewport converts them to screen pixels.
- In 3D, **1 three.js unit = 1 m** (constant `CM = 0.01`). The 2D plan's `y` becomes the 3D `z`, the 3D `y` is height, and rotation is inverted around the Y axis.

## Tests

- Vitest runs in jsdom, with globals enabled (`describe`, `it`, `vi` without imports) and jest-dom loaded by `src/test/setup.ts`. Tests sit next to the code (`*.test.ts(x)` in `src/`, `*.test.ts` in `server/`, which run in the node environment).
- Domain and store: Vitest, aiming for near-full coverage. DOM components (shell, catalog, inspector, dialogs): React Testing Library.
- **Konva and WebGL do not work in jsdom**: in unit tests, mock `Plan2D` and `View3D` with `vi.mock` (see `src/App.test.tsx`). Canvas rendering and gestures are verified only with Playwright (`e2e/`).
- In development, `src/main.tsx` exposes the stores on `window.__MBLER__` (`src/test-hooks.ts`). E2E tests read the state with `e2e/helpers/store.ts` and locate Konva nodes with `e2e/helpers/konva.ts` (through `window.Konva.stages`). Give Konva nodes an `id` or `name` (`furniture:<id>`, `handle:rotate`…) so tests can find them.
- Tests never call Claude: the relay is tested with a fake process, the dialogs with a fake `fetch`, and e2e tests answer `/api/room-from-photos/*` with `page.route`, except the one that checks how the relay is mounted, which sends only requests refused before Claude.
- The 3D view has no test hook: an e2e test puts a piece in the middle of the room, which the default camera shows at the center of the view, then clicks there (see `e2e/view3d.spec.ts`).
- To reset the store between tests: `useLayoutStore.setState(initial, true)`, with `initial` captured before the tests.
- Keep this Architecture section up to date when a phase adds a folder or a rule.
