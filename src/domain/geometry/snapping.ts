import type { FurnitureModel } from '../furniture-model'
import type { Instance } from '../instance'
import { furnitureBox } from './furniture'
import { distance, normalizeDegrees, round1, type Point } from './math'

/** Distance under which furniture sticks to a wall of the room, in cm. */
export const WALL_SNAP_DISTANCE = 8

/**
 * Snaps a piece of furniture: its bounding box sticks to a wall of the room when
 * closer than 8 cm, otherwise its top-left corner goes to the grid. Returns the new center.
 */
export function snapInstance(
  instance: Pick<Instance, 'x' | 'y' | 'rotation'>,
  model: Pick<FurnitureModel, 'size'>,
  room: { length: number; width: number },
  grid: number,
): { x: number; y: number } {
  const b = furnitureBox(instance, model)
  let ox = Math.round(b.x1 / grid) * grid - b.x1
  let oy = Math.round(b.y1 / grid) * grid - b.y1
  if (Math.abs(b.x1) < WALL_SNAP_DISTANCE) ox = -b.x1
  else if (Math.abs(room.length - b.x2) < WALL_SNAP_DISTANCE) ox = room.length - b.x2
  if (Math.abs(b.y1) < WALL_SNAP_DISTANCE) oy = -b.y1
  else if (Math.abs(room.width - b.y2) < WALL_SNAP_DISTANCE) oy = room.width - b.y2
  return { x: round1(instance.x + ox), y: round1(instance.y + oy) }
}

export interface PointSnapOptions {
  grid: number
  /** Points that attract the cursor first, such as the ends of other walls. */
  anchors?: Point[]
  /** Attraction radius of the anchors, in cm. */
  radius?: number
  /** Alt held: no snapping at all. */
  free?: boolean
}

/** Snaps a point to the nearest anchor within `radius`, else to the grid. */
export function snapPoint(p: Point, { grid, anchors = [], radius = 0, free = false }: PointSnapOptions): Point {
  if (free) return [round1(p[0]), round1(p[1])]
  let best: Point | null = null
  let bestDistance = radius
  for (const q of anchors) {
    const d = distance(q, p)
    if (d < bestDistance) {
      bestDistance = d
      best = q
    }
  }
  if (best) return [best[0], best[1]]
  return [round1(Math.round(p[0] / grid) * grid), round1(Math.round(p[1] / grid) * grid)]
}

/** Constrains `p` to a 45° direction from `origin`, with a length rounded to the grid (Shift while drawing). */
export function constrain45(origin: Point, p: Point, grid: number): Point {
  const step = Math.PI / 4
  const angle = Math.round(Math.atan2(p[1] - origin[1], p[0] - origin[0]) / step) * step
  const length = Math.round(distance(origin, p) / grid) * grid
  return [round1(origin[0] + Math.cos(angle) * length), round1(origin[1] + Math.sin(angle) * length)]
}

/** Rotation step of the handle in degrees: 15° by default, 90° with Shift, 1° with Alt. */
export function rotationStep({ shift = false, alt = false }: { shift?: boolean; alt?: boolean }): number {
  if (shift) return 90
  return alt ? 1 : 15
}

/**
 * Rotation in degrees that turns a piece of furniture centered on `center` so its back
 * (local -y, where the rotation handle sits) points at `pointer`, rounded to `step`.
 */
export function rotationTowards(center: { x: number; y: number }, pointer: Point, step: number): number {
  const degrees = (Math.atan2(pointer[1] - center.y, pointer[0] - center.x) * 180) / Math.PI + 90
  return normalizeDegrees(Math.round(degrees / step) * step)
}
