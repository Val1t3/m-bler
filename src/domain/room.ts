import { z } from 'zod'
import { PointSchema, type Point } from './geometry/math'
import { OpeningSchema } from './opening'
import { WallSchema } from './wall'

export const ROOM_LIMITS = {
  side: { min: 50, max: 3000 },
  height: { min: 150, max: 600 },
} as const

/** A room: its floor outline (a rectangle for now), ceiling height, interior walls and windows. */
export const RoomSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  outline: z.array(PointSchema).min(3),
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
export function roomSize(room: Pick<Room, 'outline'>): { length: number; width: number } {
  return {
    length: Math.max(...room.outline.map((p) => p[0])),
    width: Math.max(...room.outline.map((p) => p[1])),
  }
}
