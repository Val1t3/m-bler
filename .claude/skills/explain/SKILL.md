---
name: explain
description: Explain findings from the mobler code-reviewer agent (or /review-pr) in depth, from the report text the user pastes, with the files involved, the rule id and what it means, why the code breaks it, and one or more ways to fix it. Use when the user pastes a code-reviewer finding or report and asks to explain, clarify or detail it.
argument-hint: "<pasted finding(s) from the code-reviewer report>"
allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git show:*), Bash(git log:*), Bash(git branch:*), Bash(git worktree list:*), Bash(gh pr view:*), Bash(gh pr diff:*)
---

# Explain a code review finding

Arguments: `$ARGUMENTS`

This skill explains; it never changes code. Don't edit, write, commit or post anything while it runs. The user decides afterwards which fix to apply.

## 1. Read the pasted findings

The input is text the user copied from a code-reviewer report (`.claude/agents/code-reviewer.md`, "Output"). It may be one finding, a few, a whole section or the whole report. It may sit in the arguments or in the user's next message (a pasted block).

1. **Split it into findings.** In the report, a finding is a bullet that starts with a location and a rule id, followed by indented lines:
   - phase 1: ``- `src/path/file.ts:42` [C-ST-1] Statement.`` then why it matters and a suggested fix;
   - phase 2: `- [A-LY-2] Statement, with the files involved.` then `Alternative: …`;
   - items under "Questions" or "Pre-existing issues" are findings too, without a severity of their own.
2. **Extract for each finding**: the location(s), the rule id, the statement, the reviewer's suggested fix or alternative, and, when the pasted text includes the headings above it, the severity (`#### Blockers`, `#### Major`…) and the phase (`### Phase 1: code` / `### Phase 2: architecture`). When a heading is missing, take the severity from the rule file (step 2) and the phase from the id prefix (`C-` → 1, `A-` → 2).
3. **Find the review target.** Take it from the `## Review: <PR title or branch>` line when it was pasted. Otherwise, assume the current branch against `main`, and say so in the answer. The code must be read at that target, not on whatever is checked out.
4. **Decide what to explain.** Explain every pasted finding, in the order of the report: the user pasted what they want explained. When several findings share a cause (the same id at several places), explain them together in one section.

Edge cases:

- **Nothing pasted**: ask the user to paste the finding(s) from the report, and stop.
- **Text that is not a code-reviewer finding** (no location, no rule id, no recognizable statement): say what you could not read, and ask for the finding as it appears in the report.

## 2. Load the rule

1. Find the id in `.claude/review/code-rules.md` (`C-…`, phase 1, the code) or `.claude/review/architecture-rules.md` (`A-…`, phase 2, the architecture) with Grep. Read its full text, its severity (**blocker**, **major**, **minor**, **nit**) and the section it belongs to.
2. Read the parts of `CLAUDE.md` the rule relies on (Architecture, Rules, Units, Tests…). If the rule and CLAUDE.md disagree, CLAUDE.md wins: say so.
3. If the finding cites no id, say that it has none, and name the closest rule if one applies.
4. If the finding is about types, tsconfig, imports or the Vite build, also rely on the `typescript-vite` skill and its `references/`.

## 3. Read the code involved

1. Read every file the finding names, at the review target:
   - current branch or worktree: read the file directly;
   - another branch: `git show <branch>:<path>`;
   - a PR: `gh pr diff <n>` and `gh pr view <n> --json headRefName`, then `git show <headRef>:<path>` (or `origin/<headRef>`).
2. Read the whole function or component around the line, not only the line. For `src/store/` and `src/domain/`, also Grep the callers of the names involved: they are often where the consequence shows.
3. Check the finding still holds. If it was already fixed, or if after reading the code you think the reviewer is wrong, say so plainly and explain why instead of defending the finding.

## 4. Answer

Answer in the user's language. Keep code, identifiers, file paths and rule ids as they are. Write one section with this structure per finding (or group of findings sharing a cause), in the order of the report:

````markdown
## [<RULE-ID>] <short title of the finding>

**Severity**: blocker | major | minor | nit · **Phase**: 1, code | 2, architecture · **Review target**: <branch or PR>

> <the rule's text, quoted from .claude/review/…>

### Files involved

| File                     | Role in the problem                  |
| ------------------------ | ------------------------------------ |
| `src/path/file.ts:42`    | where the rule is broken             |
| `src/path/caller.tsx:18` | where the consequence shows (if any) |

<the relevant excerpt of the code, a few lines, with the faulty line marked>

### The problem

- **What**: what the code does, in plain words.
- **Why it breaks the rule**: link the code to the rule's text.
- **Consequence**: a concrete scenario (input, action, state) and what goes wrong for the user or the developer: a bug, a lost undo step, a re-render loop, three.js in the initial bundle…
- **Why the rule exists in mobler**: the reason behind it (testability, single source of truth, bundle size…), in one or two sentences.

### How to fix it

#### Option 1: <name> (recommended)

<what to change, and where>

```ts
// before → after, or a short diff
```

- Pros / cons.
- Tests to add or update (file name and what the test checks).

#### Option 2: <name>

...

### Check the fix

```bash
bun run typecheck && bun run lint && bun run test <related test file>
```

<add `bun run build` when the fix touches imports or code splitting, and `bun run test:e2e <spec>` when it touches canvas behavior>
````

Rules for the answer:

- Give at least one fix, and every reasonable alternative when there are several (usually two or three). Recommend one and say why. Each fix must respect CLAUDE.md and the other review rules: don't trade one finding for another.
- Code in the fixes follows the project: TypeScript without `any` or casts, `@/` imports, English comments, store actions instead of local state, pure functions in `src/domain/geometry/` for business logic.
- When the fix needs a test, name the test file next to the code (`*.test.ts(x)`) and sketch the test.
- Leave out empty sections. No filler.

## 5. After the answer

End with one line offering to apply the option the user picks (for several findings, the user names the finding and the option). Don't apply anything until they answer. If they accept, follow the git workflow of CLAUDE.md (never on `main`, work on the branch of the review target).
