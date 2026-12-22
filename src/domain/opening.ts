import { z } from 'zod'
import { lengthRangeTag } from '../lib/length-tags'

/** Narrowest window, in cm: a host wall shorter than this cannot hold one. */
export const MIN_OPENING_WIDTH = 20

/** Limits of a window, in cm. */
export const OPENING_LIMITS = {
  width: { min: MIN_OPENING_WIDTH, max: 1000 },
  height: { min: 20, max: 600 },
  sill: { min: 0, max: 600 },
} as const

/**
 * A window set in a wall. `host` is either a side of the room (`e0` top, `e1` right,
 * `e2` bottom, `e3` left) or the id of an interior full wall.
 * `position` is the distance from the start of the host wall to the window's center;
 * `sill` is the height from the floor to the bottom of the window (0 for a French window).
 */
export const OpeningSchema = z.object({
  id: z.string().min(1),
  type: z.literal('window').default('window'),
  host: z.string().min(1),
  // Bounded by the length of the host wall, which SceneSchema checks (see geometry/openings).
  position: z.number(),
  width: z.number().min(OPENING_LIMITS.width.min).max(OPENING_LIMITS.width.max).default(100),
  height: z.number().min(OPENING_LIMITS.height.min).max(OPENING_LIMITS.height.max).default(120),
  sill: z.number().min(OPENING_LIMITS.sill.min).max(OPENING_LIMITS.sill.max).default(90),
})

export type Opening = z.infer<typeof OpeningSchema>

/** A number in cm within `limits`, with one message for anything else. */
const measure = (name: string, { min, max }: { min: number; max: number }) => {
  const message = `The ${name} must be between ${lengthRangeTag(min, max)}.`
  return z.number({ error: message }).min(min, message).max(max, message)
}

/**
 * What the inspector sends to edit a window, each field optional, in cm. The messages are
 * shown to the user, their lengths as tags (see lib/length-tags). The store checks what depends on the host wall: the position, and the width.
 */
export const OpeningDraftSchema = z
  .object({
    position: z.number({ error: 'Enter a number.' }),
    width: measure('width', OPENING_LIMITS.width),
    height: measure('height', OPENING_LIMITS.height),
    sill: measure('sill height', OPENING_LIMITS.sill),
  })
  .partial()

export type OpeningDraft = z.input<typeof OpeningDraftSchema>

/** Host ids of the four sides of the rectangular room, clockwise from the top. */
export const ROOM_SIDES = ['e0', 'e1', 'e2', 'e3'] as const
export type RoomSide = (typeof ROOM_SIDES)[number]

export function isRoomSide(host: string): host is RoomSide {
  return (ROOM_SIDES as readonly string[]).includes(host)
}
