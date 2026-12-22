import { spawn as nodeSpawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { z } from 'zod'
import type { Photo } from '@/domain/photo-room'

/** Longest wait for an answer: under the 5 minutes after which some browsers give up, so that the user gets the reason. */
export const TIMEOUT_MS = 4.5 * 60 * 1000
/** Time left to `claude` to stop by itself before it is killed. */
const KILL_DELAY_MS = 5000

/** A failure whose message is meant for the user. */
export class ClaudeError extends Error {}

export interface ClaudeRequest<T> {
  system: string
  prompt: string
  photos: readonly Photo[]
  /** What the answer must look like. */
  schema: z.ZodType<T>
  /** Stops the process. */
  signal: AbortSignal
}

export type Spawn = typeof nodeSpawn

/**
 * The environment of the CLI: without what would make it use an API key, another provider or
 * another endpoint instead of the user's subscription, and without the marks of a Claude Code
 * session that started the dev server.
 */
export function subscriptionEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([name]) => !name.startsWith('ANTHROPIC_') && !name.startsWith('CLAUDE_CODE_USE_') && name !== 'CLAUDECODE'),
  )
}

/** The lines of the output that matter here; the others are skipped. */
const EventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('assistant'), error: z.string().optional() }),
  z.object({
    type: z.literal('result'),
    is_error: z.boolean(),
    result: z.string().optional(),
    structured_output: z.unknown().optional(),
  }),
])

const parseLine = (line: string): z.infer<typeof EventSchema> | undefined => {
  try {
    return EventSchema.safeParse(JSON.parse(line)).data
  } catch {
    return undefined
  }
}

/** Explains a failure of the CLI, from the kind of error it gives and its text. */
function failure(kind: string | undefined, text: string): ClaudeError {
  if (kind === 'authentication_failed' || /not logged in|\/login/i.test(text)) {
    return new ClaudeError('Claude is not signed in on this computer. Run `claude auth login` in a terminal, then try again.')
  }
  if (kind === 'rate_limit' || /(usage|session|weekly) limit|hit your limit/i.test(text)) {
    return new ClaudeError(`Your Claude plan has reached its usage limit. Try again later.${text ? ` (${text.slice(0, 200)})` : ''}`)
  }
  return new ClaudeError(`Claude could not answer${text ? `: ${text.slice(0, 300)}` : '.'}`)
}

/** Reads the output of the CLI, one JSON event per line, and returns the answer in the shape of `schema`. */
function readAnswer<T>(stdout: string, stderr: string, schema: z.ZodType<T>): T {
  const events = stdout.split('\n').flatMap((line) => parseLine(line) ?? [])
  const result = events.findLast((e) => e.type === 'result')
  const kind = events.findLast((e) => e.type === 'assistant' && e.error !== undefined)
  if (!result || result.is_error) throw failure(kind?.type === 'assistant' ? kind.error : undefined, (result?.result ?? stderr).trim())
  const answer = schema.safeParse(result.structured_output)
  if (!answer.success) throw new ClaudeError('Claude gave an answer that mobler cannot read. Try again.')
  return answer.data
}

/**
 * Asks Claude through the CLI of the user, signed in with their subscription. The photos go through
 * stdin and no session is kept: nothing is written to the disk. No tool is available, so whatever
 * the photos say, Claude can only answer.
 */
export function askClaude<T>({ system, prompt, photos, schema, signal }: ClaudeRequest<T>, spawn: Spawn = nodeSpawn): Promise<T> {
  return new Promise((resolve, reject) => {
    const args = ['-p', '--model', 'opus', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose']
    args.push('--json-schema', JSON.stringify(z.toJSONSchema(schema, { target: 'draft-7' })))
    args.push('--tools', '', '--safe-mode', '--no-session-persistence', '--system-prompt', system)
    // Without the settings files: safe mode still reads an API key from them, which would replace the subscription.
    args.push('--setting-sources', '')
    const child = spawn('claude', args, { cwd: tmpdir(), env: subscriptionEnv(process.env), stdio: ['pipe', 'pipe', 'pipe'] })

    let stopped: ClaudeError | undefined
    let killTimer: NodeJS.Timeout | undefined
    const stop = (reason: ClaudeError) => {
      if (stopped) return
      stopped = reason
      child.kill('SIGTERM')
      killTimer = setTimeout(() => child.kill('SIGKILL'), KILL_DELAY_MS)
    }
    const onAbort = () => stop(new ClaudeError('Cancelled.'))
    const timeout = setTimeout(() => stop(new ClaudeError('Claude took too long to answer. Try again, with fewer photos.')), TIMEOUT_MS)
    const cleanUp = () => {
      clearTimeout(timeout)
      clearTimeout(killTimer)
      signal.removeEventListener('abort', onAbort)
    }

    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk))
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk))
    child.on('error', (error: NodeJS.ErrnoException) => {
      cleanUp()
      reject(
        error.code === 'ENOENT'
          ? new ClaudeError('Claude Code is not installed on this computer. Install it from https://claude.com/claude-code, then run `claude auth login`.')
          : new ClaudeError(`Claude could not start: ${error.message}`),
      )
    })
    child.on('close', () => {
      cleanUp()
      if (stopped) return reject(stopped)
      try {
        resolve(readAnswer(stdout, stderr, schema))
      } catch (error) {
        reject(error)
      }
    })

    if (signal.aborted) return onAbort()
    signal.addEventListener('abort', onAbort)
    // The process may end before it has read everything: `close` reports why.
    child.stdin.on('error', () => {})
    const images = photos.map(({ mediaType, data }) => ({ type: 'image', source: { type: 'base64', media_type: mediaType, data } }))
    child.stdin.end(`${JSON.stringify({ type: 'user', message: { role: 'user', content: [...images, { type: 'text', text: prompt }] } })}\n`)
  })
}
