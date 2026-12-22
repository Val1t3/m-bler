# Code rules

Rules the code reviewer checks in **phase 1** (the code as written). Each rule has an id so a finding can cite it (`[C-TS-3]`). Severity: **blocker** (must be fixed before merge), **major** (should be fixed in this PR), **minor** (worth fixing, can wait), **nit** (style or taste; report only when asked).

## TypeScript

- **C-TS-1 (blocker)**: no `any`, explicit or implicit. Use `unknown` at boundaries and narrow it (zod `.parse`, type guards).
- **C-TS-2 (major)**: no non-null assertion (`!`) and no `as` cast to silence the compiler. `as const` and `satisfies` are fine. A cast is acceptable only with a comment explaining why the type system cannot know.
- **C-TS-3 (blocker)**: `erasableSyntaxOnly` is on: no `enum`, no `namespace`, no constructor parameter properties. Use string literal unions or `as const` objects.
- **C-TS-4 (major)**: `verbatimModuleSyntax` is on: type-only imports use `import type` or the inline `type` modifier.
- **C-TS-5 (major)**: domain types come from `z.infer<typeof Schema>`. A hand-written interface that duplicates a schema is a finding.
- **C-TS-6 (minor)**: prefer discriminated unions to optional flags that are only valid together. Switches over a union are exhaustive (a `never` check in `default`).
- **C-TS-7 (minor)**: exported functions have an explicit return type when it is not obvious from a one-line body. Public store actions are typed in the state interface.
- **C-TS-8 (minor)**: `readonly` for arrays and objects that must not be mutated, especially in props and selectors.

## React

- **C-RE-1 (blocker)**: rules of hooks are respected (oxlint enforces part of it; also check conditional hooks hidden behind early returns).
- **C-RE-2 (major)**: components read the stores (`layout-store`, `ui-store`) through narrow selectors, `useLayoutStore((s) => s.x)`. Selecting the whole state, or returning a new object or array from a selector without `useShallow`, is a finding (it re-renders on every change or loops).
- **C-RE-3 (major)**: no `useEffect` to derive state from props or the store: compute it during render, or `useMemo` if it is expensive. Effects are for synchronizing with something outside React.
- **C-RE-4 (major)**: list keys are stable ids, never array indexes for lists that can be reordered, added to or removed from.
- **C-RE-5 (minor)**: no new inline object or function props in hot paths of the Konva or R3F trees when they cause measurable re-renders (for example, inside a `map` over all furniture on every drag frame).
- **C-RE-6 (minor)**: one exported component per file, named like the file. `react/only-export-components` must stay green for fast refresh.
- **C-RE-7 (major)**: no direct DOM manipulation in React components outside refs.

## State (zustand)

- **C-ST-1 (blocker)**: state updates are immutable (`set((s) => ({ ... }))` with new arrays and objects). No `push`, `splice` or in-place assignment on store data.
- **C-ST-2 (major)**: actions that accept external data take `unknown` and validate with the zod schema before writing. Update actions that validate user input return an error message (`string | undefined`) for the inspector instead of throwing.
- **C-ST-3 (minor)**: actions are small and named after the user intent (`moveFurniture`, `rotateFurniture`), not after the mutation (`setFurniture`).
- **C-ST-4 (major)**: history: every discrete action pushes exactly one undo snapshot, and none when it changes nothing. A drag calls `beginGesture()` on its first move, then updates without snapshots, and `endGesture()` when it ends, so one drag is one undo step. A gesture that snapshots on every frame, a gesture that never calls `endGesture()`, an action that forgets its snapshot or one that records an empty step is a finding.
- **C-ST-6 (major)**: form input is validated with its own zod schema in `src/domain/` (`FurnitureDraftSchema`, `RoomDraftSchema`), carrying the messages the user sees, and that schema accepts nothing the stored schema rejects. An action that can write a value the scene schema would refuse is a finding: the saved scene would no longer load.
- **C-ST-5 (major)**: editing a furniture *model* changes all its instances; editing an *instance* (`x`, `y`, `rotation`) never changes the model. Check that an action touches the right one.

## Units and geometry

- **C-UN-1 (blocker)**: values stored are centimeters and degrees. A conversion to meters or radians belongs at the edge of the 3D view, never in the store or the domain.
- **C-UN-2 (major)**: no magic numbers for unit conversions: use the named constants (`CM` in 3D, `CM_PER_INCH` in `lib/units.ts`, a `DEG_TO_RAD` helper or equivalent).
- **C-UN-5 (major)**: a length, area or volume shown to the user goes through `lib/units.ts` with the user's units, and one that is typed through `LengthInput` or `LengthField`. A hard-coded `cm` in the UI is a finding, and so is a user-facing message of the domain or the store that writes a length without a tag of `lib/length-tags.ts` (errors about an imported file excepted) or a view that shows such a message without `formatMessage`.
- **C-UN-3 (major)**: a piece of furniture's `x/y` is its **center** and rotation turns around that center. Code that treats `x/y` as a top-left corner (a Konva `Rect` without `offsetX/offsetY`, a mesh shifted by half its size) is a bug. In 3D, 2D `y` becomes `z` and the rotation around Y is inverted.
- **C-UN-4 (major)**: Konva works in world centimeters; only the 2D viewport converts to screen pixels. Gesture code that mixes screen and world coordinates without going through the viewport transform is a finding.

## Tests

- **C-TE-1 (major)**: new logic in `src/domain/` or `src/store/` comes with unit tests next to it (`*.test.ts`).
- **C-TE-2 (major)**: unit tests never render Konva or WebGL: `Plan2D` and `View3D` are mocked with `vi.mock`. Canvas behavior is covered by Playwright in `e2e/`.
- **C-TE-3 (minor)**: tests reset the stores with `useLayoutStore.setState(initial, true)` (same for `ui-store`).
- **C-TE-6 (major)**: DOM components (shell, catalog, inspector, dialogs) are tested with React Testing Library, querying by role and label rather than by class or test id when possible.
- **C-TE-7 (major)**: e2e tests read state through `e2e/helpers/store.ts` and find Konva nodes through `e2e/helpers/konva.ts`. New Konva nodes that a test must reach get an `id` or `name` (`furniture:<id>`, `handle:rotate`…). Pixel-coordinate clicks without a helper are fragile: flag them. Exception: the 3D view has no test hook, so its tests click at fractions of the view, on a piece placed in the middle of the room (see `e2e/view3d.spec.ts`).
- **C-TE-4 (minor)**: test names describe behavior in English (`it('moves a piece of furniture')`), not implementation.
- **C-TE-5 (major)**: a bug fix comes with a test that fails without the fix.

## General

- **C-GE-1 (blocker)**: everything is in English: comments, UI text, test names, docs.
- **C-GE-2 (major)**: no dead code, commented-out code, leftover `console.log` or `debugger`.
- **C-GE-3 (minor)**: comments explain *why*, not *what*. A comment that repeats the code is a nit.
- **C-GE-4 (major)**: imports from `src/` use the `@/` alias, not long relative paths (`../../`).
- **C-GE-5 (major)**: dependencies are added with bun (`bun.lock` changes, never `package-lock.json`, `yarn.lock` or `pnpm-lock.yaml`). A new dependency must be justified: check whether the existing stack already covers the need.
- **C-GE-6 (minor)**: files under `src/components/ui/` are generated by shadcn: they are not hand-edited without a reason.
- **C-GE-8 (major)**: no hard-coded colors in components: use the theme tokens from `src/index.css` (Tailwind classes, or the hook that reads them with `getComputedStyle` for Konva and three.js).
- **C-GE-7 (blocker)**: no secrets, tokens or personal data committed. Nothing sensitive in `VITE_*` variables: they are shipped to the browser.
