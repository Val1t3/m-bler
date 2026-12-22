import { z } from 'zod'
import { lengthRangeTag } from '../lib/length-tags'
import { PointSchema, type Point } from './geometry/math'
import { OpeningSchema } from './opening'
import { WallSchema } from './wall'

export const ROOM_LIMITS = {
  side: { min: 50, max: 3000 },
  height: { min: 150, max: 600 },
} as const

/** Thickness of the outer walls around the floor, in cm: drawn outside the room outline, on the plan and in 3D. */
export const OUTER_WALL_THICKNESS = 12

const sideInRange = (v: number) => v >= ROOM_LIMITS.side.min && v <= ROOM_LIMITS.side.max

/**
 * True if the outline is exactly `rectangleOutline(length, width)` with both sides within
 * ROOM_LIMITS: the geometry (roomSize, collisions, stats, window hosts) relies on it.
 */
function isValidRectangle(outline: readonly Point[]): boolean {
  const { length, width } = roomSize({ outline })
  if (!sideInRange(length) || !sideInRange(width)) return false
  return rectangleOutline(length, width).every(([x, y], k) => {
    const p = outline[k]
    return p !== undefined && p[0] === x && p[1] === y
  })
}

/**
 * A room: its floor outline, ceiling height, interior walls, windows and doors.
 * The outline is a rectangle from 0,0 (see rectangleOutline); free-form rooms are not supported yet.
 */
export const RoomSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  outline: z
    .array(PointSchema)
    .length(4)
    .refine(isValidRectangle, {
      message: `The outline must be a rectangle from 0,0 with sides of ${ROOM_LIMITS.side.min} to ${ROOM_LIMITS.side.max} cm`,
    }),
  height: z.number().min(ROOM_LIMITS.height.min).max(ROOM_LIMITS.height.max),
  walls: z.array(WallSchema).default([]),
  openings: z.array(OpeningSchema).default([]),
})

export type Room = z.infer<typeof RoomSchema>

/** Outline of a rectangular room of `length` × `width` cm, clockwise from the top-left corner. */
export function rectangleOutline(length: number, width: number): Point[] {
  return [
    [0, 0],
    [length, 0],
    [length, width],
    [0, width],
  ]
}

/** Length (along x) and width (along y) of the room, in cm. */
export function roomSize(room: { outline: readonly Point[] }): { length: number; width: number } {
  return {
    length: Math.max(...room.outline.map((p) => p[0])),
    width: Math.max(...room.outline.map((p) => p[1])),
  }
}

const SIDE_MESSAGE = `Length and width must be between ${lengthRangeTag(ROOM_LIMITS.side.min, ROOM_LIMITS.side.max)}.`
const HEIGHT_MESSAGE = `The ceiling height must be between ${lengthRangeTag(ROOM_LIMITS.height.min, ROOM_LIMITS.height.max)}.`

const side = z.number({ error: SIDE_MESSAGE }).min(ROOM_LIMITS.side.min, SIDE_MESSAGE).max(ROOM_LIMITS.side.max, SIDE_MESSAGE)

/**
 * What the room form sends, in cm: `length` along x, `width` along y, ceiling `height`.
 * The messages are shown to the user, their lengths as tags (see lib/length-tags). An empty name becomes "My room".
 */
export const RoomDraftSchema = z.object({
  name: z
    .string()
    .trim()
    .max(60, 'The name is limited to 60 characters.')
    .transform((name) => name || 'My room'),
  length: side,
  width: side,
  height: z
    .number({ error: HEIGHT_MESSAGE })
    .min(ROOM_LIMITS.height.min, HEIGHT_MESSAGE)
    .max(ROOM_LIMITS.height.max, HEIGHT_MESSAGE),
})

export type RoomDraft = z.input<typeof RoomDraftSchema>
