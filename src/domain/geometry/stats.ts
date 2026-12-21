import type { FurnitureModel } from '../furniture-model'
import type { Instance } from '../instance'
import { footprintArea } from './furniture'
import type { Box } from './math'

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
