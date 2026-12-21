import type { FurnitureModel } from '../furniture-model'
import type { Instance } from '../instance'
import { footprintArea } from './furniture'
import type { Box, Point } from './math'

/** Floor area of the room, in cm². */
export function floorArea(room: { length: number; width: number }): number {
  return room.length * room.width
}

/** Volume of the room, in cm³. */
export function roomVolume(room: { length: number; width: number }, height: number): number {
  return room.length * room.width * height
}

/** Floor area not covered by furniture, in cm² (never negative). */
export function freeFloorArea(
  room: { length: number; width: number },
  instances: readonly Instance[],
  models: readonly FurnitureModel[],
): number {
  const byId = new Map(models.map((m) => [m.id, m]))
  const covered = instances.reduce((sum, i) => {
    const m = byId.get(i.modelId)
    return m ? sum + footprintArea(m) : sum
  }, 0)
  return Math.max(0, floorArea(room) - covered)
}

/** Distance from the furniture's bounding box to each wall of the room, in cm. */
export function wallClearances(
  box: Box,
  room: { length: number; width: number },
): { left: number; right: number; top: number; bottom: number } {
  return { left: box.x1, right: room.length - box.x2, top: box.y1, bottom: room.width - box.y2 }
}

/** Below this clearance (cm), the plan and the inspector flag the gap as tight. */
export const TIGHT_CLEARANCE = 60

/** A dimension line from a piece of furniture to a wall of the room, in cm. */
export interface Clearance {
  from: Point
  to: Point
  /** Length of the gap, in cm. */
  value: number
  /** Below TIGHT_CLEARANCE: the plan shows it in the warning color. */
  tight: boolean
}

/**
 * Dimension lines from the middle of each side of the furniture's bounding box to the
 * facing wall of the room. Gaps under 1 cm (furniture against the wall) are left out.
 */
export function clearanceLines(box: Box, room: { length: number; width: number }): Clearance[] {
  const cx = (box.x1 + box.x2) / 2
  const cy = (box.y1 + box.y2) / 2
  const gaps = wallClearances(box, room)
  const lines: [Point, Point, number][] = [
    [[0, cy], [box.x1, cy], gaps.left],
    [[box.x2, cy], [room.length, cy], gaps.right],
    [[cx, 0], [cx, box.y1], gaps.top],
    [[cx, box.y2], [cx, room.width], gaps.bottom],
  ]
  return lines
    .filter(([, , value]) => value >= 1)
    .map(([from, to, value]) => ({ from, to, value, tight: value < TIGHT_CLEARANCE }))
}
