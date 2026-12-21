#!/usr/bin/env bun
// PreToolUse hook of the code-reviewer subagent, declared in .claude/agents/code-reviewer.md,
// so it runs only while that agent is active. It reads the hook payload on stdin and blocks
// every Bash command that could write files, change git history or act on a PR.
// Exit code 2 blocks the call; stderr is shown to the agent as the reason.

// Each rule is tested against every simple command of the line (split on ; && || | and newlines).
/** @type {Array<[RegExp, string]>} */
const BLOCKED = [
  [
    /^git\s+(?:-C\s+\S+\s+)?(commit|push|merge|rebase|reset|checkout|switch|restore|stash|add|rm|mv|tag|cherry-pick|revert|apply|am|clean|pull|init|clone|notes|update-ref|update-index|gc|prune|filter-branch|replace)\b/,
    'git commands that change the repository or the working tree',
  ],
  [/^git\s+(?:-C\s+\S+\s+)?branch\s+.*(-[dDmMcC]\b|--delete|--move|--copy|--force)/, 'deleting, moving or copying a branch'],
  [/^git\s+(?:-C\s+\S+\s+)?worktree\s+(add|remove|move|prune)\b/, 'changing worktrees'],
  [/^git\s+(?:-C\s+\S+\s+)?config\s+(?!--get\b|--list\b|-l\b)/, 'changing the git config'],
  [
    /^gh\s+(pr|issue)\s+(comment|review|merge|close|reopen|edit|create|ready|lock|unlock|delete|transfer)\b/,
    'posting to or changing a GitHub PR or issue',
  ],
  [
    /^gh\s+(release|repo|label|secret|variable|workflow|run)\s+(create|delete|edit|rename|set|remove|enable|disable|cancel|rerun|fork|archive)\b/,
    'changing GitHub resources',
  ],
  [/^gh\s+api\b.*(-X\s*|--method[\s=])(POST|PUT|PATCH|DELETE)/i, 'GitHub API calls that write'],
  [/^gh\s+api\b.*\s(-f|-F|--field|--raw-field|--input)\s/, 'GitHub API calls that write'],
  [/^(rm|rmdir|mv|cp|touch|mkdir|ln|chmod|chown|truncate|dd|tee|install|patch)\b/, 'commands that write files'],
  [/^(sed|perl)\b.*\s-i/, 'in-place file edits'],
  [/^(bun|bunx|npm|npx|pnpm|yarn)\s+(add|install|i|remove|rm|update|upgrade|link|unlink|publish|pm)\b/, 'changing dependencies'],
  [/^(bun|npm|pnpm|yarn)\s+(run\s+)?(dev|preview|format|fix)\b/, 'scripts that start servers or rewrite files'],
  [/^(oxlint|eslint|prettier|biome)\b.*\s--(fix|write)\b/, 'linters or formatters that rewrite files'],
]

// Output redirections are allowed only to /dev/null or a temporary directory.
const REDIRECT = /(?:^|[^0-9&<>])(?:[0-9]?>>?|&>>?)\s*([^\s;&|]+)/g
const SAFE_TARGET = /^(\/dev\/null|&[0-9]|\/tmp\/|\/private\/tmp\/|\/var\/folders\/|\$TMPDIR\/|"\$TMPDIR"\/|\$\{TMPDIR\}\/)/

/** Returns why the command is blocked, or undefined when it is allowed. */
function checkCommand(command) {
  for (const match of command.matchAll(REDIRECT)) {
    if (!SAFE_TARGET.test(match[1])) return `output redirection to ${match[1]}`
  }
  const parts = command
    .split(/\|\||&&|[;|\n]|\$\(|`/)
    .map((part) =>
      part.trim().replace(/^(?:\(|\{|sudo\s+|env\s+(?:\w+=\S*\s+)*|\w+=\S*\s+|(?:bunx|npx|pnpx)\s+(?=\S+\s+-))+/, ''),
    )
  for (const part of parts) {
    for (const [pattern, reason] of BLOCKED) {
      if (pattern.test(part)) return `${reason} (\`${part}\`)`
    }
  }
  return undefined
}

let raw = ''
for await (const chunk of process.stdin) raw += chunk
const input = JSON.parse(raw)
const command = input.tool_name === 'Bash' ? input.tool_input?.command : undefined
const reason = command ? checkCommand(command) : undefined
if (reason) {
  console.error(
    `Blocked: the code-reviewer agent is read-only, and this command is not allowed: ${reason}. ` +
      'Report the change in your review instead of making it.',
  )
  process.exit(2)
}
