import type { z } from 'zod'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { TEMPLATES, createModel, demoScene } from '@/domain/catalog'
import { FurnitureDraftSchema, FurnitureModelSchema, type FurnitureModel } from '@/domain/furniture-model'
import { defaultSeatDepth } from '@/domain/geometry/furniture'
import { snapInstance } from '@/domain/geometry/snapping'
import { clamp, distance, normalizeDegrees, round1, type Point } from '@/domain/geometry/math'
import { createOpening, fitOpening, freePositionBeside, hostLength, resizeOpening, roundCenter, slideOpening, type OpeningEnd } from '@/domain/geometry/openings'
import { bulgeInRoom, drawWall, fitWallInRoom, isWallInRoom, moveWallTo, roomiestBulge, wallLength, withWallLength, withWallType } from '@/domain/geometry/walls'
import { parseScene, parseSceneJson } from '@/domain/import'
import { PlacementDraftSchema, type Instance } from '@/domain/instance'
import { MIN_OPENING_WIDTH, OpeningDraftSchema, type Opening, type OpeningType } from '@/domain/opening'
import { RoomDraftSchema, rectangleOutline, roomSize, type Room } from '@/domain/room'
import { currentLayoutOf, type Scene } from '@/domain/scene'
import { WALL_LENGTH_MESSAGE, WALL_LIMITS, WallDraftSchema, type Wall, type WallType } from '@/domain/wall'
import { createId } from '@/lib/ids'
import { lengthRangeTag, maxLengthTag, minLengthTag } from '@/lib/length-tags'
import { emptyHistory, record, redo, undo, type History } from './history'

/** localStorage key of the saved scene. Bump the suffix if the saved format ever changes incompatibly. */
export const SCENE_STORAGE_KEY = 'mobler-scene-v1'

/** Offset of a duplicated piece of furniture or wall from the original, in cm on both axes. */
export const DUPLICATE_OFFSET = 20

/** What to place: a model of the catalog, or a template (index in TEMPLATES) that becomes a new model. */
export type PlacementSource = { modelId: string } | { template: number }

export interface PlaceOptions {
  /** Center of the new piece, in cm; the center of the room by default. */
  x?: number
  y?: number
  /** Grid size in cm to snap the new piece to (it also sticks to the room walls); no snapping if absent. */
  grid?: number
}

export type AddModelResult = { ok: true; modelId: string; instanceId?: string } | { ok: false; error: string }

export interface LayoutState {
  /** The scene: single source of truth for the room, the catalog and the layouts. */
  scene: Scene
  /** Undo and redo snapshots of the scene. Not persisted. */
  history: History<Scene>
  /** The scene when the current gesture began, null outside a gesture: updates then skip their undo snapshot. */
  gestureStart: Scene | null

  /** Places a piece of furniture in the current layout. Returns the new instance id, if the source exists. */
  placeFurniture: (source: PlacementSource, options?: PlaceOptions) => string | undefined
  /** Moves an instance's center to x, y (cm), snapped to `grid` if given. */
  moveInstance: (id: string, x: number, y: number, options?: { grid?: number }) => void
  /** Places an instance from the inspector: center x, y (cm) and rotation (degrees), each optional. Returns an error message if the input is invalid. */
  positionInstance: (id: string, input: unknown) => string | undefined
  /** Turns an instance by `degrees` (clockwise on the plan). */
  rotateInstance: (id: string, degrees: number) => void
  /** Copies an instance next to the original. Returns the copy's id. */
  duplicateInstance: (id: string) => string | undefined
  removeInstance: (id: string) => void
  /** Gives an instance its own copy of its model, so editing it no longer changes the others. Returns the new model id. */
  detachInstance: (id: string) => string | undefined

  /** Adds a model from the furniture form, and places one instance if `place` is set. */
  addModel: (input: unknown, options?: PlaceOptions & { place?: boolean }) => AddModelResult
  /**
   * Edits a model, and so every instance of it; fields absent from `input` keep their value.
   * A piece that becomes a corner sofa gets a seat depth that fits it, unless `input` sets one.
   * Returns an error message if the input is invalid.
   */
  updateModel: (id: string, input: unknown) => string | undefined
  /** Removes a model from the catalog with all its instances, in every layout. */
  deleteModel: (id: string) => void

  /** Replaces the room with a new empty one, optionally removing all the furniture. Returns an error message if the input is invalid. */
  createRoom: (input: unknown, options?: { clearFurniture?: boolean }) => string | undefined
  /** Changes the room's name or dimensions; interior walls, windows and doors are moved back inside it. Returns an error message if the input is invalid. */
  updateRoom: (input: unknown) => string | undefined
  /** Builds an interior wall from `a` to `b` (cm), kept inside the room. Returns its id, or undefined if it is too short or too long. */
  addWall: (type: WallType, a: Point, b: Point) => string | undefined
  /** Moves a whole wall so that it starts at x, y (cm), or as close as the room allows. */
  moveWall: (id: string, x: number, y: number) => void
  /**
   * Edits a wall; fields absent from `input` keep their value, and a new type brings its default
   * height and bulge. A wall cannot leave the room: an arc is flattened if the ends bring it out,
   * and a wall that gets thicker or changes type is moved back inside. The windows and doors of a wall that gets shorter are moved back inside it.
   * Returns an error message if the input is invalid.
   */
  updateWall: (id: string, input: unknown) => string | undefined
  /** Curves a curved wall to its other side, moving it if the arc would leave the room. */
  flipWall: (id: string) => void
  /** Copies a wall next to the original, without its windows and doors. Returns the copy's id, or undefined if the wall fills the room. */
  duplicateWall: (id: string) => string | undefined
  /** Removes a wall with its windows and doors. */
  deleteWall: (id: string) => void
  /**
   * Sets a window, or a door, in a wall (a side of the room or an interior full wall), centered `position`
   * cm from its start, snapped to `grid` if given. Returns its id, or undefined if there is no such wall or it is too short.
   */
  addOpening: (host: string, position: number, options?: { type?: OpeningType; grid?: number }) => string | undefined
  /** Slides a window or a door along its wall, its center aiming at `position` (cm from the start of the wall), snapped to `grid` if given. */
  moveOpening: (id: string, position: number, options?: { grid?: number }) => void
  /** Drags one end of a window or a door to `at` (cm from the start of the wall), snapped to `grid` if given; the other end stays. */
  resizeOpening: (id: string, end: OpeningEnd, at: number, options?: { grid?: number }) => void
  /**
   * Edits a window or a door; fields absent from `input` keep their value, and those of the other
   * type are ignored. One made wider is moved back inside its wall. Returns an error message if the input is invalid.
   */
  updateOpening: (id: string, input: unknown) => string | undefined
  /** Copies a window or a door beside the original. Returns the copy's id, or undefined if the wall has no free space for it. */
  duplicateOpening: (id: string) => string | undefined
  deleteOpening: (id: string) => void
  /** Replaces the scene with an imported one (JSON text or parsed data). Returns an error message if it cannot be read. */
  importScene: (input: unknown) => string | undefined

  /** Steps back. Ignored during a gesture, so that a drag stays one undo step. */
  undo: () => void
  /** Steps forward again after an undo. Ignored during a gesture. */
  redo: () => void
  /** Call on the first move of a drag: the whole gesture becomes one undo step. */
  beginGesture: () => void
  /** Call when the drag ends: saves the undo step, unless the scene ended up unchanged. */
  endGesture: () => void
}

const firstMessage = (error: z.ZodError): string => error.issues[0]?.message ?? 'Invalid value.'

/** The scene with the current layout's instances replaced by `update(instances)`. */
function withInstances(scene: Scene, update: (instances: Instance[]) => Instance[]): Scene {
  const current = currentLayoutOf(scene)
  return {
    ...scene,
    layouts: scene.layouts.map((l) => (l.id === current.id ? { ...l, instances: update(l.instances) } : l)),
  }
}

const findInstance = (scene: Scene, id: string): Instance | undefined =>
  currentLayoutOf(scene).instances.find((i) => i.id === id)

/** A new instance of `model`, at the given center or the center of the room, snapped if a grid is given. */
function newInstance(room: Room, model: FurnitureModel, { x, y, grid }: PlaceOptions = {}): Instance {
  const size = roomSize(room)
  const at = {
    x: round1(x !== undefined && Number.isFinite(x) ? x : size.length / 2),
    y: round1(y !== undefined && Number.isFinite(y) ? y : size.width / 2),
    rotation: 0,
  }
  const center = grid ? snapInstance(at, model, size, grid) : at
  return { id: createId('i'), modelId: model.id, x: center.x, y: center.y, rotation: 0 }
}

/** True if two models hold the same values (field by field; `size` is the only array). */
const sameModel = (a: FurnitureModel, b: FurnitureModel): boolean =>
  // Object.keys is typed string[]; a parsed model holds exactly the schema's keys.
  (Object.keys(a) as (keyof FurnitureModel)[]).every((k) =>
    k === 'size' ? a.size.every((v, n) => v === b.size[n]) : a[k] === b[k],
  )

/** A new catalog model made from TEMPLATES[index], if there is one. */
const templateModel = (index: number): FurnitureModel | undefined => {
  const template = TEMPLATES[index]
  return template && createModel(template)
}

const findWall = (scene: Scene, id: string): Wall | undefined => scene.room.walls.find((w) => w.id === id)

const samePoint = (a: Point, b: Point): boolean => a[0] === b[0] && a[1] === b[1]

/** True if two versions of a wall hold the same values. */
const sameWall = (a: Wall, b: Wall): boolean =>
  a.type === b.type &&
  a.thickness === b.thickness &&
  a.height === b.height &&
  a.bulge === b.bulge &&
  samePoint(a.a, b.a) &&
  samePoint(a.b, b.b)

const findOpening = (scene: Scene, id: string): Opening | undefined => scene.room.openings.find((o) => o.id === id)

/** True if two versions of a window or a door hold the same values. */
const sameOpening = (a: Opening, b: Opening): boolean =>
  a.position === b.position &&
  a.width === b.width &&
  a.height === b.height &&
  a.sill === b.sill &&
  (a.type !== 'door' || b.type !== 'door' || (a.hinge === b.hinge && a.swing === b.swing))

/** The inspector shows lengths rounded to a millimeter: a typed one may be off by this much, in cm. */
const DISPLAY_ROUNDING = 0.05

const isWallLength = (length: number): boolean => length >= WALL_LIMITS.length.min && length <= WALL_LIMITS.length.max

const COPY_SUFFIX = ' (copy)'
/** Name of a detached copy, cut so that it stays within the schema's 60 characters. */
const copyName = (name: string) => name.slice(0, 60 - COPY_SUFFIX.length) + COPY_SUFFIX

type SavedScene = { scene: Scene }

const jsonStorage = createJSONStorage<SavedScene>(() => localStorage)

/**
 * Tells sceneStorage whether a gesture is running. The store creator plugs in the real check:
 * persist may write while create() runs, before useLayoutStore exists.
 */
let isGesturing = (): boolean => false

/**
 * Saves the scene, except during a gesture: a drag updates the scene on every frame, and
 * serializing it each time is wasted work. endGesture changes the state, which saves it once.
 */
const sceneStorage: typeof jsonStorage = jsonStorage && {
  ...jsonStorage,
  setItem: (name, value) => (isGesturing() ? undefined : jsonStorage.setItem(name, value)),
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => {
      isGesturing = () => get().gestureStart !== null

      /**
       * Makes `next` the scene. Outside a gesture, the previous scene becomes an undo step.
       * Undefined (nothing to change) leaves the scene and the history untouched.
       */
      const commit = (next: Scene | undefined): void => {
        if (!next) return
        const { scene, history, gestureStart } = get()
        set({ scene: next, history: gestureStart ? history : record(history, scene) })
      }

      /** Applies `update` to one instance of the current layout, if it exists and `update` changes it. */
      const updateInstance = (id: string, update: (instance: Instance, scene: Scene) => Instance | undefined): void => {
        const { scene } = get()
        const instance = findInstance(scene, id)
        const updated = instance && update(instance, scene)
        if (!updated) return
        commit(withInstances(scene, (instances) => instances.map((i) => (i.id === id ? updated : i))))
      }

      /** Replaces a wall by its new version, if it changed, and keeps its windows and doors inside it. */
      const commitWall = (previous: Wall, wall: Wall): void => {
        if (sameWall(previous, wall)) return
        const { scene, gestureStart } = get()
        // During a drag, the openings are fitted from where they were when it began: a wall made
        // shorter then longer again in one gesture gives them their size back.
        const initial = new Map(gestureStart?.room.openings.map((o) => [o.id, o]))
        const openings = scene.room.openings.map((o) => (o.host === wall.id ? fitOpening(initial.get(o.id) ?? o, wallLength(wall)) : o))
        commit({ ...scene, room: { ...scene.room, openings, walls: scene.room.walls.map((w) => (w === previous ? wall : w)) } })
      }

      /** Applies `update` to a window or a door, given the length of its wall, if it exists and `update` changes it. */
      const changeOpening = (id: string, update: (opening: Opening, length: number) => Opening): void => {
        const { scene } = get()
        const opening = findOpening(scene, id)
        const length = opening && hostLength(scene.room, opening.host)
        if (!opening || length === undefined) return
        const next = update(opening, length)
        if (sameOpening(opening, next)) return
        commit({ ...scene, room: { ...scene.room, openings: scene.room.openings.map((o) => (o === opening ? next : o)) } })
      }

      return {
        scene: demoScene(),
        history: emptyHistory(),
        gestureStart: null,

        placeFurniture: (source, options) => {
          const { scene } = get()
          const model = 'template' in source ? templateModel(source.template) : scene.models.find((m) => m.id === source.modelId)
          if (!model) return undefined
          const instance = newInstance(scene.room, model, options)
          const models = scene.models.includes(model) ? scene.models : [...scene.models, model]
          commit(withInstances({ ...scene, models }, (instances) => [...instances, instance]))
          return instance.id
        },

        moveInstance: (id, x, y, { grid } = {}) => {
          if (!Number.isFinite(x) || !Number.isFinite(y)) return
          updateInstance(id, (instance, scene) => {
            const model = scene.models.find((m) => m.id === instance.modelId)
            if (!model) return undefined
            const moved = { ...instance, x: round1(x), y: round1(y) }
            const center = grid ? snapInstance(moved, model, roomSize(scene.room), grid) : moved
            return center.x === instance.x && center.y === instance.y ? undefined : { ...instance, ...center }
          })
        },

        positionInstance: (id, input) => {
          const draft = PlacementDraftSchema.safeParse(input)
          if (!draft.success) return firstMessage(draft.error)
          if (!findInstance(get().scene, id)) return 'This furniture is no longer in the room.'
          const { x, y, rotation } = draft.data
          updateInstance(id, (instance) => {
            const placed = {
              ...instance,
              x: x === undefined ? instance.x : round1(x),
              y: y === undefined ? instance.y : round1(y),
              rotation: rotation === undefined ? instance.rotation : normalizeDegrees(rotation),
            }
            const unchanged = placed.x === instance.x && placed.y === instance.y && placed.rotation === instance.rotation
            return unchanged ? undefined : placed
          })
          return undefined
        },

        rotateInstance: (id, degrees) => {
          if (!Number.isFinite(degrees)) return
          updateInstance(id, (instance) => {
            const rotation = normalizeDegrees(instance.rotation + degrees)
            return rotation === instance.rotation ? undefined : { ...instance, rotation }
          })
        },

        duplicateInstance: (id) => {
          const { scene } = get()
          const instance = findInstance(scene, id)
          if (!instance) return undefined
          const copy = { ...instance, id: createId('i'), x: instance.x + DUPLICATE_OFFSET, y: instance.y + DUPLICATE_OFFSET }
          commit(withInstances(scene, (instances) => [...instances, copy]))
          return copy.id
        },

        removeInstance: (id) => {
          const { scene } = get()
          if (findInstance(scene, id)) commit(withInstances(scene, (instances) => instances.filter((i) => i.id !== id)))
        },

        detachInstance: (id) => {
          const { scene } = get()
          const instance = findInstance(scene, id)
          const model = instance && scene.models.find((m) => m.id === instance.modelId)
          if (!model) return undefined
          const copy = { ...model, id: createId('m'), name: copyName(model.name) }
          commit(
            withInstances({ ...scene, models: [...scene.models, copy] }, (instances) =>
              instances.map((i) => (i.id === id ? { ...i, modelId: copy.id } : i)),
            ),
          )
          return copy.id
        },

        addModel: (input, { place = false, ...options } = {}) => {
          const draft = FurnitureDraftSchema.safeParse(input)
          if (!draft.success) return { ok: false, error: firstMessage(draft.error) }
          const { scene } = get()
          const model = createModel(draft.data)
          const instance = place ? newInstance(scene.room, model, options) : undefined
          const next = { ...scene, models: [...scene.models, model] }
          commit(instance ? withInstances(next, (instances) => [...instances, instance]) : next)
          return { ok: true, modelId: model.id, instanceId: instance?.id }
        },

        updateModel: (id, input) => {
          const { scene } = get()
          const model = scene.models.find((m) => m.id === id)
          if (!model) return 'This furniture no longer exists.'
          const { id: _, ...current } = model
          if (typeof input !== 'object' || input === null) return 'Invalid furniture.'
          const merged = { ...current, ...input }
          if ('shape' in input && input.shape === 'angle' && model.shape !== 'angle' && !('seatDepth' in input)) {
            merged.seatDepth = Math.min(model.seatDepth, defaultSeatDepth(Array.isArray(merged.size) ? merged.size : model.size))
          }
          const draft = FurnitureDraftSchema.safeParse(merged)
          if (!draft.success) return firstMessage(draft.error)
          // The draft schema carries the form's messages; the model schema stays the reference of what is stored.
          const updated = FurnitureModelSchema.safeParse({ ...model, ...draft.data, color: draft.data.color ?? model.color })
          if (!updated.success) return firstMessage(updated.error)
          if (sameModel(updated.data, model)) return undefined
          commit({ ...scene, models: scene.models.map((m) => (m.id === id ? updated.data : m)) })
          return undefined
        },

        deleteModel: (id) => {
          const { scene } = get()
          if (!scene.models.some((m) => m.id === id)) return
          commit({
            ...scene,
            models: scene.models.filter((m) => m.id !== id),
            layouts: scene.layouts.map((l) => ({ ...l, instances: l.instances.filter((i) => i.modelId !== id) })),
          })
        },

        createRoom: (input, { clearFurniture = false } = {}) => {
          const draft = RoomDraftSchema.safeParse(input)
          if (!draft.success) return firstMessage(draft.error)
          const { name, length, width, height } = draft.data
          const { scene } = get()
          commit({
            ...scene,
            room: { id: createId('r'), name, outline: rectangleOutline(length, width), height, walls: [], openings: [] },
            layouts: clearFurniture ? scene.layouts.map((l) => ({ ...l, instances: [] })) : scene.layouts,
          })
          return undefined
        },

        updateRoom: (input) => {
          const draft = RoomDraftSchema.partial().safeParse(input)
          if (!draft.success) return firstMessage(draft.error)
          const { scene } = get()
          const current = roomSize(scene.room)
          const { name = scene.room.name, length = current.length, width = current.width, height = scene.room.height } = draft.data
          if (name === scene.room.name && length === current.length && width === current.width && height === scene.room.height) {
            return undefined
          }
          const outline = rectangleOutline(length, width)
          const walls = scene.room.walls.map((w) => fitWallInRoom(w, { length, width }))
          // A shorter side or interior wall would leave its openings hanging outside it.
          const openings = scene.room.openings.map((o) => {
            const hostSize = hostLength({ outline, walls }, o.host)
            return hostSize === undefined ? o : fitOpening(o, hostSize)
          })
          commit({ ...scene, room: { ...scene.room, name, outline, height, walls, openings } })
          return undefined
        },

        addWall: (type, a, b) => {
          const { scene } = get()
          const ends = { a: [round1(a[0]), round1(a[1])], b: [round1(b[0]), round1(b[1])] } satisfies Pick<Wall, 'a' | 'b'>
          if (!isWallLength(wallLength(ends))) return undefined
          const wall = drawWall(type, ends.a, ends.b, { ...roomSize(scene.room), height: scene.room.height })
          commit({ ...scene, room: { ...scene.room, walls: [...scene.room.walls, wall] } })
          return wall.id
        },

        moveWall: (id, x, y) => {
          const { scene } = get()
          const wall = findWall(scene, id)
          if (!wall || !Number.isFinite(x) || !Number.isFinite(y)) return
          commitWall(wall, fitWallInRoom(moveWallTo(wall, [x, y]), roomSize(scene.room)))
        },

        updateWall: (id, input) => {
          const parsed = WallDraftSchema.safeParse(input)
          if (!parsed.success) return firstMessage(parsed.error)
          const { scene, gestureStart } = get()
          const { room } = scene
          const wall = findWall(scene, id)
          if (!wall) return 'This wall no longer exists.'
          const { type = wall.type, a = wall.a, b = wall.b, length, bulge, ...rest } = parsed.data
          const hasOpenings = room.openings.some((o) => o.host === id)
          if (type !== 'full' && hasOpenings) return 'Remove the windows and doors of this wall first: only full walls can hold them.'

          const ends = { ...wall, a: [round1(a[0]), round1(a[1])], b: [round1(b[0]), round1(b[1])] } satisfies Wall
          const sized = length === undefined ? ends : withWallLength(ends, length)
          const newLength = wallLength(sized)
          // An imported wall may be out of the limits: its other fields can still be edited.
          if (newLength !== wallLength(wall)) {
            // `length` was checked by the draft; rounding the end can take it a hair out of the limits.
            if (length === undefined && !isWallLength(newLength)) return WALL_LENGTH_MESSAGE
            if (hasOpenings && newLength < MIN_OPENING_WIDTH) return `A wall with windows or doors must be at least ${minLengthTag(MIN_OPENING_WIDTH)} long.`
          }

          const typed = { ...withWallType(sized, type, room.height), ...rest }
          const limit = Math.round(newLength)
          if (bulge !== undefined && Math.abs(bulge) > Math.max(limit, newLength)) return `The bulge must be between ${lengthRangeTag(-limit, limit)}.`
          // Like the openings (see commitWall), a curve flattened by a shorter wall comes back within the same drag.
          const before = gestureStart ? findWall(gestureStart, id) : undefined
          const kept = before?.type === 'curved' ? before.bulge : typed.bulge
          const edited = { ...typed, bulge: type === 'curved' ? round1(clamp(bulge ?? kept, -newLength, newLength)) : 0 }
          const size = roomSize(room)
          // A bulge that was typed is refused below if it goes too far; the current one just follows the ends.
          const reshaped = parsed.data.a !== undefined || parsed.data.b !== undefined || length !== undefined
          let fitted = edited
          if (bulge === undefined && type !== wall.type) fitted = { ...edited, bulge: roomiestBulge(edited, size) }
          else if (bulge === undefined && reshaped) fitted = { ...edited, bulge: bulgeInRoom(edited, size) }
          // A wall that only gets thicker against an outer wall moves away from it, and keeps its shape.
          if (bulge === undefined && !reshaped) fitted = fitWallInRoom(fitted, size)
          if (!isWallInRoom(fitted, size)) return 'The wall must stay inside the room.'
          commitWall(wall, fitted)
          return undefined
        },

        flipWall: (id) => {
          const { scene } = get()
          const wall = findWall(scene, id)
          // A straight wall has no other side (and -0 is not a change).
          if (wall && wall.bulge !== 0) commitWall(wall, fitWallInRoom({ ...wall, bulge: -wall.bulge }, roomSize(scene.room)))
        },

        duplicateWall: (id) => {
          const { scene } = get()
          const wall = findWall(scene, id)
          if (!wall) return undefined
          const beside = (offset: number) =>
            fitWallInRoom(moveWallTo(wall, [wall.a[0] + offset, wall.a[1] + offset]), roomSize(scene.room))
          const shift = (copy: Wall) => distance(copy.a, wall.a)
          const [after, before] = [beside(DUPLICATE_OFFSET), beside(-DUPLICATE_OFFSET)]
          // Near the bottom right corner there is more room on the other side.
          const copy = { ...(shift(before) > shift(after) ? before : after), id: createId('w') }
          // A copy exactly over the original would go unnoticed.
          if (shift(copy) === 0) return undefined
          commit({ ...scene, room: { ...scene.room, walls: [...scene.room.walls, copy] } })
          return copy.id
        },

        deleteWall: (id) => {
          const { scene } = get()
          if (!findWall(scene, id)) return
          const walls = scene.room.walls.filter((w) => w.id !== id)
          const openings = scene.room.openings.filter((o) => o.host !== id)
          commit({ ...scene, room: { ...scene.room, walls, openings } })
        },

        addOpening: (host, position, options) => {
          const { scene } = get()
          const opening = Number.isFinite(position) ? createOpening(scene.room, host, position, options) : undefined
          if (!opening) return undefined
          commit({ ...scene, room: { ...scene.room, openings: [...scene.room.openings, opening] } })
          return opening.id
        },

        moveOpening: (id, position, { grid } = {}) => {
          if (Number.isFinite(position)) changeOpening(id, (opening, length) => slideOpening(opening, length, position, grid))
        },

        resizeOpening: (id, end, at, { grid } = {}) => {
          if (Number.isFinite(at)) changeOpening(id, (opening, length) => resizeOpening(opening, length, end, at, grid))
        },

        updateOpening: (id, input) => {
          const draft = OpeningDraftSchema.safeParse(input)
          if (!draft.success) return firstMessage(draft.error)
          const { scene } = get()
          const opening = findOpening(scene, id)
          const length = opening && hostLength(scene.room, opening.host)
          if (!opening || length === undefined) return 'This opening no longer exists.'
          const { position, width, height, sill, hinge, swing } = draft.data
          if (width !== undefined && width > length + DISPLAY_ROUNDING) return `The ${opening.type} cannot be wider than its wall (${maxLengthTag(round1(length))}).`
          const own =
            opening.type === 'door'
              ? { ...opening, hinge: hinge ?? opening.hinge, swing: swing ?? opening.swing }
              : { ...opening, sill: sill === undefined ? opening.sill : round1(sill) }
          const edited = {
            ...own,
            position: position === undefined ? opening.position : roundCenter(position),
            width: width === undefined ? opening.width : round1(width),
            height: height === undefined ? opening.height : round1(height),
          }
          const half = edited.width / 2
          if (position !== undefined && (position < half - DISPLAY_ROUNDING || position > length - half + DISPLAY_ROUNDING)) {
            return `The center must be between ${lengthRangeTag(round1(half), round1(length - half))}, so that the ${opening.type} stays in its wall.`
          }
          changeOpening(id, () => fitOpening(edited, length))
          return undefined
        },

        duplicateOpening: (id) => {
          const { scene } = get()
          const opening = findOpening(scene, id)
          const position = opening && freePositionBeside(opening, scene.room)
          if (!opening || position === undefined) return undefined
          const copy = { ...opening, id: createId('o'), position }
          commit({ ...scene, room: { ...scene.room, openings: [...scene.room.openings, copy] } })
          return copy.id
        },

        deleteOpening: (id) => {
          const { scene } = get()
          if (!findOpening(scene, id)) return
          commit({ ...scene, room: { ...scene.room, openings: scene.room.openings.filter((o) => o.id !== id) } })
        },

        importScene: (input) => {
          const result = typeof input === 'string' ? parseSceneJson(input) : parseScene(input)
          if (!result.ok) return result.error
          commit(result.scene)
          return undefined
        },

        undo: () => {
          const { history, scene, gestureStart } = get()
          const step = gestureStart ? undefined : undo(history, scene)
          if (step) set({ scene: step.present, history: step.history })
        },

        redo: () => {
          const { history, scene, gestureStart } = get()
          const step = gestureStart ? undefined : redo(history, scene)
          if (step) set({ scene: step.present, history: step.history })
        },

        beginGesture: () => {
          if (!get().gestureStart) set((s) => ({ gestureStart: s.scene }))
        },

        endGesture: () => {
          const { gestureStart, scene, history } = get()
          if (!gestureStart) return
          // Compared by value, once per gesture: a drag that comes back to its start leaves no empty step.
          const unchanged = scene === gestureStart || JSON.stringify(scene) === JSON.stringify(gestureStart)
          set({ gestureStart: null, history: unchanged ? history : record(history, gestureStart) })
        },
      }
    },
    {
      name: SCENE_STORAGE_KEY,
      version: 1,
      storage: sceneStorage,
      partialize: (state) => ({ scene: state.scene }),
      // Saved data comes from outside the app: it goes through the tolerant parser, and the
      // demo scene stays if it cannot be repaired. Corrupted JSON never reaches merge: persist
      // catches the parse error and keeps the initial state.
      merge: (persisted, current) => {
        const saved = typeof persisted === 'object' && persisted !== null && 'scene' in persisted ? persisted.scene : undefined
        const result = parseScene(saved)
        return result.ok ? { ...current, scene: result.scene } : current
      },
    },
  ),
)
