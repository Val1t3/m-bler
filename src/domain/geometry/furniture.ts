import type { FurnitureModel } from '../furniture-model'
import type { Instance } from '../instance'
import { boundingBox, clamp, toWorld, type Box, type Point, type Polygon } from './math'

type Placement = Pick<Instance, 'x' | 'y' | 'rotation'>
type Footprint = Pick<FurnitureModel, 'size' | 'shape' | 'seatDepth' | 'returnSide'>

const rectangle = (x1: number, y1: number, x2: number, y2: number): Point[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
]

/** Seat depth of a corner sofa, kept between 10 cm and its smaller floor dimension. */
export function seatDepthOf(model: Pick<FurnitureModel, 'size' | 'seatDepth'>): number {
  const [w, d] = model.size
  return clamp(model.seatDepth || 90, 10, Math.max(10, Math.min(w, d)))
}

/**
 * Seat depth given to a piece that becomes a corner sofa: 90 cm, or half its smaller floor
 * dimension if that is less, so that the L stays valid; 90 cm while the size is unknown.
 */
export function defaultSeatDepth(size: readonly number[]): number {
  const [w = Number.NaN, d = Number.NaN] = size
  const smaller = Math.min(w, d)
  // A size still being typed (NaN) keeps the standard 90 cm.
  return Number.isFinite(smaller) ? Math.max(10, Math.min(90, Math.round(smaller / 2))) : 90
}

/**
 * The corner sofa as two rectangles in local coordinates (centered, before rotation):
 * the back along the rear (local -y), and the return on the right or left side.
 */
export function lShapeRects(model: Footprint): Point[][] {
  const [w, d] = model.size
  const a = seatDepthOf(model)
  const back = rectangle(-w / 2, -d / 2, w / 2, -d / 2 + a)
  const ret =
    model.returnSide === 'left' ? rectangle(-w / 2, -d / 2 + a, -w / 2 + a, d / 2) : rectangle(w / 2 - a, -d / 2 + a, w / 2, d / 2)
  return [back, ret]
}

/** Outline of the corner sofa in local coordinates, as one 6-point polygon (for drawing). */
export function lShapeOutline(model: Footprint): Point[] {
  const [w, d] = model.size
  const a = seatDepthOf(model)
  const f = model.returnSide === 'left' ? -1 : 1
  const points: Point[] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [w / 2 - a, d / 2],
    [w / 2 - a, -d / 2 + a],
    [-w / 2, -d / 2 + a],
  ]
  return points.map(([x, y]) => [x * f, y])
}

/**
 * The front edge in local coordinates (centered, before rotation), as segments drawn
 * `inset` cm inside the outline and 4 cm short of its ends: the side of the depth axis for
 * a box, the inner corner of the L (seat front and return front) for a corner sofa, none
 * for a cylinder, which has no front.
 */
export function frontEdges(model: Footprint, inset: number): [Point, Point][] {
  const [w, d] = model.size
  if (model.shape === 'cylinder') return []
  if (model.shape === 'box') return [[[-w / 2 + 4, d / 2 - inset], [w / 2 - 4, d / 2 - inset]]]
  const a = seatDepthOf(model)
  const f = model.returnSide === 'left' ? -1 : 1
  const y = -d / 2 + a - inset
  const x = f * (w / 2 - a + inset)
  return [
    [[f * (-w / 2 + 4), y], [x, y]],
    [[x, y], [x, d / 2 - 4]],
  ]
}

/** The four corners of the furniture's bounding rectangle, in plan coordinates. */
export function corners(instance: Placement, model: Pick<FurnitureModel, 'size'>): Polygon {
  const [w, d] = model.size
  return rectangle(-w / 2, -d / 2, w / 2, d / 2).map((p) => toWorld(instance, instance.rotation, p))
}

/** The convex parts of the footprint in plan coordinates: one rectangle, or two for a corner sofa. */
export function parts(instance: Placement, model: Footprint): Polygon[] {
  if (model.shape !== 'angle') return [corners(instance, model)]
  return lShapeRects(model).map((rect) => rect.map((p) => toWorld(instance, instance.rotation, p)))
}

/** Axis-aligned bounding box of the placed furniture. */
export function furnitureBox(instance: Placement, model: Pick<FurnitureModel, 'size'>): Box {
  return boundingBox(corners(instance, model))
}

/** Floor area covered by the furniture, in cm². */
export function footprintArea(model: Footprint): number {
  const [w, d] = model.size
  if (model.shape === 'cylinder') return (Math.PI * w * d) / 4
  if (model.shape === 'angle') {
    const a = seatDepthOf(model)
    return w * a + a * (d - a)
  }
  return w * d
}
