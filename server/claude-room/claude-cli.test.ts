// @vitest-environment node
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { z } from 'zod'
import { TIMEOUT_MS, askClaude, subscriptionEnv, type Spawn } from './claude-cli'

const schema = z.object({ color: z.string() })

/** A `claude` process that the test drives. */
class FakeProcess extends EventEmitter {
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  kill = vi.fn((_signal: string) => true)

  finish(...lines: unknown[]) {
    this.stdout.end(lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n'))
    this.stdout.on('end', () => this.emit('close', 0))
  }
}

function ask(signal = new AbortController().signal) {
  const child = new FakeProcess()
  const spawn = vi.fn((_command: string, _args: string[], _options: { env: NodeJS.ProcessEnv }) => child)
  const answer = askClaude(
    { system: 'Be brief.', prompt: 'Which color?', photos: [{ mediaType: 'image/jpeg', data: 'AAAA' }], schema, signal },
    // Only what askClaude uses of a process is there.
    spawn as unknown as Spawn,
  )
  return { child, spawn, answer }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('askClaude', () => {
  it('runs the CLI without tools or session, and sends the photos through stdin', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'secret')
    const { child, spawn, answer } = ask()
    child.finish('not json', { type: 'system' }, { type: 'result', is_error: false, structured_output: { color: 'teal' } })
    await expect(answer).resolves.toEqual({ color: 'teal' })

    const [command, args, options] = spawn.mock.calls[0]
    expect(command).toBe('claude')
    expect(args).toEqual(expect.arrayContaining(['-p', '--safe-mode', '--no-session-persistence']))
    expect(args[args.indexOf('--model') + 1]).toBe('opus')
    expect(args[args.indexOf('--tools') + 1]).toBe('')
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('')
    expect(JSON.parse(args[args.indexOf('--json-schema') + 1])).toMatchObject({ type: 'object', required: ['color'] })
    expect(args.join(' ')).not.toContain('AAAA')
    expect(options.env).not.toHaveProperty('ANTHROPIC_API_KEY')
    expect(JSON.parse(String(child.stdin.read()))).toEqual({
      type: 'user',
      message: {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
          { type: 'text', text: 'Which color?' },
        ],
      },
    })
  })

  it.each([
    ['authentication_failed', 'Not logged in · Please run /login', /claude auth login/],
    ['rate_limit', 'You have hit your limit', /usage limit/],
    ['server_error', 'Overloaded', /could not answer: Overloaded/],
  ])('explains a failure of the CLI (%s)', async (error, result, message) => {
    const { child, answer } = ask()
    child.finish({ type: 'assistant', error }, { type: 'result', is_error: true, result })
    await expect(answer).rejects.toThrow(message)
  })

  it('refuses an answer of another shape', async () => {
    const { child, answer } = ask()
    child.finish({ type: 'result', is_error: false, structured_output: { color: 3 } })
    await expect(answer).rejects.toThrow(/cannot read/)
  })

  it('reports what the CLI wrote when it stops without a result', async () => {
    const { child, answer } = ask()
    child.stderr.write('error: unknown option')
    child.finish()
    await expect(answer).rejects.toThrow('Claude could not answer: error: unknown option')
  })

  it('explains that the CLI is not installed', async () => {
    const { child, answer } = ask()
    child.emit('error', Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' }))
    await expect(answer).rejects.toThrow(/not installed/)
  })

  it('stops the process when the call is cancelled', async () => {
    const controller = new AbortController()
    const { child, answer } = ask(controller.signal)
    controller.abort()
    expect(child.kill).toHaveBeenCalledWith('SIGTERM')
    child.emit('close', null)
    await expect(answer).rejects.toThrow('Cancelled.')
  })

  it('stops the process after a while, by force if it resists', async () => {
    vi.useFakeTimers()
    const { child, answer } = ask()
    vi.advanceTimersByTime(TIMEOUT_MS)
    expect(child.kill).toHaveBeenLastCalledWith('SIGTERM')
    vi.advanceTimersByTime(5000)
    expect(child.kill).toHaveBeenLastCalledWith('SIGKILL')
    child.emit('close', null)
    await expect(answer).rejects.toThrow(/took too long/)
  })
})

describe('subscriptionEnv', () => {
  it('keeps only what lets the CLI use the subscription', () => {
    const env = {
      PATH: '/bin',
      HOME: '/home/me',
      CLAUDE_CODE_OAUTH_TOKEN: 'kept',
      CLAUDECODE: '1',
      ANTHROPIC_API_KEY: 'a',
      ANTHROPIC_AUTH_TOKEN: 'b',
      ANTHROPIC_BASE_URL: 'c',
      CLAUDE_CODE_USE_BEDROCK: '1',
      CLAUDE_CODE_USE_VERTEX: '1',
    }
    expect(subscriptionEnv(env)).toEqual({ PATH: '/bin', HOME: '/home/me', CLAUDE_CODE_OAUTH_TOKEN: 'kept' })
  })
})
