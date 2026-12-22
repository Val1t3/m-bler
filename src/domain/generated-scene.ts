import { FALLBACK_COLOR, safeColor } from '@/lib/color'
import { createId } from '@/lib/ids'
import { CATEGORIES, emptyScene } from './catalog'
import { FURNITURE_LIMITS, FurnitureModelSchema, type FurnitureModel } from './furniture-model'
import { furnitureBox } from './geometry/furniture'
import { clamp, round1 } from './geometry/math'
import type { Instance } from './instance'
import { OPENING_LIMITS, type Opening, type RoomSide } from './opening'
import { measurementId, type Dimension, type GeneratedRoom, type Measurement } from './photo-room'
import type { Room } from './room'
import type { Scene } from './scene'
import { HALF_WALL_HEIGHT, WALL_LIMITS, type Wall } from './wall'

type GeneratedFurniture = GeneratedRoom['furniture'][number]
type GeneratedOpening = GeneratedRoom['windows'][number] | GeneratedRoom['doors'][number]
type RoomWall = GeneratedOpening['wall']
type RoomDimensions = Pick<Room, 'name' | 'height'> & { length: number; width: number }

/** The value the user measured for an item, if any. */
type Measured = (key: string, dimension: Dimension) => number | undefined

/**
 * The sides of the room run clockwise, so the bottom and the left ones start from the far end
 * of what Claude measures from (the left end or the top end of a wall).
 */
const SIDES: Readonly<Record<RoomWall, { host: RoomSide; reversed: boolean }>> = {
  top: { host: 'e0', reversed: false },
  right: { host: 'e1', reversed: false },
  bottom: { host: 'e2', reversed: true },
  left: { host: 'e3', reversed: true },
}

const within = (value: number, { min, max }: { min: number; max: number }) => round1(clamp(value, min, max))

/** Keeps a coordinate far enough from both walls; a piece larger than the room is centered. */
const keepInside = (center: number, half: number, length: number) => (half * 2 > length ? length / 2 : clamp(center, half, length - half))

function toModel(piece: GeneratedFurniture, measured: Measured): FurnitureModel {
  const size = (dimension: 'width' | 'depth' | 'height') =>
    within(measured(piece.key, dimension) ?? piece[dimension], FURNITURE_LIMITS.size)
  const [width, depth] = [size('width'), size('depth')]
  const color = safeColor(piece.color)
  return FurnitureModelSchema.parse({
    id: createId('m'),
    name: piece.name.trim() || 'Furniture',
    category: piece.category,
    shape: piece.shape,
    size: [width, depth, size('height')],
    ...(piece.seatDepth !== undefined && {
      seatDepth: clamp(piece.seatDepth, FURNITURE_LIMITS.seatDepth.min, Math.max(FURNITURE_LIMITS.seatDepth.min, Math.min(width, depth))),
    }),
    returnSide: piece.returnSide,
    color: color === FALLBACK_COLOR ? CATEGORIES[piece.category].color : color,
  })
}

/** A copy of a piece, moved inside the room if it goes past a wall. */
function toInstance(placement: GeneratedFurniture['placements'][number], model: FurnitureModel, room: RoomDimensions): Instance {
  const box = furnitureBox(placement, model)
  return {
    id: createId('i'),
    modelId: model.id,
    x: round1(keepInside(placement.x, (box.x2 - box.x1) / 2, room.length)),
    y: round1(keepInside(placement.y, (box.y2 - box.y1) / 2, room.width)),
    rotation: placement.rotation,
  }
}

/** What a window and a door share. An estimated height is lowered under the ceiling; a measured one is kept, and reported if it is too high. */
function openingBase(opening: GeneratedOpening, sill: number, measured: Measured, room: RoomDimensions) {
  const { host, reversed } = SIDES[opening.wall]
  const wallLength = host === 'e0' || host === 'e2' ? room.length : room.width
  return {
    id: createId('o'),
    host,
    position: round1(reversed ? wallLength - opening.offset : opening.offset),
    width: within(measured(opening.key, 'width') ?? opening.width, OPENING_LIMITS.width),
    height: within(measured(opening.key, 'height') ?? Math.min(opening.height, room.height - sill), OPENING_LIMITS.height),
  }
}

function toWindow(window: GeneratedRoom['windows'][number], measured: Measured, room: RoomDimensions): Opening {
  const sill = within(measured(window.key, 'sill') ?? window.sill, OPENING_LIMITS.sill)
  return { ...openingBase(window, sill, measured, room), type: 'window', sill }
}

function toDoor(door: GeneratedRoom['doors'][number], measured: Measured, room: RoomDimensions): Opening {
  const hingeAtStart = (door.hinge === 'near') !== SIDES[door.wall].reversed
  return {
    ...openingBase(door, 0, measured, room),
    type: 'door',
    sill: 0,
    hinge: hingeAtStart ? 'start' : 'end',
    // Going clockwise around the room, its inside is on the right.
    swing: door.opensInward ? 'right' : 'left',
  }
}

const toWall = ({ x1, y1, x2, y2, thickness, type }: GeneratedRoom['walls'][number]): Wall => ({
  id: createId('w'),
  type,
  a: [round1(x1), round1(y1)],
  b: [round1(x2), round1(y2)],
  thickness: within(thickness, WALL_LIMITS.thickness),
  height: HALF_WALL_HEIGHT,
  bulge: 0,
})

/**
 * The scene of a room generated from photos. The dimensions of the room and the measurements
 * are the user's: they replace whatever Claude answered. The scene is not valid yet (a wall may
 * leave the room, a window its wall): it enters the store through `importScene`, whose parser
 * (`parseScene`) repairs these.
 */
export function generatedScene(room: RoomDimensions, generated: GeneratedRoom, measurements: readonly Measurement[]): Scene {
  const values = new Map(measurements.map((m) => [measurementId(m), m.value]))
  const measured: Measured = (itemKey, dimension) => values.get(measurementId({ itemKey, dimension }))
  const scene = emptyScene(room)
  const furniture = generated.furniture.map((piece) => ({ piece, model: toModel(piece, measured) }))
  return {
    ...scene,
    room: {
      ...scene.room,
      walls: generated.walls.map(toWall),
      openings: [...generated.windows.map((w) => toWindow(w, measured, room)), ...generated.doors.map((d) => toDoor(d, measured, room))],
    },
    models: furniture.map(({ model }) => model),
    layouts: scene.layouts.map((layout) => ({
      ...layout,
      instances: furniture.flatMap(({ piece, model }) => piece.placements.map((p) => toInstance(p, model, room))),
    })),
  }
}
