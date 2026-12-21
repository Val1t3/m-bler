---
name: typescript-vite
description: Expert knowledge of TypeScript 7 (tsgo) and Vite 8 as configured in m-bler. Use when writing, reviewing or debugging TypeScript types, tsconfig files, module imports, the Vite config, code splitting, env variables, assets or the build, and whenever the code-reviewer agent reviews a change.
---

# TypeScript 7 and Vite 8 in m-bler

This skill gives the expertise needed to write and review TypeScript and Vite code in this repository. Read the reference that matches the task:

- [references/typescript.md](references/typescript.md): the compiler options in force and what they forbid, type design patterns, zod integration, common mistakes to catch in review.
- [references/vite.md](references/vite.md): Vite 8 config, alias, code splitting and lazy loading, env variables, assets, Vitest integration, build checks.

## Project facts to keep in mind

- TypeScript `~7.0` (the Go-based `tsgo` compiler). `tsc -b` uses project references: `tsconfig.json` (root, no files) → `tsconfig.app.json` (`src/`) and `tsconfig.node.json` (config files).
- `baseUrl` is not supported anymore: the `@/*` alias is declared through `paths` in `tsconfig.json` and `tsconfig.app.json`, and through `resolve.alias` in `vite.config.ts`. All three must stay in sync.
- `noEmit: true`: TypeScript only type-checks. Vite (Oxc transform, Rolldown bundler) strips types file by file, without type information. This is why `verbatimModuleSyntax` and `erasableSyntaxOnly` are on: every construct must be removable without knowing the types.
- Vitest is configured inside `vite.config.ts` (`test` block) and shares its alias and plugins.
- Lint is oxlint (`.oxlintrc.json`), not ESLint. Don't suggest ESLint plugins or `eslint-disable` comments; the oxlint equivalent is `// oxlint-disable-next-line <rule>`.

## How to verify a claim

Before reporting a type or build problem, confirm it when you can:

```bash
bun run typecheck                  # tsc -b
bun run lint                       # oxlint
bun run build                      # tsc -b && vite build, shows chunks and sizes
bun run test <file>                # one Vitest file
```

To check that three.js stays out of the initial bundle, run `bun run build` and look at the chunk list: `three` and `@react-three/*` code must only appear in the chunk loaded by `View3D`, not in the entry chunk (`index-*.js`).
