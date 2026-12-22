import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  AnalyzeRequestSchema,
  GenerateRequestSchema,
  GeneratedRoomSchema,
  PHOTO_LIMITS,
  PhotoAnalysisSchema,
  type GeneratedRoom,
  type PhotoAnalysis,
} from '@/domain/photo-room'
import { ClaudeError, askClaude } from './claude-cli'
import { SYSTEM_PROMPT, analyzePrompt, generatePrompt } from './prompts'

/** Room for every photo, plus the analysis and the measurements. */
const MAX_BODY_BYTES = PHOTO_LIMITS.count.max * PHOTO_LIMITS.base64Length + 1_000_000

/** A request refused before it reaches Claude. */
class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const isLoopbackAddress = (address = '') => address === '::1' || /^(::ffff:)?127\./.test(address)
const isLoopbackName = (hostname: string) => ['localhost', '127.0.0.1', '[::1]'].includes(hostname)

const parseUrl = (url: string): URL | undefined => (URL.canParse(url) ? new URL(url) : undefined)

/**
 * The relay spends the user's Claude subscription: only the page served by this very server, on this
 * computer, may call it. The name of the host is checked too, against a site whose domain
 * is pointed at 127.0.0.1.
 */
function checkCaller({ socket, headers }: IncomingMessage): void {
  const host = parseUrl(`http://${headers.host}`)
  const origin = parseUrl(headers.origin ?? '')
  if (!isLoopbackAddress(socket.remoteAddress) || !host || !isLoopbackName(host.hostname) || origin?.host !== headers.host) {
    throw new HttpError(403, 'Rooms can be generated only from this computer, on the page of the local server.')
  }
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw new HttpError(415, 'Send JSON.')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    // Read to the end all the same: a connection cut short would hide the answer from the browser.
    if (size <= MAX_BODY_BYTES) chunks.push(chunk)
  }
  if (size > MAX_BODY_BYTES) throw new HttpError(413, 'The photos are too large.')
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'Invalid JSON.')
  }
}

type Ask = typeof askClaude

const invalidRequest = () => new HttpError(400, 'Invalid request.')

/** Turns the body of a request into the call to Claude it asks for; undefined if the path is unknown. */
function prepare(path: string | undefined, body: unknown, ask: Ask): ((signal: AbortSignal) => Promise<PhotoAnalysis | GeneratedRoom>) | undefined {
  if (path === '/analyze') {
    const request = AnalyzeRequestSchema.safeParse(body)
    if (!request.success) throw invalidRequest()
    const { photos } = request.data
    return (signal) => ask({ system: SYSTEM_PROMPT, prompt: analyzePrompt(request.data), photos, schema: PhotoAnalysisSchema, signal })
  }
  if (path === '/generate') {
    const request = GenerateRequestSchema.safeParse(body)
    if (!request.success) throw invalidRequest()
    const { photos } = request.data
    return (signal) => ask({ system: SYSTEM_PROMPT, prompt: generatePrompt(request.data), photos, schema: GeneratedRoomSchema, signal })
  }
  return undefined
}

/** The HTTP side of the relay, mounted on RELAY_PATH: `POST /analyze` and `POST /generate`. */
export function createHandler(ask: Ask = askClaude): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  /** The call in progress. A cancelled one no longer counts, even if its process takes a moment to stop. */
  let current: AbortSignal | undefined

  const answer = async (req: IncomingMessage, signal: AbortSignal): Promise<unknown> => {
    checkCaller(req)
    if (req.method !== 'POST') throw new HttpError(405, 'Use POST.')
    const run = prepare(req.url?.split('?')[0], await readJson(req), ask)
    if (!run) throw new HttpError(404, 'Unknown address.')
    if (current && !current.aborted) throw new HttpError(409, 'Claude is already working on a room. Wait until it is done, or cancel it.')
    current = signal
    try {
      return await run(signal)
    } finally {
      if (current === signal) current = undefined
    }
  }

  return async (req, res) => {
    const controller = new AbortController()
    // Closed before the answer: the user cancelled or left the page.
    res.on('close', () => !res.writableEnded && controller.abort())
    const send = (status: number, body: unknown) => {
      if (res.destroyed) return
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body))
    }
    try {
      send(200, await answer(req, controller.signal))
    } catch (error) {
      if (error instanceof HttpError) send(error.status, { error: error.message })
      else if (error instanceof ClaudeError) send(502, { error: error.message })
      else send(500, { error: 'The local server failed unexpectedly.' })
    }
  }
}
