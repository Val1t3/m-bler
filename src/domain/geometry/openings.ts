import { createId } from '@/lib/ids'
import { MIN_OPENING_WIDTH, OPENING_DEFAULTS, OPENING_LIMITS, ROOM_SIDES, isRoomSide, type Door, type Opening, type OpeningType } from '../opening'
import { OUTER_WALL_THICKNESS, type Room } from '../room'
import { clamp, distance, round1, type Point, type Polygon } from './math'

/** A wall that can hold windows and doors, as a segment on the plan, in cm. */
export interface HostSegment {
  a: Point
  b: Point
  length: number
  /** Unit vector from `a` to `b`. */
  direction: Point
  /**
   * Where the two faces of the wall stand across the segment, in cm, positive on the right
   * going from `a` to `b` on the plan: the inside of the room, for its sides.
   */
  faces: readonly [from: number, to: number]
}

/** What a window or a door is measured by along its wall. */
type Span = Pick<Opening, 'position' | 'width'>

/** The two ends of an opening along its wall, `start` being the closest to the start of the wall. */
export const OPENING_ENDS = ['start', 'end'] as const
export type OpeningEnd = (typeof OPENING_ENDS)[number]

/** Wall left around a new opening on a short wall, and between an opening and its copy, in cm. */
const SPACING = 20

/** Rounding slack when openings are compared with each other or with the ceiling, in cm. */
const TOLERANCE = 0.01

/**
 * The wall that hosts an opening: a side of the room (`e0`/`e2` run along x, `e1`/`e3` along y)
 * or an interior full wall. Undefined if there is no such wall.
 */
export function hostSegment(room: Pick<Room, 'outline' | 'walls'>, host: string): HostSegment | undefined {
  const build = (a: Point, b: Point, faces: HostSegment['faces']): HostSegment => {
    const length = distance(a, b)
    return { a, b, length, direction: [(b[0] - a[0]) / (length || 1), (b[1] - a[1]) / (length || 1)], faces }
  }
  if (isRoomSide(host)) {
    const k = ROOM_SIDES.indexOf(host)
    return build(room.outline[k], room.outline[(k + 1) % room.outline.length], [-OUTER_WALL_THICKNESS, 0])
  }
  const wall = room.walls.find((w) => w.id === host && w.type === 'full')
  return wall && build(wall.a, wall.b, [-wall.thickness / 2, wall.thickness / 2])
}

/** Length in cm of the wall that hosts an opening. Undefined if there is no such wall. */
export function hostLength(room: Pick<Room, 'outline' | 'walls'>, host: string): number | undefined {
  return hostSegment(room, host)?.length
}

/** The plan point `along` cm from the start of the wall and `across` cm to its right. */
export function hostPoint({ a, direction: [ux, uy] }: HostSegment, along: number, across: number): Point {
  return [a[0] + ux * along - uy * across, a[1] + uy * along + ux * across]
}

/** Distance from the start of the wall to the projection of `p` on it, in cm; outside 0–length past its ends. */
export function positionAlong({ a, direction: [ux, uy] }: HostSegment, p: Point): number {
  return (p[0] - a[0]) * ux + (p[1] - a[1]) * uy
}

/** True if the opening lies entirely within a host wall of `length` cm. */
export function openingFits(opening: Span, length: number): boolean {
  // Tolerance for the float error of fitOpening on a diagonal wall.
  const epsilon = 1e-6
  const half = opening.width / 2
  return opening.position - half >= -epsilon && opening.position + half <= length + epsilon
}

/** The opening narrowed to the wall if needed, then moved so it lies entirely within a host wall of `length` cm. */
export function fitOpening<T extends Span>(opening: T, length: number): T {
  const width = Math.min(opening.width, length)
  const half = width / 2
  return { ...opening, width, position: clamp(opening.position, half, length - half) }
}

/** Centers are kept to a tenth of a millimeter: half of a width rounded to a millimeter stays exact. */
export const roundCenter = (position: number) => Math.round(position * 100) / 100

const snap = (value: number, grid: number | undefined) => (grid ? Math.round(value / grid) * grid : round1(value))

/** The opening slid along its wall so that its center aims at `position`; its start goes to the grid, if one is given. */
export function slideOpening<T extends Span>(opening: T, length: number, position: number, grid?: number): T {
  const half = opening.width / 2
  return fitOpening({ ...opening, position: roundCenter(snap(position - half, grid) + half) }, length)
}

/** The opening with one end dragged to `at` along its wall, on the grid if one is given; the other end stays where it is. */
export function resizeOpening<T extends Span>(opening: T, length: number, end: OpeningEnd, at: number, grid?: number): T {
  const { min, max } = OPENING_LIMITS.width
  const sign = end === 'end' ? 1 : -1
  const fixed = opening.position - (sign * opening.width) / 2
  const available = end === 'end' ? length - fixed : fixed
  const wanted = clamp((snap(at, grid) - fixed) * sign, min, Math.min(max, available))
  // Rounded down, so that the opening never gets past the end of the wall.
  const width = Math.max(min, Math.floor((wanted + 1e-6) * 10) / 10)
  return fitOpening({ ...opening, width, position: roundCenter(fixed + (sign * width) / 2) }, length)
}

/** The wall closest to a point of the plan that can hold an opening. */
export interface NearestHost {
  host: string
  /** Point of the wall closest to the pointer, in cm from its start. */
  position: number
}

/** The wall to set an opening in for a pointer at `p`: the closest one within `reach` cm of its body, if any. */
export function nearestHost(room: Pick<Room, 'outline' | 'walls'>, p: Point, reach: number): NearestHost | undefined {
  let best: NearestHost | undefined
  let bestDistance = reach
  for (const host of [...ROOM_SIDES, ...room.walls.map((w) => w.id)]) {
    const segment = hostSegment(room, host)
    if (!segment || segment.length < MIN_OPENING_WIDTH) continue
    const along = positionAlong(segment, p)
    const [ux, uy] = segment.direction
    const across = (p[1] - segment.a[1]) * ux - (p[0] - segment.a[0]) * uy
    const [from, to] = segment.faces
    const away = Math.hypot(Math.max(0, -along, along - segment.length), Math.max(0, from - across, across - to))
    if (away < bestDistance) {
      bestDistance = away
      best = { host, position: clamp(along, 0, segment.length) }
    }
  }
  return best
}

/**
 * A new window (or door, hinged at its start and opening to the right) centered on `position`
 * along the wall `host`, on the grid if one is given; smaller than usual if the wall is too short
 * or the ceiling too low. Undefined if the wall cannot hold one.
 */
export function createOpening(
  room: Pick<Room, 'outline' | 'walls' | 'height'>,
  host: string,
  position: number,
  { type = 'window', grid }: { type?: OpeningType; grid?: number } = {},
): Opening | undefined {
  const length = hostLength(room, host)
  if (length === undefined || length < MIN_OPENING_WIDTH) return undefined
  const size = OPENING_DEFAULTS[type]
  const width = Math.min(size.width, Math.max(MIN_OPENING_WIDTH, Math.floor(length - SPACING)))
  // Rounded down to a millimeter, so that it stays under the ceiling.
  const height = Math.min(size.height, Math.floor((room.height - size.sill) * 10 + 1e-6) / 10)
  const base = { id: createId('o'), host, position, width, height }
  const opening: Opening =
    type === 'door' ? { ...base, type, sill: OPENING_DEFAULTS.door.sill, hinge: 'start', swing: 'right' } : { ...base, type, sill: OPENING_DEFAULTS.window.sill }
  return slideOpening(opening, length, position, grid)
}

/** Why a window or a door cannot be built as it is: it goes above the ceiling, or overlaps another one of its wall. */
export type OpeningProblem = 'above-ceiling' | 'overlap'

const overlaps = (a: Span, b: Span): boolean => Math.abs(a.position - b.position) < (a.width + b.width) / 2 - TOLERANCE

/** The problem of a window or a door, in the room or about to be added to it, if any. */
export function openingProblem(opening: Opening, room: Pick<Room, 'height' | 'openings'>): OpeningProblem | undefined {
  // Only full walls hold openings, and they all follow the ceiling.
  if (opening.sill + opening.height > room.height + TOLERANCE) return 'above-ceiling'
  if (room.openings.some((o) => o.id !== opening.id && o.host === opening.host && overlaps(o, opening))) return 'overlap'
  return undefined
}

/**
 * Center of a copy of the opening on the same wall: in the closest free space, some distance away
 * from the other openings or else right against one of them. Undefined if there is none.
 */
export function freePositionBeside(opening: Opening, room: Pick<Room, 'outline' | 'walls' | 'openings'>): number | undefined {
  const length = hostLength(room, opening.host)
  if (length === undefined) return undefined
  const neighbors = room.openings.filter((o) => o.host === opening.host)
  const isFree = (position: number) => {
    const copy = { position, width: opening.width }
    return openingFits(copy, length) && !neighbors.some((o) => overlaps(o, copy))
  }
  const away = (position: number) => Math.abs(position - opening.position)
  for (const gap of [SPACING, 0]) {
    const position = neighbors
      .flatMap((o) => [1, -1].map((side) => o.position + side * ((o.width + opening.width) / 2 + gap)))
      .filter(isFree)
      .toSorted((p, q) => away(p) - away(q))[0]
    if (position !== undefined) return position
  }
  return undefined
}

/** The opening seen from above, across the thickness of its wall. */
export function openingOutline({ position, width }: Span, segment: HostSegment): Polygon {
  const [start, end] = [position - width / 2, position + width / 2]
  const [from, to] = segment.faces
  return [hostPoint(segment, start, from), hostPoint(segment, end, from), hostPoint(segment, end, to), hostPoint(segment, start, to)]
}

/** The two ends of the window or door, in the middle of the thickness of its wall: the line of the glass. */
export function openingEnds({ position, width }: Span, segment: HostSegment): Record<OpeningEnd, Point> {
  const middle = (segment.faces[0] + segment.faces[1]) / 2
  return { start: hostPoint(segment, position - width / 2, middle), end: hostPoint(segment, position + width / 2, middle) }
}

/** Chords that stand for the quarter circle a door sweeps: at most 2 mm off for the widest usual doors. */
const SWEEP_STEPS = 16

/** A door leaf on the plan, open at a right angle. */
export interface DoorSwing {
  /** On the face of the wall the door opens to. */
  hinge: Point
  /** The free edge of the open leaf. */
  tip: Point
  /** The floor the leaf sweeps, as a convex polygon: the hinge, then the arc from the tip of the open leaf to its closed position. */
  sweep: Polygon
}

/** How a door opens: its leaf, as wide as the door, turns around its hinges on the side it swings to. */
export function doorSwing({ position, width, hinge, swing }: Omit<Door, 'id' | 'type' | 'host'>, segment: HostSegment): DoorSwing {
  // From the hinges, the closed leaf goes `along` the wall, the open one `across` it.
  const along = hinge === 'start' ? 1 : -1
  const across = swing === 'right' ? 1 : -1
  const face = segment.faces[swing === 'right' ? 1 : 0]
  const leafEnd = (angle: number) =>
    hostPoint(segment, position + along * (width * Math.cos(angle) - width / 2), face + across * width * Math.sin(angle))
  const arc = Array.from({ length: SWEEP_STEPS + 1 }, (_, k) => leafEnd((Math.PI / 2) * (1 - k / SWEEP_STEPS)))
  const pivot = hostPoint(segment, position - (along * width) / 2, face)
  return { hinge: pivot, tip: arc[0], sweep: [pivot, ...arc] }
}

/** The floor of the room that a door sweeps. Undefined for a door that opens out of the room. */
export function doorClearance(door: Door, room: Pick<Room, 'outline' | 'walls'>): Polygon | undefined {
  if (isRoomSide(door.host) && door.swing === 'left') return undefined
  const segment = hostSegment(room, door.host)
  return segment && doorSwing(door, segment).sweep
}

/** The side of the plan a vector points to: the closest of the four. */
export function planSide([x, y]: Point): 'top' | 'right' | 'bottom' | 'left' {
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? 'right' : 'left'
  return y > 0 ? 'bottom' : 'top'
}

/** An arrow key slides an opening only if it points within 67.5° of the direction of its wall; this is the cosine. */
const MIN_ALIGNMENT = Math.cos((67.5 * Math.PI) / 180)

/**
 * Which way a move by `dx, dy` on the plan slides an opening along its wall: 1 towards the end
 * of the wall, -1 towards its start, 0 if the move goes across the wall.
 */
export function slideDirection({ direction: [ux, uy] }: HostSegment, dx: number, dy: number): -1 | 0 | 1 {
  const alignment = (dx * ux + dy * uy) / (Math.hypot(dx, dy) || 1)
  if (Math.abs(alignment) < MIN_ALIGNMENT) return 0
  return alignment > 0 ? 1 : -1
}
