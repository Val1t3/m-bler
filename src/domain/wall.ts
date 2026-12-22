import { z } from 'zod'
import { lengthRangeTag } from '../lib/length-tags'
import { PointSchema } from './geometry/math'

/** Interior wall kinds: full height, half wall (counter, open kitchen), curved. */
export const WALL_TYPES = ['full', 'half', 'curved'] as const
export const WallTypeSchema = z.enum(WALL_TYPES)
export type WallType = z.infer<typeof WallTypeSchema>

export const WALL_TYPE_LABELS: Record<WallType, string> = {
  full: 'Full wall',
  half: 'Half wall',
  curved: 'Curved wall',
}

/** Default height of a half wall, in cm (a bar counter). */
export const HALF_WALL_HEIGHT = 110

/** Limits of an interior wall, in cm. The longest one is the diagonal of the largest room, rounded up. */
export const WALL_LIMITS = {
  length: { min: 10, max: 4300 },
  thickness: { min: 2, max: 60 },
  height: { min: 1, max: 600 },
} as const

/**
 * An interior wall, drawn as a segment from `a` to `b` (its center line).
 * `bulge` is the signed sagitta of a curved wall: the distance from the chord to the top of the arc.
 * A full wall always follows the room's ceiling height; `height` applies to the other types.
 */
export const WallSchema = z.object({
  id: z.string().min(1),
  type: WallTypeSchema,
  a: PointSchema,
  b: PointSchema,
  thickness: z.number().min(WALL_LIMITS.thickness.min).max(WALL_LIMITS.thickness.max).default(10),
  height: z.number().min(WALL_LIMITS.height.min).max(WALL_LIMITS.height.max).default(HALF_WALL_HEIGHT),
  bulge: z.number().default(0),
})

export type Wall = z.infer<typeof WallSchema>

export const WALL_LENGTH_MESSAGE = `The length must be between ${lengthRangeTag(WALL_LIMITS.length.min, WALL_LIMITS.length.max)}.`

/** A number in cm within `limits`, with one message for anything else. */
const measure = ({ min, max }: { min: number; max: number }, message: string) =>
  z.number({ error: message }).min(min, message).max(max, message)

const coordinate = z.number({ error: 'Enter a number.' })
const end = z.tuple([coordinate, coordinate])

/**
 * What the inspector and the handles of the plan send to edit a wall, each field optional, in
 * cm: `length` moves the end `b` along the wall. The messages are shown to the user, their lengths
 * as tags (see lib/length-tags). The store checks what depends on the wall itself: the bulge against the length, and the ends.
 */
export const WallDraftSchema = z
  .object({
    type: WallTypeSchema,
    a: end,
    b: end,
    length: measure(WALL_LIMITS.length, WALL_LENGTH_MESSAGE),
    thickness: measure(
      WALL_LIMITS.thickness,
      `The thickness must be between ${lengthRangeTag(WALL_LIMITS.thickness.min, WALL_LIMITS.thickness.max)}.`,
    ),
    height: measure(WALL_LIMITS.height, `The height must be between ${lengthRangeTag(WALL_LIMITS.height.min, WALL_LIMITS.height.max)}.`),
    bulge: coordinate,
  })
  .partial()

export type WallDraft = z.input<typeof WallDraftSchema>
