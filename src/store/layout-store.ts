import type { z } from 'zod'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { TEMPLATES, createModel, demoScene } from '@/domain/catalog'
import { FurnitureDraftSchema, FurnitureModelSchema, type FurnitureModel } from '@/domain/furniture-model'
import { defaultSeatDepth } from '@/domain/geometry/furniture'
import { snapInstance } from '@/domain/geometry/snapping'
import { normalizeDegrees, round1 } from '@/domain/geometry/math'
import { fitOpening, hostLength } from '@/domain/geometry/openings'
import { parseScene, parseSceneJson } from '@/domain/import'
import { PlacementDraftSchema, type Instance } from '@/domain/instance'
import { isRoomSide } from '@/domain/opening'
import { RoomDraftSchema, rectangleOutline, roomSize, type Room } from '@/domain/room'
import { currentLayoutOf, type Scene } from '@/domain/scene'
import { createId } from '@/lib/ids'
import { emptyHistory, record, redo, undo, type History } from './history'

/** localStorage key of the saved scene. Bump the suffix if the saved format ever changes incompatibly. */
export const SCENE_STORAGE_KEY = 'mobler-scene-v1'

/** Offset of a duplicated piece of furniture from the original, in cm on both axes. */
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
  /** Changes the room's name or dimensions; windows on its sides are moved back inside them. Returns an error message if the input is invalid. */
  updateRoom: (input: unknown) => string | undefined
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
          // A shorter side would leave its windows hanging outside it.
          const openings = scene.room.openings.map((o) => {
            const hostSize = isRoomSide(o.host) ? hostLength({ outline, walls: scene.room.walls }, o.host) : undefined
            return hostSize === undefined ? o : fitOpening(o, hostSize)
          })
          commit({ ...scene, room: { ...scene.room, name, outline, height, openings } })
          return undefined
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
