import { createId } from '@/lib/ids'
import { HALF_WALL_HEIGHT, type Wall, type WallType } from '../wall'
import { boundingBox, clamp, distance, round1, type Box, type Point, type Polygon } from './math'

/** Thickness of a wall drawn on the plan, in cm. */
const DEFAULT_THICKNESS = 10

/** A bulge pulled closer to the chord than this, in cm, makes the wall straight. */
const FLAT_BULGE = 3

/** Segments per radian of a curved wall, and their shortest length in cm (collisions ignore overlaps under half a cm). */
const SEGMENTS_PER_RADIAN = 14
const MIN_SEGMENTS = 8
const MIN_SEGMENT_LENGTH = 1

type Segment = Pick<Wall, 'a' | 'b'>
type CenterLine = Pick<Wall, 'type' | 'a' | 'b' | 'bulge'>
type Footprint = CenterLine & Pick<Wall, 'thickness'>

/** Length of the wall from end to end, in cm: the chord of a curved wall. */
export function wallLength(wall: Segment): number {
  return distance(wall.a, wall.b)
}

/** Height of the wall in cm: a full wall follows the ceiling of the room. */
export function wallHeight(wall: Pick<Wall, 'type' | 'height'>, roomHeight: number): number {
  return wall.type === 'full' ? roomHeight : wall.height
}

/** Unit vector across the wall, on the side a positive bulge curves to (on the right, going from a to b on the plan). */
function wallNormal({ a, b }: Segment): Point {
  const length = distance(a, b) || 1
  return [(a[1] - b[1]) / length, (b[0] - a[0]) / length]
}

/** The bulge that is drawn: none for a straight wall, and never more than the chord. */
export function effectiveBulge(wall: CenterLine): number {
  const length = wallLength(wall)
  return wall.type === 'curved' ? clamp(wall.bulge, -length, length) : 0
}

/** Default bulge of a curved wall of `length` cm: a quarter of its chord. */
const defaultBulge = (length: number) => Math.round(length / 4)

/** A new wall of the given type from `a` to `b`, with the default thickness and height. */
export function createWall(type: WallType, a: Point, b: Point, roomHeight: number): Wall {
  return withWallType({ id: createId('w'), type: 'full', a, b, thickness: DEFAULT_THICKNESS, height: roomHeight, bulge: 0 }, type, roomHeight)
}

/** The wall turned into another type, with the default height and bulge of that type. */
export function withWallType(wall: Wall, type: WallType, roomHeight: number): Wall {
  if (wall.type === type) return wall
  return {
    ...wall,
    type,
    height: type === 'half' ? HALF_WALL_HEIGHT : roomHeight,
    bulge: type === 'curved' ? wall.bulge || defaultBulge(wallLength(wall)) : 0,
  }
}

/** The wall with its end `b` moved along it so that it measures `length` cm. */
export function withWallLength(wall: Wall, length: number): Wall {
  const factor = length / (wallLength(wall) || 1)
  const along = (k: 0 | 1) => round1(wall.a[k] + (wall.b[k] - wall.a[k]) * factor)
  return { ...wall, b: [along(0), along(1)] }
}

/** The wall moved so that it starts at `start`. */
export function moveWallTo(wall: Wall, start: Point): Wall {
  const a: Point = [round1(start[0]), round1(start[1])]
  return { ...wall, a, b: [round1(wall.b[0] + a[0] - wall.a[0]), round1(wall.b[1] + a[1] - wall.a[1])] }
}

/** Middle of the wall's center line: the top of the arc of a curved wall. */
export function wallMiddle(wall: CenterLine): Point {
  const [nx, ny] = wallNormal(wall)
  const bulge = effectiveBulge(wall)
  return [(wall.a[0] + wall.b[0]) / 2 + nx * bulge, (wall.a[1] + wall.b[1]) / 2 + ny * bulge]
}

/** The bulge that brings the top of the arc level with `p`, rounded to a centimeter unless `free` (Alt held). */
export function bulgeTowards(wall: Segment, p: Point, free = false): number {
  const [nx, ny] = wallNormal(wall)
  const across = (p[0] - (wall.a[0] + wall.b[0]) / 2) * nx + (p[1] - (wall.a[1] + wall.b[1]) / 2) * ny
  if (Math.abs(across) < FLAT_BULGE) return 0
  const length = wallLength(wall)
  return clamp(free ? round1(across) : Math.round(across), -length, length)
}

/** Center line of the wall: its two ends, or an arc sampled from `a` to `b` for a curved wall. */
export function wallPoints(wall: CenterLine): Point[] {
  const { a, b } = wall
  const chord = wallLength(wall)
  const bulge = effectiveBulge(wall)
  if (Math.abs(bulge) < 0.5 || chord < 1) return [a, b]
  const [nx, ny] = wallNormal(wall)
  const radius = (chord ** 2 / 4 + bulge ** 2) / (2 * Math.abs(bulge))
  // The center sits on the axis of the chord, one radius back from the top of the arc.
  const toCenter = bulge - Math.sign(bulge) * radius
  const cx = (a[0] + b[0]) / 2 + nx * toCenter
  const cy = (a[1] + b[1]) / 2 + ny * toCenter
  const start = Math.atan2(a[1] - cy, a[0] - cx)
  const sweep = 4 * Math.atan((2 * bulge) / chord)
  const wanted = Math.max(MIN_SEGMENTS, Math.ceil(Math.abs(sweep) * SEGMENTS_PER_RADIAN))
  const count = Math.max(2, Math.min(wanted, Math.floor((radius * Math.abs(sweep)) / MIN_SEGMENT_LENGTH)))
  const inner = Array.from({ length: count - 1 }, (_, k): Point => {
    const angle = start - (sweep * (k + 1)) / count
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
  })
  return [a, ...inner, b]
}

/** The two long sides of the wall, each with one point per point of its center line, from `a` to `b`. */
export interface WallSides {
  /** On the right going from `a` to `b` on the plan: the side of a positive bulge. */
  right: Point[]
  left: Point[]
}

/** The sides of the wall, half its thickness away from its center line, with mitered joints along an arc. */
export function wallSides(wall: Footprint): WallSides {
  const points = wallPoints(wall)
  const half = wall.thickness / 2
  const normals = points.slice(1).map((p, k) => wallNormal({ a: points[k], b: p }))
  const offsets = points.map((_, k): Point => {
    const before = normals[Math.max(0, k - 1)]
    const after = normals[Math.min(normals.length - 1, k)]
    // The miter is the bisector of the two normals, longer than them so that the thickness stays constant.
    const scale = half / ((1 + before[0] * after[0] + before[1] * after[1]) / 2)
    return [((before[0] + after[0]) / 2) * scale, ((before[1] + after[1]) / 2) * scale]
  })
  return {
    right: points.map(([x, y], k) => [x + offsets[k][0], y + offsets[k][1]]),
    left: points.map(([x, y], k) => [x - offsets[k][0], y - offsets[k][1]]),
  }
}

/** Outline of the wall on the plan, as one polygon (for drawing). */
export function wallOutline(wall: Footprint): Polygon {
  const { right, left } = wallSides(wall)
  return [...right, ...left.toReversed()]
}

/** The wall as four-sided segments, one per segment of its center line (for collisions). */
export function wallQuads(wall: Footprint): Polygon[] {
  const { right, left } = wallSides(wall)
  return right.slice(1).map((p, k) => [right[k], p, left[k + 1], left[k]])
}

/** Axis-aligned bounding box of the wall. */
export function wallBox(wall: Footprint): Box {
  return boundingBox(wallOutline(wall))
}

/** The ends of the walls, which attract the ends of the others; `except` leaves out the wall being moved. */
export function wallEnds(walls: readonly Wall[], except?: string): Point[] {
  return walls.filter((w) => w.id !== except).flatMap((w) => [w.a, w.b])
}
