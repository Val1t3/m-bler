import type { FurnitureModel } from '../furniture-model'
import type { Instance } from '../instance'
import { corners, parts } from './furniture'
import type { Polygon } from './math'

/**
 * Separating axis test for two convex polygons. Shapes that only touch, or overlap
 * by less than half a centimeter, do not count: furniture can stand side by side.
 */
export function polygonsOverlap(a: Polygon, b: Polygon): boolean {
  for (const poly of [a, b]) {
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k]
      const q = poly[(k + 1) % poly.length]
      const nx = q[1] - p[1]
      const ny = p[0] - q[0]
      const eps = 0.5 * Math.hypot(nx, ny)
      let aMin = Infinity
      let aMax = -Infinity
      let bMin = Infinity
      let bMax = -Infinity
      for (const v of a) {
        const t = v[0] * nx + v[1] * ny
        aMin = Math.min(aMin, t)
        aMax = Math.max(aMax, t)
      }
      for (const v of b) {
        const t = v[0] * nx + v[1] * ny
        bMin = Math.min(bMin, t)
        bMax = Math.max(bMax, t)
      }
      if (aMax <= bMin + eps || bMax <= aMin + eps) return false
    }
  }
  return true
}

/** True if any part of `a` overlaps any part of `b`. */
export function anyOverlap(a: Polygon[], b: Polygon[]): boolean {
  return a.some((p) => b.some((q) => polygonsOverlap(p, q)))
}

/** True if a corner lies outside the room (with half a centimeter of tolerance). */
export function isOutsideRoom(polygon: Polygon, room: { length: number; width: number }): boolean {
  return polygon.some(([x, y]) => x < -0.5 || y < -0.5 || x > room.length + 0.5 || y > room.width + 0.5)
}

/** What is wrong with a piece of furniture: out of the room, overlapping furniture, overlapping a wall, in the way of a door. */
export interface Issue {
  out: boolean
  hit: boolean
  wall: boolean
  door: boolean
}

export interface IssueInput {
  instances: readonly Instance[]
  models: readonly FurnitureModel[]
  room: { length: number; width: number }
  /** Convex polygons the furniture must not overlap, such as interior wall segments. */
  obstacles?: Polygon[]
  /** Convex polygons of floor that the doors sweep: furniture there keeps them from opening. */
  doorways?: Polygon[]
}

/** Problems of every placed instance; instances without problems are absent from the map. */
export function computeIssues({ instances, models, room, obstacles = [], doorways = [] }: IssueInput): Map<string, Issue> {
  const byId = new Map(models.map((m) => [m.id, m]))
  const placed = instances.flatMap((i) => {
    const m = byId.get(i.modelId)
    return m ? [{ i, box: corners(i, m), parts: parts(i, m) }] : []
  })
  const issues = new Map<string, Issue>()
  const issueOf = (id: string) => {
    let issue = issues.get(id)
    if (!issue) issues.set(id, (issue = { out: false, hit: false, wall: false, door: false }))
    return issue
  }
  for (const p of placed) {
    const out = isOutsideRoom(p.box, room)
    const wall = anyOverlap(p.parts, obstacles)
    const door = anyOverlap(p.parts, doorways)
    if (out || wall || door) Object.assign(issueOf(p.i.id), { out, wall, door })
  }
  for (let a = 0; a < placed.length; a++) {
    for (let b = a + 1; b < placed.length; b++) {
      if (anyOverlap(placed[a].parts, placed[b].parts)) {
        issueOf(placed[a].i.id).hit = true
        issueOf(placed[b].i.id).hit = true
      }
    }
  }
  return issues
}

/** Number of placed pieces of furniture that overlap the obstacles, such as the segments of one wall or the floor a door sweeps. */
export function countOverlapping(obstacles: Polygon[], instances: readonly Instance[], models: readonly FurnitureModel[]): number {
  const byId = new Map(models.map((m) => [m.id, m]))
  return instances.filter((i) => {
    const m = byId.get(i.modelId)
    return m !== undefined && anyOverlap(parts(i, m), obstacles)
  }).length
}

/** True if a piece of furniture could be dropped here without any problem (for the drag ghost). */
export function isValidPlacement(
  candidate: Polygon[],
  bounds: Polygon,
  others: Polygon[][],
  room: { length: number; width: number },
  obstacles: Polygon[] = [],
): boolean {
  return !isOutsideRoom(bounds, room) && !others.some((o) => anyOverlap(candidate, o)) && !anyOverlap(candidate, obstacles)
}

/**
 * True if a piece of furniture could stand at `placement` without any problem: inside the
 * room, clear of the placed furniture, of the obstacles and of the doors (for the drag ghost of the catalog).
 */
export function isFreeSpot(
  placement: Pick<Instance, 'x' | 'y' | 'rotation'>,
  model: Pick<FurnitureModel, 'size' | 'shape' | 'seatDepth' | 'returnSide'>,
  { instances, models, room, obstacles = [], doorways = [] }: IssueInput,
): boolean {
  const byId = new Map(models.map((m) => [m.id, m]))
  const others = instances.flatMap((i) => {
    const m = byId.get(i.modelId)
    return m ? [parts(i, m)] : []
  })
  return isValidPlacement(parts(placement, model), corners(placement, model), others, room, [...obstacles, ...doorways])
}
