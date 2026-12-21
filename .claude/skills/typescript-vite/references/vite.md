# Vite reference for m-bler

## The config (`vite.config.ts`)

- Plugins: `@vitejs/plugin-react` and `@tailwindcss/vite`. Tailwind v4 has no `tailwind.config`: the theme lives in `src/index.css` (`@theme`). A PR adding `tailwind.config.*` or `postcss.config.*` for Tailwind is a finding.
- `resolve.alias` maps `@` to `./src` with `path.resolve(import.meta.dirname, './src')`. It must stay in sync with `paths` in both tsconfigs.
- The `test` block configures Vitest (jsdom, globals, `src/test/setup.ts`, `src/**/*.{test,spec}.{ts,tsx}`). The `/// <reference types="vitest/config" />` line types it. Don't create a separate `vitest.config.ts` unless the configs need to diverge; if one is created, it must `mergeConfig` with the Vite config so the alias is not lost.
- `import.meta.dirname` (Node ≥ 20.11) replaces the old `fileURLToPath(new URL('.', import.meta.url))` dance.

## Vite 8 specifics

- Vite 8 bundles with **Rolldown** and transforms with **Oxc** (instead of Rollup + esbuild). Consequences for review:
  - Build options are under `build.rolldownOptions`; `build.rollupOptions` is the legacy name kept for compatibility. New code should use the Rolldown name.
  - Rollup plugins usually work, but a plugin relying on esbuild-specific options (`esbuild: {...}` in the config) should be questioned: the Oxc equivalent is `oxc: {...}`.
  - Transforms are per-file and type-unaware: anything that needs type information to compile (`const enum` across files, `emitDecoratorMetadata`) does not work. This is the reason for `erasableSyntaxOnly`.
- Vite never type-checks. A green `bun run dev` proves nothing about types: `bun run typecheck` is the source of truth.

## Code splitting and lazy loading

- A dynamic `import()` creates a separate chunk. `React.lazy(() => import('@/features/view3d/View3D').then(...))` is what keeps three.js out of the entry chunk.
- A single **static** import of the lazy module, or of anything it imports, from code in the initial graph pulls the whole chunk back into the entry. Watch for:
  - a type or constant imported from `View3D.tsx` into the store, the domain or `App.tsx` (move shared code to `src/domain/` or `src/lib/`; `import type` is erased and safe);
  - a helper in `src/lib/` that imports `three` (for example `Vector3`) used by both views;
  - a barrel file (`index.ts` re-exporting everything) that mixes 2D and 3D modules.
- Verify with `bun run build`: the output lists chunks with sizes. three.js is several hundred kB; if the entry chunk grows by that much, the split is broken.
- Lazy components need a `<Suspense fallback>` boundary (already in `App.tsx`).
- Preloading is fine (`const load = () => import(...)` called on hover of the "3D View" button), as long as it stays a dynamic import.

## Env variables and modes

- Only variables prefixed `VITE_` are exposed to the client through `import.meta.env.VITE_*`. They end up in the shipped JS: never put a secret there.
- Built-ins: `import.meta.env.MODE`, `DEV`, `PROD`, `BASE_URL`, `SSR`.
- `.env.local` and `.env.*.local` are git-ignored (`*.local` in `.gitignore`). A committed `.env` with real values is a finding.
- Type custom variables by augmenting `ImportMetaEnv` in a `src/vite-env.d.ts`:

  ```ts
  interface ImportMetaEnv {
    readonly VITE_FEATURE_FLAG?: string
  }
  ```

- `process.env` does not exist in client code. Code using it works in Vitest (Node) and breaks in the browser.

## Assets

- Files in `public/` are served as-is at `/` and never processed: reference them by absolute path (`/favicon.svg`). Don't import them.
- Files imported from `src/` are processed and hashed: `import url from './model.glb?url'`, `?raw` for text, `?worker` for web workers. Big 3D models and textures belong to the 3D chunk: import them from `src/features/view3d/`, not from shared code.
- `import.meta.glob('./catalog/*.json', { eager: true })` loads a set of files at build time (useful for a furniture catalog). Without `eager`, each file becomes its own lazy chunk.
- JSON imports are typed but not validated: parse catalog data with zod before it enters the store.

## Dev server and HMR

- React fast refresh needs files that export only components (oxlint `react/only-export-components`). A file exporting both a component and a non-component value loses HMR state on save.
- The zustand store survives HMR only partially; it's fine for development, no special handling needed.

## Vitest integration notes

- Vitest reuses the Vite pipeline, so the `@/` alias, Tailwind and the React plugin apply in tests.
- `vi.mock('@/features/view3d/View3D', ...)` uses the alias path; the path must match the import in the tested module exactly as resolved.
- `css: true` processes CSS in tests; it's slower but needed for Tailwind-dependent assertions.

## Things to flag in a Vite-related diff

- A new tool that duplicates Vite (Webpack, Parcel, a separate esbuild script, `ts-node` for app code).
- `optimizeDeps`, `build.target` or `build.rolldownOptions.output.manualChunks` changes without a measured reason in the PR.
- `define: { 'process.env': ... }` hacks to make a Node-only library work in the browser: question the library instead.
- `server.proxy` or `server.host` changes committed by accident from local experiments.
