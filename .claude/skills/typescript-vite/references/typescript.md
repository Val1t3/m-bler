# TypeScript reference for m-bler

## Compiler options in force (`tsconfig.app.json`) and what they imply

| Option | Effect | What to catch in review |
| --- | --- | --- |
| `verbatimModuleSyntax` | Imports are emitted exactly as written. An import used only as a type must be marked. | `import { Furniture } from ...` when `Furniture` is a type → `import type { Furniture }` or `import { FurnitureSchema, type Furniture }`. |
| `erasableSyntaxOnly` | Only syntax that can be erased without type information is allowed. | `enum`, `const enum`, `namespace` with values, constructor parameter properties (`constructor(private x: number)`), `import x = require()`. |
| `moduleResolution: "bundler"` + `allowImportingTsExtensions` | Resolution follows the bundler; `.ts` extensions in imports are allowed. | Mixing styles in one file. Prefer extensionless imports through `@/`. |
| `noUnusedLocals`, `noUnusedParameters` | Unused code fails the type-check. | Prefixing with `_` to silence an unused parameter is fine only for required callback signatures. |
| `noFallthroughCasesInSwitch` | Every non-empty `case` must end. | |
| `moduleDetection: "force"` | Every file is a module. | |
| `target`/`lib`: ES2023 + DOM | Modern APIs available (`Array.prototype.findLast`, `toSorted`, `toSpliced`, `with`, `structuredClone`). | Hand-written polyfills or lodash for things ES2023 already does. Prefer `toSorted`/`with` (immutable) over `sort`/index assignment on store data. |
| `types: [vite/client, vitest/globals, @testing-library/jest-dom]` | Globals `describe`, `it`, `expect`, `vi` and `import.meta.env` are typed. | Importing `describe`/`it` from `vitest` in tests is harmless but inconsistent. |

`strict` is not set explicitly in `tsconfig.app.json`. TypeScript 7 enables `strict` by default, so `strictNullChecks`, `noImplicitAny` and the rest apply. Don't recommend adding flags that duplicate the default; do flag any PR that turns `strict` off.

## Replacing forbidden constructs

```ts
// enum → literal union
type ViewMode = '2d' | 'both' | '3d'

// enum with values → as const object + derived union
export const Tool = { Select: 'select', Move: 'move', Rotate: 'rotate' } as const
export type Tool = (typeof Tool)[keyof typeof Tool]

// parameter properties → explicit fields
class Grid {
  readonly size: number
  constructor(size: number) {
    this.size = size
  }
}
```

## Types come from zod

- Domain types are `z.infer<typeof Schema>`. A hand-written `interface Furniture { ... }` next to `FurnitureSchema` drifts silently: flag it.
- Use `z.input<typeof Schema>` for the shape accepted before defaults apply (for example `rotation` is optional in input, required in output because of `.default(0)`).
- Store actions that receive external data take `unknown` and call `Schema.parse(input)`. Typing the parameter as `Furniture` gives a false guarantee: the data was never checked at runtime.
- `safeParse` when the caller must handle the error (import from a file, user form); `parse` when invalid data is a programming error.
- Zod 4: prefer top-level formats (`z.email()`, `z.uuid()`) over the deprecated method forms (`z.string().email()`); error customization uses `{ error: ... }` instead of `message`.

## Type design patterns to prefer

- **Discriminated unions** for variants: `type Opening = { kind: 'door'; swing: 'left' | 'right' } | { kind: 'window'; sillHeight: number }`. Exhaustiveness:

  ```ts
  function assertNever(x: never): never {
    throw new Error(`Unexpected value: ${JSON.stringify(x)}`)
  }
  ```

- **`satisfies`** to check a value against a type without widening it: `const DEFAULTS = { gridSize: 10 } satisfies Partial<Settings>`.
- **`as const`** for literal tables.
- **Branded types** only if confusion between cm and m (or degrees and radians) becomes a real bug: `type Cm = number & { readonly __unit: 'cm' }`. Don't introduce them speculatively.
- **`readonly` / `ReadonlyArray`** in props and selector results to signal that data from the store must not be mutated.
- **`unknown` + narrowing** instead of `any`. `JSON.parse` returns `any`: assign it to `unknown` and parse with zod.

## Common mistakes to catch

- `as Furniture` on unvalidated data (casts lie; zod checks).
- Non-null assertion `!` on `find(...)` results: handle the `undefined` case.
- `Object.keys(obj)` typed as `string[]`, then used to index a typed object: needs a narrowing or a typed helper, not a cast.
- `array.sort()` on data that came from the store: it mutates in place. Use `toSorted()`.
- Optional chaining that hides a real invariant break (`f?.x ?? 0` when `f` must exist): better to fail loudly.
- Function overloads or complex conditional types where a union parameter would do.
- `Function`, `Object`, `{}` as types.
- `@ts-ignore` (use `@ts-expect-error` with a reason, and only as a last resort).
- Default exports for anything but `App`: the codebase uses named exports (`export function Plan2D`), which `React.lazy` adapts with `.then((m) => ({ default: m.View3D }))`.

## React 19 typing notes

- `ref` is a normal prop in React 19: no `forwardRef` needed for new components.
- Type props with a `type Props = { ... }` or inline; don't use `React.FC` (it adds nothing and hides the return type).
- Event handlers: `React.MouseEvent<HTMLButtonElement>`; Konva handlers: `KonvaEventObject<DragEvent>` from `konva/lib/Node`; R3F: `ThreeEvent<PointerEvent>` from `@react-three/fiber`.
