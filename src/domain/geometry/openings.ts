import { isRoomSide } from '../opening'
import { roomSize, type Room } from '../room'
import { clamp, distance } from './math'

/**
 * Length in cm of the wall that hosts a window: a side of the room (`e0`/`e2` run along x,
 * `e1`/`e3` along y) or an interior full wall. Undefined if there is no such wall.
 */
export function hostLength(room: Pick<Room, 'outline' | 'walls'>, host: string): number | undefined {
  if (isRoomSide(host)) {
    const { length, width } = roomSize(room)
    return host === 'e0' || host === 'e2' ? length : width
  }
  const wall = room.walls.find((w) => w.id === host && w.type === 'full')
  return wall && distance(wall.a, wall.b)
}

/** True if the window lies entirely within a host wall of `length` cm. */
export function openingFits(opening: { position: number; width: number }, length: number): boolean {
  // Tolerance for the float error of fitOpening on a diagonal wall.
  const epsilon = 1e-6
  const half = opening.width / 2
  return opening.position - half >= -epsilon && opening.position + half <= length + epsilon
}

/** The window narrowed to the wall if needed, then moved so it lies entirely within a host wall of `length` cm. */
export function fitOpening<T extends { position: number; width: number }>(opening: T, length: number): T {
  const width = Math.min(opening.width, length)
  const half = width / 2
  return { ...opening, width, position: clamp(opening.position, half, length - half) }
}
