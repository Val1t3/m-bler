---
name: review-pr
description: Run the m-bler code-reviewer agent on the current branch, another branch or a PR number, and report its two-phase review (code, then architecture). Use when the user asks to review their PR, their branch or their changes before opening or merging a pull request.
argument-hint: "[PR number | branch] [--nits] [--comment]"
---

# Review a pull request

Arguments: `$ARGUMENTS`

1. Parse the arguments:
   - a number → PR number; any other word that is not a flag → branch name; nothing → the current branch against `main` (committed and uncommitted changes);
   - `--nits` → ask the reviewer to include nits;
   - `--comment` → after the review, offer to post it on the PR.
2. Delegate the review to the `code-reviewer` subagent with the Agent tool (`subagent_type: "code-reviewer"`). Give it the resolved target, whether nits are wanted, and the language to answer in (the user's language). Don't review the code yourself in parallel.
3. Show the agent's report to the user as it is. Don't drop findings, and don't add new ones of your own; if you disagree with a finding, say so separately after the report.
4. If `--comment` was passed and the target is a PR, ask the user for confirmation, then post the report with `gh pr comment <n> --body-file <file>` (write the report to a file in the scratchpad first). Never post without that confirmation, and never approve or request changes on the PR.
5. Don't fix anything unless the user asks. If they do, fix blockers first, then run `bun run typecheck && bun run lint && bun run test`.
