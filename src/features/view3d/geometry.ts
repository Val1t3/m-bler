import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { FurnitureModel } from '@/domain/furniture-model'
import { seatDepthOf } from '@/domain/geometry/furniture'
import { clamp, distance, type Point } from '@/domain/geometry/math'
import { wallHeight, wallSides } from '@/domain/geometry/walls'
import { ROOM_SIDES, type RoomSide } from '@/domain/opening'
import { OUTER_WALL_THICKNESS, rectangleOutline } from '@/domain/room'
import type { Wall } from '@/domain/wall'

/*
 * Pure three.js builders of the 3D view: scene data in (centimeters, degrees), geometry
 * out (meters, radians). They need no WebGL, so they are unit-tested. This is also the only
 * place that converts plan coordinates to 3D ones: x stays x, the plan's y becomes z, and
 * the 3D y is the height.
 */

/** 1 three.js unit = 1 meter; the store uses centimeters. */
export const CM = 0.01
const DEG_TO_RAD = Math.PI / 180

/** Height left of an outer wall that would hide the room from the camera, in cm. */
export const CUT_WALL_HEIGHT = 12

/** Thickness of the backrest of a corner sofa, in cm, unless its seat is too shallow for it. */
const MAX_BACKREST = 22

type Triple = [x: number, y: number, z: number]

/** A plan point (cm), at `height` cm above the floor, in 3D coordinates. */
export function toScene(x: number, y: number, height = 0): Triple {
  return [x * CM, height * CM, y * CM]
}

/** A clockwise turn on the plan, in degrees, as a turn around the 3D vertical axis. */
export function toSceneRotation(degrees: number): Triple {
  return [0, -degrees * DEG_TO_RAD, 0]
}

/** A block between two plan points, from `bottom` to `top` cm above the floor. */
function block([x1, y1]: Point, [x2, y2]: Point, bottom: number, top: number): BoxGeometry {
  const geometry = new BoxGeometry(...toScene(Math.abs(x2 - x1), Math.abs(y2 - y1), top - bottom))
  geometry.translate(...toScene((x1 + x2) / 2, (y1 + y2) / 2, (bottom + top) / 2))
  return geometry
}

/** Corner sofa: an L-shaped seat at half height, and a full-height backrest along the rear and the return. */
function cornerSofaGeometry(model: Pick<FurnitureModel, 'size' | 'seatDepth' | 'returnSide'>): BufferGeometry {
  const [w, d, h] = model.size
  const seat = seatDepthOf(model)
  const back = Math.min(MAX_BACKREST, seat / 3)
  const side = model.returnSide === 'left' ? -1 : 1
  const blocks: [Point, Point, number][] = [
    [[-w / 2, -d / 2 + back], [w / 2 - seat, -d / 2 + seat], h / 2],
    [[w / 2 - seat, -d / 2 + back], [w / 2 - back, d / 2], h / 2],
    [[-w / 2, -d / 2], [w / 2, -d / 2 + back], h],
    [[w / 2 - back, -d / 2 + back], [w / 2, d / 2], h],
  ]
  const parts = blocks
    // A sofa as wide as its seat is deep has no seat beside the return.
    .filter(([a, b]) => b[0] > a[0])
    .map(([a, b, top]) => block([a[0] * side, a[1]], [b[0] * side, b[1]], 0, top))
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return geometry
}

/** The body of a piece of furniture, in meters: centered on its x/y, standing on the floor. */
export function furnitureGeometry(model: Pick<FurnitureModel, 'size' | 'shape' | 'seatDepth' | 'returnSide'>): BufferGeometry {
  const [w, d, h] = model.size
  if (model.shape === 'angle') return cornerSofaGeometry(model)
  if (model.shape === 'box') return block([-w / 2, -d / 2], [w / 2, d / 2], 0, h)
  const geometry = new CylinderGeometry(0.5, 0.5, 1, 40)
  geometry.scale(...toScene(w, d, h))
  geometry.translate(...toScene(0, 0, h / 2))
  return geometry
}

/** One of the four outer walls: its inner edge on the plan, in cm, and the direction it faces outwards. */
export interface OuterWall {
  id: RoomSide
  a: Point
  b: Point
  /** Unit vector on the plan, pointing out of the room. */
  normal: Point
}

/** The outer walls of a room, from its clockwise outline. */
export function outerWalls(outline: readonly Point[]): OuterWall[] {
  return ROOM_SIDES.map((id, k) => {
    const a = outline[k]
    const b = outline[(k + 1) % outline.length]
    const length = distance(a, b)
    return { id, a, b, normal: [(b[1] - a[1]) / length, (a[0] - b[0]) / length] }
  })
}

/**
 * An outer wall, in meters and in room coordinates, `height` cm high. It stands outside the
 * room; the top and bottom walls also fill the corners, so that no two walls overlap.
 */
export function outerWallGeometry({ id, a, b, normal }: OuterWall, height: number): BufferGeometry {
  const t = OUTER_WALL_THICKNESS
  const corner = id === 'e0' || id === 'e2' ? t : 0
  // The direction from a to b is the outward normal turned a quarter clockwise on the plan.
  const [ux, uy] = [-normal[1], normal[0]]
  return block(
    [a[0] - ux * corner, a[1] - uy * corner],
    [b[0] + ux * corner + normal[0] * t, b[1] + uy * corner + normal[1] * t],
    0,
    height,
  )
}

/**
 * An interior wall, in meters and in room coordinates, standing on the floor: its two long
 * sides (faceted along an arc), its top and its two ends. The bottom is never seen.
 */
export function interiorWallGeometry(wall: Wall, roomHeight: number): BufferGeometry {
  const { right, left } = wallSides(wall)
  const height = wallHeight(wall, roomHeight)
  const positions: number[] = []
  /** Four corners, counterclockwise as seen from outside, as two triangles. */
  const quad = (a: Triple, b: Triple, c: Triple, d: Triple) => positions.push(...a, ...b, ...c, ...a, ...c, ...d)
  /** The vertical face standing between two plan points, seen from the side where `from` is on the left. */
  const face = (from: Point, to: Point) => quad(toScene(...from), toScene(...to), toScene(...to, height), toScene(...from, height))

  const last = right.length - 1
  for (let k = 0; k < last; k++) {
    face(right[k], right[k + 1])
    face(left[k + 1], left[k])
    quad(toScene(...right[k], height), toScene(...right[k + 1], height), toScene(...left[k + 1], height), toScene(...left[k], height))
  }
  face(left[0], right[0])
  face(right[last], left[last])

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/**
 * True if a wall stands between the camera and the room: it is then drawn cut down to
 * CUT_WALL_HEIGHT, as in build mode. `view` is the direction the camera looks in.
 */
export function hidesRoom(normal: Point, view: { x: number; z: number }): boolean {
  const length = Math.hypot(view.x, view.z)
  return length > 0 && -(normal[0] * view.x + normal[1] * view.z) / length > 0.25
}

/** Vertical field of view of the camera, in degrees. */
export const CAMERA_FOV = 45

/** Limits of the camera: distance to its target in meters, angle from the vertical in radians. */
export const CAMERA_LIMITS = { distance: { min: 1, max: 120 }, polar: { min: 0.12, max: 1.5 } } as const

/** Default direction of the camera around the room, in radians: turn around the vertical, then angle from it. */
const DEFAULT_AZIMUTH = 0.95
const DEFAULT_POLAR = 0.9

/** Share of the view, from its center to its edges, that the floor and the uncut walls may fill. */
const FIT_MARGIN = 0.92

/**
 * The default camera of a room, given in cm, in meters: from above one of its corners, far
 * enough to see its floor and its uncut walls, within CAMERA_LIMITS. `aspect` is the view's width over its height.
 */
export function fitCamera(room: { length: number; width: number; height: number }, aspect: number): { position: Vector3; target: Vector3 } {
  const target = new Vector3(...toScene(room.length / 2, room.width / 2, 30))
  const direction = new Vector3(
    Math.sin(DEFAULT_POLAR) * Math.cos(DEFAULT_AZIMUTH),
    Math.cos(DEFAULT_POLAR),
    Math.sin(DEFAULT_POLAR) * Math.sin(DEFAULT_AZIMUTH),
  )
  const right = new Vector3(0, 1, 0).cross(direction).normalize()
  const up = direction.clone().cross(right)
  const tanY = Math.tan((CAMERA_FOV / 2) * DEG_TO_RAD) * FIT_MARGIN
  const tanX = tanY * aspect
  const outline = rectangleOutline(room.length, room.width)
  const view = direction.clone().negate()
  const uncutWalls = outerWalls(outline).filter((wall) => !hidesRoom(wall.normal, view))
  const corners = [
    ...outline.map(([x, y]) => toScene(x, y)),
    ...uncutWalls.flatMap(({ a, b }) => [a, b]).map(([x, y]) => toScene(x, y, room.height)),
  ]
  // Distance from which each corner is inside the view: the ones near the camera need more.
  const cornerDistances = corners.map((point) => {
    const corner = new Vector3(...point).sub(target)
    return corner.dot(direction) + Math.max(Math.abs(corner.dot(right)) / tanX, Math.abs(corner.dot(up)) / tanY)
  })
  const side = Math.max(room.length, room.width) * CM
  // Leaves some air around the room when its corners would allow a closer view.
  const comfortable = (side * 1.45 + 1.8) / Math.min(1, aspect)
  const distanceToTarget = clamp(Math.max(comfortable, ...cornerDistances), CAMERA_LIMITS.distance.min, CAMERA_LIMITS.distance.max)
  return { position: direction.multiplyScalar(distanceToTarget).add(target), target }
}
