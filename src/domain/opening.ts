import { z } from 'zod'
import { lengthRangeTag } from '../lib/length-tags'

/** Narrowest window or door, in cm: a host wall shorter than this cannot hold one. */
export const MIN_OPENING_WIDTH = 20

/** Limits of a window or a door, in cm. */
export const OPENING_LIMITS = {
  width: { min: MIN_OPENING_WIDTH, max: 1000 },
  height: { min: 20, max: 600 },
  sill: { min: 0, max: 600 },
} as const

/** Standard size of a window and of a door (an 83 × 204 cm leaf), in cm. */
export const OPENING_DEFAULTS = {
  window: { width: 100, height: 120, sill: 90 },
  door: { width: 83, height: 204, sill: 0 },
} as const

/** What every opening has, whatever its type; `width` and `height` start from the standard size of the type. */
const openingFields = (size: { width: number; height: number }) => ({
  id: z.string().min(1),
  host: z.string().min(1),
  // Bounded by the length of the host wall, which SceneSchema checks (see geometry/openings).
  position: z.number(),
  width: z.number().min(OPENING_LIMITS.width.min).max(OPENING_LIMITS.width.max).default(size.width),
  height: z.number().min(OPENING_LIMITS.height.min).max(OPENING_LIMITS.height.max).default(size.height),
})

const WindowSchema = z.object({
  ...openingFields(OPENING_DEFAULTS.window),
  type: z.literal('window'),
  sill: z.number().min(OPENING_LIMITS.sill.min).max(OPENING_LIMITS.sill.max).default(OPENING_DEFAULTS.window.sill),
})

/** The end of the door that holds the hinges: `start` is the closest to the start of the wall. */
export const HingeSchema = z.enum(['start', 'end'])

/** The side of the wall the door opens to, going from its start to its end: `right` is the inside of the room, for its sides. */
export const SwingSchema = z.enum(['right', 'left'])

const DoorSchema = z.object({
  ...openingFields(OPENING_DEFAULTS.door),
  type: z.literal('door'),
  /** A door always stands on the floor. */
  sill: z.literal(OPENING_DEFAULTS.door.sill).default(OPENING_DEFAULTS.door.sill),
  hinge: HingeSchema.default('start'),
  swing: SwingSchema.default('right'),
})

/**
 * A window or a door set in a wall. `host` is either a side of the room (`e0` top, `e1` right,
 * `e2` bottom, `e3` left) or the id of an interior full wall.
 * `position` is the distance from the start of the host wall to the center of the opening;
 * `sill` is the height from the floor to its bottom (0 for a French window or a door).
 */
export const OpeningSchema = z.discriminatedUnion('type', [WindowSchema, DoorSchema])

export type Opening = z.infer<typeof OpeningSchema>
export type OpeningType = Opening['type']
export type Door = z.infer<typeof DoorSchema>

/** A number in cm within `limits`, with one message for anything else. */
const measure = (name: string, { min, max }: { min: number; max: number }) => {
  const message = `The ${name} must be between ${lengthRangeTag(min, max)}.`
  return z.number({ error: message }).min(min, message).max(max, message)
}

/**
 * What the inspector sends to edit a window or a door, each field optional, in cm. The messages
 * are shown to the user, their lengths as tags (see lib/length-tags). The store checks what depends
 * on the host wall (the position, and the width), and ignores the fields of the other type: `sill` for a door, `hinge` and `swing` for a window.
 */
export const OpeningDraftSchema = z
  .object({
    position: z.number({ error: 'Enter a number.' }),
    width: measure('width', OPENING_LIMITS.width),
    height: measure('height', OPENING_LIMITS.height),
    sill: measure('sill height', OPENING_LIMITS.sill),
    hinge: HingeSchema,
    swing: SwingSchema,
  })
  .partial()

export type OpeningDraft = z.input<typeof OpeningDraftSchema>

/** Host ids of the four sides of the rectangular room, clockwise from the top. */
export const ROOM_SIDES = ['e0', 'e1', 'e2', 'e3'] as const
export type RoomSide = (typeof ROOM_SIDES)[number]

export function isRoomSide(host: string): host is RoomSide {
  return (ROOM_SIDES as readonly string[]).includes(host)
}
