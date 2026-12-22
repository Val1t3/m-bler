import { TEMPLATE_PREVIEWS, type ModelPreview } from '@/domain/catalog'
import type { FurnitureModel } from '@/domain/furniture-model'
import { computeIssues, countOverlapping, type Issue } from '@/domain/geometry/collision'
import type { Polygon } from '@/domain/geometry/math'
import { doorClearance, hostSegment, openingProblem, type HostSegment, type OpeningProblem } from '@/domain/geometry/openings'
import { freeFloorArea } from '@/domain/geometry/stats'
import { wallQuads } from '@/domain/geometry/walls'
import type { Instance } from '@/domain/instance'
import type { Opening } from '@/domain/opening'
import { roomSize, type Room } from '@/domain/room'
import { currentLayoutOf, type Layout, type Scene } from '@/domain/scene'
import type { Wall } from '@/domain/wall'
import type { LayoutState, PlacementSource } from './layout-store'
import type { Selection } from './ui-store'

/*
 * Derived data, read with `useLayoutStore(selector)`. A selector that builds a new object
 * is memoized on the scene parts it reads, so it returns the same reference until they
 * change and components do not re-render on unrelated updates.
 */

type SceneState = Pick<LayoutState, 'scene'>

/** Caches the last result, recomputed only when an argument changes (compared by reference). */
function memoizeLast<A extends readonly unknown[], R>(compute: (...args: A) => R): (...args: A) => R {
  let last: { args: A; result: R } | undefined
  return (...args) => {
    if (last && args.length === last.args.length && args.every((a, k) => Object.is(a, last?.args[k]))) return last.result
    const result = compute(...args)
    last = { args, result }
    return result
  }
}

export const selectRoom = (s: SceneState): Room => s.scene.room
export const selectModels = (s: SceneState): readonly FurnitureModel[] => s.scene.models
export const selectCurrentLayout = (s: SceneState): Layout => currentLayoutOf(s.scene)
export const selectInstances = (s: SceneState): readonly Instance[] => currentLayoutOf(s.scene).instances

export const selectCanUndo = (s: Pick<LayoutState, 'history'>): boolean => s.history.past.length > 0
export const selectCanRedo = (s: Pick<LayoutState, 'history'>): boolean => s.history.future.length > 0

/** An instance of the current layout by id. */
export const selectInstance =
  (id: string | undefined) =>
  (s: SceneState): Instance | undefined =>
    id === undefined ? undefined : selectInstances(s).find((i) => i.id === id)

/** A catalog model by id. */
export const selectModel =
  (id: string | undefined) =>
  (s: SceneState): FurnitureModel | undefined =>
    id === undefined ? undefined : s.scene.models.find((m) => m.id === id)

/** What a placement source would put on the plan: the catalog model, or the template's preview. */
export const selectPlacementPreview =
  (source: PlacementSource | undefined) =>
  (s: SceneState): ModelPreview | undefined => {
    if (!source) return undefined
    return 'template' in source ? TEMPLATE_PREVIEWS[source.template] : s.scene.models.find((m) => m.id === source.modelId)
  }

/** An interior wall by id. */
export const selectWall =
  (id: string | undefined) =>
  (s: SceneState): Wall | undefined =>
    id === undefined ? undefined : s.scene.room.walls.find((w) => w.id === id)

/** A window or a door by id. */
export const selectOpening =
  (id: string | undefined) =>
  (s: SceneState): Opening | undefined =>
    id === undefined ? undefined : s.scene.room.openings.find((o) => o.id === id)

const openingProblemsOf = memoizeLast((room: Room) => {
  const problems = new Map<string, OpeningProblem>()
  for (const opening of room.openings) {
    const problem = openingProblem(opening, room)
    if (problem) problems.set(opening.id, problem)
  }
  return problems
})

/** Problems of the windows and doors, by id (above the ceiling, overlapping another one). */
export const selectOpeningProblems = (s: SceneState): ReadonlyMap<string, OpeningProblem> => openingProblemsOf(s.scene.room)

/**
 * Keeps the entries of the last map that did not change: moving one wall, window or door then
 * leaves alone the shapes built from the others.
 */
function reuseEntries<V>(isSame: (a: V, b: V) => boolean): (next: Map<string, V>) => Map<string, V> {
  let last = new Map<string, V>()
  return (next) => {
    last = new Map(
      [...next].map(([key, value]) => {
        const before = last.get(key)
        return [key, before !== undefined && isSame(before, value) ? before : value]
      }),
    )
    return last
  }
}

const sameValues = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((v, k) => v === b[k])

const reuseSegments = reuseEntries<HostSegment>((a, b) => sameValues([...a.a, ...a.b, ...a.faces], [...b.a, ...b.b, ...b.faces]))

const hostSegmentsOf = memoizeLast((room: Room) => {
  const segments = new Map<string, HostSegment>()
  for (const { host } of room.openings) {
    const segment = segments.has(host) ? undefined : hostSegment(room, host)
    if (segment) segments.set(host, segment)
  }
  return reuseSegments(segments)
})

/** The walls that hold windows or doors, by host id; each one is the same object until that wall changes. */
export const selectHostSegments = (s: SceneState): ReadonlyMap<string, HostSegment> => hostSegmentsOf(s.scene.room)

const reuseOpenings = reuseEntries<readonly Opening[]>(sameValues)

const buildableOpeningsOf = memoizeLast((room: Room) => {
  const byHost = new Map<string, Opening[]>()
  for (const opening of room.openings) {
    if (!openingProblemsOf(room).has(opening.id)) byHost.set(opening.host, [...(byHost.get(opening.host) ?? []), opening])
  }
  return reuseOpenings(byHost)
})

/** The windows and doors without problems, by host wall: the ones that are cut out of their wall in 3D. The array of a wall is the same until they change. */
export const selectBuildableOpenings = (s: SceneState): ReadonlyMap<string, readonly Opening[]> => buildableOpeningsOf(s.scene.room)

const wallObstaclesOf = memoizeLast((walls: readonly Wall[]): Polygon[] => walls.flatMap(wallQuads))

/** The interior walls as convex polygons that the furniture must not overlap. */
export const selectWallObstacles = (s: SceneState): Polygon[] => wallObstaclesOf(s.scene.room.walls)

/** Number of pieces of furniture of the current layout that overlap a wall. */
export const selectWallOverlaps =
  (id: string) =>
  (s: SceneState): number => {
    const wall = selectWall(id)(s)
    return wall ? countOverlapping(wallQuads(wall), selectInstances(s), s.scene.models) : 0
  }

const doorwaysOf = memoizeLast((room: Room): Polygon[] =>
  room.openings.flatMap((o) => {
    const clearance = o.type === 'door' ? doorClearance(o, room) : undefined
    return clearance ? [clearance] : []
  }),
)

/** The floor that the doors sweep, as convex polygons that the furniture should leave clear. */
export const selectDoorways = (s: SceneState): Polygon[] => doorwaysOf(s.scene.room)

/** Number of pieces of furniture of the current layout that keep a door from opening; 0 for a window. */
export const selectDoorBlockers =
  (id: string) =>
  (s: SceneState): number => {
    const door = selectOpening(id)(s)
    const clearance = door?.type === 'door' ? doorClearance(door, s.scene.room) : undefined
    return clearance ? countOverlapping([clearance], selectInstances(s), s.scene.models) : 0
  }

const issuesOf = memoizeLast((instances: readonly Instance[], models: readonly FurnitureModel[], room: Room) =>
  computeIssues({ instances, models, room: roomSize(room), obstacles: wallObstaclesOf(room.walls), doorways: doorwaysOf(room) }),
)

/** Problems of the furniture in the current layout, by instance id (out of the room, overlapping furniture or a wall, in the way of a door). */
export const selectIssues = (s: SceneState): ReadonlyMap<string, Issue> =>
  issuesOf(selectInstances(s), s.scene.models, s.scene.room)

export const selectConflictCount = (s: SceneState): number => selectIssues(s).size

const countsOf = memoizeLast((instances: readonly Instance[]) => {
  const counts = new Map<string, number>()
  for (const i of instances) counts.set(i.modelId, (counts.get(i.modelId) ?? 0) + 1)
  return counts
})

/** Number of instances of each model in the current layout (the ×N badge of the catalog). */
export const selectInstanceCounts = (s: SceneState): ReadonlyMap<string, number> => countsOf(selectInstances(s))

/** Number of placed copies of a model, in every layout (what deleting the model would remove). */
export const selectPlacedCopies =
  (modelId: string | undefined) =>
  (s: SceneState): number =>
    modelId === undefined ? 0 : s.scene.layouts.reduce((n, l) => n + l.instances.filter((i) => i.modelId === modelId).length, 0)

/** Floor area not covered by the furniture of the current layout, in cm². */
export const selectFreeFloorArea = (s: SceneState): number =>
  freeFloorArea(roomSize(s.scene.room), selectInstances(s), s.scene.models)

/** True if the selected item still exists in the scene (after an undo, a removal or an import). */
export function selectionExists(scene: Scene, selection: Selection): boolean {
  switch (selection.kind) {
    case 'furniture':
      return currentLayoutOf(scene).instances.some((i) => i.id === selection.id)
    case 'wall':
      return scene.room.walls.some((w) => w.id === selection.id)
    case 'opening':
      return scene.room.openings.some((o) => o.id === selection.id)
    default: {
      const unknown: never = selection.kind
      return unknown
    }
  }
}
