import { z } from 'zod'

/** Narrowest window, in cm: a host wall shorter than this cannot hold one. */
export const MIN_OPENING_WIDTH = 20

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
  width: z.number().min(MIN_OPENING_WIDTH).max(1000).default(100),
  height: z.number().min(20).max(600).default(120),
  sill: z.number().min(0).max(600).default(90),
})

export type Opening = z.infer<typeof OpeningSchema>

/** Host ids of the four sides of the rectangular room, clockwise from the top. */
export const ROOM_SIDES = ['e0', 'e1', 'e2', 'e3'] as const
export type RoomSide = (typeof ROOM_SIDES)[number]

export function isRoomSide(host: string): host is RoomSide {
  return (ROOM_SIDES as readonly string[]).includes(host)
}
