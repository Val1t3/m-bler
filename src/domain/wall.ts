import { z } from 'zod'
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
  thickness: z.number().min(2).max(60).default(10),
  height: z.number().min(1).max(600).default(HALF_WALL_HEIGHT),
  bulge: z.number().default(0),
})

export type Wall = z.infer<typeof WallSchema>
