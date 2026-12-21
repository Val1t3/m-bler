import { z } from 'zod'

/** A 2D point on the plan, in centimeters: `[x, y]`, y pointing down. */
export const PointSchema = z.tuple([z.number(), z.number()])
export type Point = z.infer<typeof PointSchema>

/** A convex polygon, as its vertices in order. */
export type Polygon = Point[]

/** Axis-aligned bounding box. */
export interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** Rounds to one decimal (a millimeter), the precision stored in the scene. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Normalizes an angle in degrees to [0, 360). */
export function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360
}

/** Rotates the local point `[x, y]` by `degrees`, then translates it to `origin`. */
export function toWorld(origin: { x: number; y: number }, degrees: number, [x, y]: Point): Point {
  const a = (degrees * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [origin.x + x * c - y * s, origin.y + x * s + y * c]
}

export function boundingBox(points: Point[]): Box {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) }
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}
