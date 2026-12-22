// @vitest-environment node
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { ClaudeError, type ClaudeRequest } from './claude-cli'
import { createHandler } from './handler'

const room = { length: 400, width: 300, height: 250 }
const photos = [{ mediaType: 'image/jpeg', data: 'AAAA' }]
const analysis = { orientation: 'The window is on top.', items: [], measurements: [] }
const generated = { furniture: [], windows: [], doors: [], walls: [] }

const ask = vi.fn<(request: ClaudeRequest<unknown>) => Promise<unknown>>()
let server: Server
let port: number

beforeEach(async () => {
  ask.mockReset()
  // The fake answers whatever the schema is; the real one is typed by it.
  const handler = createHandler(ask as Parameters<typeof createHandler>[0])
  server = createServer((req, res) => void handler(req, res))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  port = (server.address() as AddressInfo).port
})

afterEach(() => void server.close())

interface Call {
  path?: string
  method?: string
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
}

/** Calls the relay with node:http: unlike fetch, it can send any Host and Origin. */
function call({ path = '/analyze', method = 'POST', body = { room, photos }, headers, signal }: Call = {}) {
  return new Promise<{ status: number | undefined; body: unknown }>((resolve, reject) => {
    const own = { 'Content-Type': 'application/json', Host: `localhost:${port}`, Origin: `http://localhost:${port}` }
    const req = request({ host: '127.0.0.1', port, path, method, headers: { ...own, ...headers }, signal }, (res) => {
      let text = ''
      res.on('data', (chunk) => (text += chunk)).on('end', () => resolve({ status: res.statusCode, body: JSON.parse(text) }))
    })
    req.on('error', reject)
    req.end(typeof body === 'string' ? body : JSON.stringify(body))
  })
}

describe('the relay', () => {
  it('analyzes the photos', async () => {
    ask.mockResolvedValue(analysis)
    expect(await call()).toEqual({ status: 200, body: analysis })
    expect(ask.mock.calls[0][0]).toMatchObject({ photos, prompt: expect.stringContaining('Length (x): 400 cm. Width (y): 300 cm.') })
  })

  it('generates the room, with the first answer and the measurements in the prompt', async () => {
    ask.mockResolvedValue(generated)
    const measurements = [{ itemKey: 'desk', dimension: 'width', value: 143.5 }]
    expect(await call({ path: '/generate', body: { room, photos, analysis, measurements } })).toEqual({ status: 200, body: generated })
    const { prompt } = ask.mock.calls[0][0]
    expect(prompt).toContain('The window is on top.')
    expect(prompt).toContain('143.5')
  })

  it.each<[string, number, Call]>([
    ['another site', 403, { headers: { Origin: 'https://example.com' } }],
    ['a page without origin', 403, { headers: { Origin: 'null' } }],
    ['a domain pointed at this computer', 403, { headers: { Host: 'evil.test', Origin: 'http://evil.test' } }],
    ['a form', 415, { headers: { 'Content-Type': 'text/plain' } }],
    ['another method', 405, { method: 'PUT' }],
    ['an unknown path', 404, { path: '/other' }],
    ['a text that is not JSON', 400, { body: '{' }],
    ['no photo', 400, { body: { room, photos: [] } }],
    ['a photo that is not base64', 400, { body: { room, photos: [{ mediaType: 'image/jpeg', data: '<svg>' }] } }],
    ['too large a body', 413, { body: ' '.repeat(33_000_001) }],
  ])('refuses %s', async (_, status, options) => {
    const answer = await call(options)
    expect(answer).toEqual({ status, body: { error: expect.any(String) } })
    expect(ask).not.toHaveBeenCalled()
  })

  it('gives the reason of a failure', async () => {
    ask.mockRejectedValueOnce(new ClaudeError('Not signed in.')).mockRejectedValueOnce(new Error('secret detail'))
    expect(await call()).toEqual({ status: 502, body: { error: 'Not signed in.' } })
    expect(await call()).toEqual({ status: 500, body: { error: 'The local server failed unexpectedly.' } })
  })

  it('works on one room at a time, and stops when the browser leaves', async () => {
    // The first call never ends by itself, as a process slow to stop.
    ask.mockReturnValueOnce(new Promise(() => {}))
    const controller = new AbortController()
    const first = call({ signal: controller.signal })
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1))
    expect((await call()).status).toBe(409)

    controller.abort()
    await expect(first).rejects.toThrow()
    await vi.waitFor(() => expect(ask.mock.calls[0][0].signal.aborted).toBe(true))
    ask.mockResolvedValue(analysis)
    expect((await call()).status).toBe(200)
  })
})
