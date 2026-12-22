import type { z } from 'zod'
import {
  GeneratedRoomSchema,
  PhotoAnalysisSchema,
  RelayErrorSchema,
  type AnalyzeRequest,
  type GenerateRequest,
  type GeneratedRoom,
  type PhotoAnalysis,
} from '@/domain/photo-room'
import { RELAY_PATH } from '@/lib/relay-path'

const NO_RELAY = 'Building a room from photos needs the local server of mobler and Claude Code: start it with `bun run dev`, and open the page it gives.'

/** Sends a request to the relay (server/claude-room). Throws an error with a message for the user; an aborted call rejects too. */
async function post<T>(path: string, body: unknown, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${RELAY_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  } catch {
    throw new Error(NO_RELAY)
  }
  // A site served without the relay answers with a page of its own.
  const data: unknown = await response.json().catch(() => undefined)
  if (response.ok) {
    const answer = schema.safeParse(data)
    if (answer.success) return answer.data
  }
  const failure = RelayErrorSchema.safeParse(data)
  throw new Error(failure.success ? failure.data.error : NO_RELAY)
}

/** Asks Claude what is in the room, and what to measure. */
export const analyzePhotos = (request: AnalyzeRequest, signal: AbortSignal): Promise<PhotoAnalysis> =>
  post('/analyze', request, PhotoAnalysisSchema, signal)

/** Asks Claude to place everything, with the measurements of the user. */
export const generateRoom = (request: GenerateRequest, signal: AbortSignal): Promise<GeneratedRoom> =>
  post('/generate', request, GeneratedRoomSchema, signal)
