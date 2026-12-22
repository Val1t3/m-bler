import { TEMPLATES } from '@/domain/catalog'
import { SceneSchema, currentLayoutOf, type Scene } from '@/domain/scene'
import { roomSize } from '@/domain/room'
import { formatMessage } from '@/lib/units'
import { HISTORY_LIMIT } from './history'
import { DUPLICATE_OFFSET, SCENE_STORAGE_KEY, useLayoutStore } from './layout-store'

const initial = useLayoutStore.getState()
const store = () => useLayoutStore.getState()
const scene = () => store().scene
const instances = () => currentLayoutOf(scene()).instances
const instance = (id: string | undefined) => instances().find((i) => i.id === id)
const firstInstance = () => instances()[0]
const sofa = { name: 'Sofa', category: 'seating', size: [200, 90, 80] }

/** A minimal valid scene: one 100 × 50 box model, no furniture, in a 400 × 300 room. */
const emptyScene = (): Scene => ({
  version: 1,
  room: { id: 'r', name: 'Room', outline: [[0, 0], [400, 0], [400, 300], [0, 300]], height: 250, walls: [], openings: [] },
  models: [
    { id: 'box', name: 'Box', category: 'other', shape: 'box', size: [100, 50, 80], seatDepth: 90, returnSide: 'right', color: '#123456', link: '' },
  ],
  layouts: [{ id: 'l', name: 'Current', instances: [] }],
  currentLayout: 'l',
})

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initial, true)
})

describe('initial state', () => {
  it('starts with the valid demo scene and an empty history', () => {
    expect(SceneSchema.safeParse(scene()).success).toBe(true)
    expect(scene().room.name).toBe('Living room')
    expect(store().history).toEqual({ past: [], future: [] })
  })
})

describe('positioning an instance from the inspector', () => {
  beforeEach(() => useLayoutStore.setState({ scene: emptyScene() }))

  it('sets the center and the rotation, in one undo step each, rounded and normalized', () => {
    const id = store().placeFurniture({ modelId: 'box' }) ?? ''
    useLayoutStore.setState({ history: { past: [], future: [] } })
    expect(store().positionInstance(id, { x: 12.34 })).toBeUndefined()
    expect(store().positionInstance(id, { y: 40, rotation: -90 })).toBeUndefined()
    expect(instance(id)).toMatchObject({ x: 12.3, y: 40, rotation: 270 })
    expect(store().history.past).toHaveLength(2)
  })

  it('saves no undo step when nothing changes', () => {
    const id = store().placeFurniture({ modelId: 'box' }) ?? ''
    useLayoutStore.setState({ history: { past: [], future: [] } })
    expect(store().positionInstance(id, { x: 200, rotation: 360 })).toBeUndefined()
    expect(store().history.past).toHaveLength(0)
  })

  it('rejects a value that is not a number, and a missing instance', () => {
    const id = store().placeFurniture({ modelId: 'box' }) ?? ''
    expect(store().positionInstance(id, { x: Number.NaN })).toBe('Enter a number.')
    expect(store().positionInstance('missing', { x: 1 })).toBe('This furniture is no longer in the room.')
    expect(instance(id)).toMatchObject({ x: 200 })
  })
})

describe('placing furniture', () => {
  beforeEach(() => useLayoutStore.setState({ scene: emptyScene() }))

  it('places a model at the center of the room by default', () => {
    const id = store().placeFurniture({ modelId: 'box' })
    expect(instance(id)).toMatchObject({ modelId: 'box', x: 200, y: 150, rotation: 0 })
  })

  it('places a model at the given position, snapped to the grid', () => {
    const id = store().placeFurniture({ modelId: 'box' }, { x: 123, y: 77, grid: 10 })
    expect(instance(id)).toMatchObject({ x: 120, y: 75 })
  })

  it('keeps the exact position without a grid, to the millimeter', () => {
    const id = store().placeFurniture({ modelId: 'box' }, { x: 123.456, y: 77.04 })
    expect(instance(id)).toMatchObject({ x: 123.5, y: 77 })
  })

  it('turns a template into a new model, in one undo step', () => {
    const id = store().placeFurniture({ template: 0 })
    const model = scene().models.find((m) => m.id === instance(id)?.modelId)
    expect(model).toMatchObject({ name: TEMPLATES[0].name })
    expect(store().history.past).toHaveLength(1)
    store().undo()
    expect(scene()).toEqual(emptyScene())
  })

  it('ignores an unknown model or template', () => {
    expect(store().placeFurniture({ modelId: 'missing' })).toBeUndefined()
    expect(store().placeFurniture({ template: 99 })).toBeUndefined()
    expect(store().history.past).toHaveLength(0)
  })
})

describe('editing an instance', () => {
  it('moves an instance to the millimeter, without changing its model', () => {
    const { id, modelId } = firstInstance()
    const modelsBefore = scene().models
    store().moveInstance(id, 100.04, 120.26)
    expect(instance(id)).toMatchObject({ x: 100, y: 120.3, modelId })
    expect(scene().models).toBe(modelsBefore)
  })

  it('snaps a move to the grid and to the room walls', () => {
    useLayoutStore.setState({ scene: emptyScene() })
    const id = store().placeFurniture({ modelId: 'box' }) ?? ''
    store().moveInstance(id, 123, 77, { grid: 25 })
    expect(instance(id)).toMatchObject({ x: 125, y: 75 })
    store().moveInstance(id, 55, 100, { grid: 10 })
    expect(instance(id)).toMatchObject({ x: 50 })
  })

  it('ignores a move to a non-finite position or to the same place', () => {
    const { id, x, y } = firstInstance()
    store().moveInstance(id, Number.NaN, 10)
    store().moveInstance(id, x, y)
    expect(store().history.past).toHaveLength(0)
  })

  it('rotates an instance and keeps the angle within [0, 360)', () => {
    const { id, rotation } = firstInstance()
    store().rotateInstance(id, -rotation - 15)
    expect(instance(id)?.rotation).toBe(345)
    store().rotateInstance(id, 30)
    expect(instance(id)?.rotation).toBe(15)
    store().rotateInstance(id, 360)
    expect(store().history.past).toHaveLength(2)
  })

  it('duplicates an instance next to the original, sharing its model', () => {
    const original = firstInstance()
    const copyId = store().duplicateInstance(original.id)
    expect(instance(copyId)).toMatchObject({
      modelId: original.modelId,
      x: original.x + DUPLICATE_OFFSET,
      y: original.y + DUPLICATE_OFFSET,
      rotation: original.rotation,
    })
    expect(copyId).not.toBe(original.id)
  })

  it('removes an instance but keeps its model in the catalog', () => {
    const { id, modelId } = firstInstance()
    store().removeInstance(id)
    expect(instance(id)).toBeUndefined()
    expect(scene().models.some((m) => m.id === modelId)).toBe(true)
  })

  it('detaches an instance onto its own copy of the model', () => {
    const original = firstInstance()
    const other = store().duplicateInstance(original.id)
    const model = scene().models.find((m) => m.id === original.modelId)
    const copyId = store().detachInstance(original.id)
    const copy = scene().models.find((m) => m.id === copyId)
    expect(copy).toMatchObject({ ...model, id: copyId, name: `${model?.name} (copy)` })
    expect(instance(original.id)?.modelId).toBe(copyId)
    expect(instance(other)?.modelId).toBe(original.modelId)
  })

  it('keeps the name of a detached copy within 60 characters', () => {
    const { id, modelId } = firstInstance()
    expect(store().updateModel(modelId, { ...sofa, name: 'x'.repeat(60) })).toBeUndefined()
    const copyId = store().detachInstance(id)
    const name = scene().models.find((m) => m.id === copyId)?.name ?? ''
    expect(name).toHaveLength(60)
    expect(name.endsWith(' (copy)')).toBe(true)
  })

  it('does nothing for an unknown instance', () => {
    store().moveInstance('missing', 1, 1)
    store().rotateInstance('missing', 15)
    store().removeInstance('missing')
    expect(store().duplicateInstance('missing')).toBeUndefined()
    expect(store().detachInstance('missing')).toBeUndefined()
    expect(store().history.past).toHaveLength(0)
  })
})

describe('the catalog', () => {
  it('adds a model with the category color by default', () => {
    const result = store().addModel(sofa)
    expect(result.ok).toBe(true)
    const model = result.ok ? scene().models.find((m) => m.id === result.modelId) : undefined
    expect(model).toMatchObject({ name: 'Sofa', shape: 'box', color: '#6f97c4' })
    expect(result.ok && result.instanceId).toBeUndefined()
  })

  it('adds a model and places it in the same undo step', () => {
    useLayoutStore.setState({ scene: emptyScene() })
    const result = store().addModel(sofa, { place: true, grid: 10 })
    // The top edge (150 - 90 / 2 = 105) goes to the grid line at 110.
    expect(result.ok && instance(result.instanceId)).toMatchObject({ x: 200, y: 155 })
    expect(store().history.past).toHaveLength(1)
  })

  it.each([
    ['an empty name', { ...sofa, name: '  ' }, 'Give the furniture a name.'],
    ['a dimension out of range', { ...sofa, size: [0, 90, 80] }, 'Each dimension must be between 1 and 1000 cm.'],
    ['a missing dimension', { ...sofa, size: [Number.NaN, 90, 80] }, 'Each dimension must be between 1 and 1000 cm.'],
    [
      'a seat deeper than the sofa',
      { ...sofa, shape: 'angle', seatDepth: 100 },
      'The seat depth goes from 10 cm to the smaller of the two floor dimensions.',
    ],
    ['an invalid color', { ...sofa, color: 'blue' }, 'Pick a valid color.'],
    [
      'a seat depth below 10 cm, even for a box',
      { ...sofa, seatDepth: 5 },
      'The seat depth goes from 10 cm to the smaller of the two floor dimensions.',
    ],
  ])('rejects %s with a message', (_, input, error) => {
    const added = store().addModel(input)
    expect(added.ok ? undefined : formatMessage(added.error, 'metric')).toBe(error)
    expect(formatMessage(store().updateModel(firstInstance().modelId, input), 'metric')).toBe(error)
    expect(store().history.past).toHaveLength(0)
  })

  it('edits a model, which changes every instance of it', () => {
    const { id, modelId } = firstInstance()
    const copy = store().duplicateInstance(id)
    const color = scene().models.find((m) => m.id === modelId)?.color
    expect(store().updateModel(modelId, { ...sofa, size: [150, 60, 70] })).toBeUndefined()
    expect(scene().models.find((m) => m.id === modelId)).toMatchObject({ id: modelId, size: [150, 60, 70], color })
    expect(instance(id)?.modelId).toBe(modelId)
    expect(instance(copy)?.modelId).toBe(modelId)
  })

  it('fits the seat depth of a piece that becomes a corner sofa', () => {
    useLayoutStore.setState({ scene: emptyScene() })
    expect(store().updateModel('box', { shape: 'angle' })).toBeUndefined()
    expect(scene().models[0]).toMatchObject({ shape: 'angle', seatDepth: 25 })
    expect(store().updateModel('box', { shape: 'box' })).toBeUndefined()
    expect(store().updateModel('box', { shape: 'angle', seatDepth: 40 })).toBeUndefined()
    expect(scene().models[0]).toMatchObject({ shape: 'angle', seatDepth: 40 })
    expect(store().updateModel('box', { shape: 'box' })).toBeUndefined()
    // Fitted to the new size when the same edit changes it.
    expect(store().updateModel('box', { shape: 'angle', size: [300, 200, 80] })).toBeUndefined()
    expect(scene().models[0]).toMatchObject({ shape: 'angle', seatDepth: 40 })
    expect(store().updateModel('box', { shape: 'box', seatDepth: 90 })).toBeUndefined()
    expect(store().updateModel('box', { shape: 'angle', size: [40, 30, 80] })).toBeUndefined()
    expect(scene().models[0]).toMatchObject({ seatDepth: 15 })
  })

  it('rejects an edit that is not an object', () => {
    expect(store().updateModel(firstInstance().modelId, 'sofa')).toBe('Invalid furniture.')
  })

  it('keeps the fields that an edit leaves out', () => {
    const { modelId } = firstInstance()
    const before = scene().models.find((m) => m.id === modelId)
    expect(store().updateModel(modelId, { name: 'Renamed' })).toBeUndefined()
    expect(scene().models.find((m) => m.id === modelId)).toEqual({ ...before, name: 'Renamed' })
  })

  it('saves no undo step for an edit that changes nothing', () => {
    const { modelId } = firstInstance()
    const before = scene().models.find((m) => m.id === modelId)
    expect(store().updateModel(modelId, { ...before })).toBeUndefined()
    expect(store().updateRoom({ name: scene().room.name })).toBeUndefined()
    expect(store().updateRoom({})).toBeUndefined()
    expect(store().history.past).toHaveLength(0)
  })

  it('reports an edit of a model that no longer exists', () => {
    expect(store().updateModel('missing', sofa)).toBe('This furniture no longer exists.')
  })

  it('deletes a model with its instances in every layout', () => {
    const { modelId } = firstInstance()
    const other = { id: 'other', name: 'Other', instances: instances() }
    useLayoutStore.setState({ scene: { ...scene(), layouts: [...scene().layouts, other] } })
    store().deleteModel(modelId)
    expect(scene().models.some((m) => m.id === modelId)).toBe(false)
    for (const layout of scene().layouts) expect(layout.instances.some((i) => i.modelId === modelId)).toBe(false)
    expect(SceneSchema.safeParse(scene()).success).toBe(true)
  })

  it('ignores the deletion of an unknown model', () => {
    store().deleteModel('missing')
    expect(store().history.past).toHaveLength(0)
  })
})

describe('the room', () => {
  const room = { name: 'Bedroom', length: 300, width: 280, height: 240 }

  it('starts over with an empty room and an empty catalog, in one undo step', () => {
    const before = scene()
    expect(store().createRoom(room)).toBeUndefined()
    expect(scene().room).toMatchObject({ name: 'Bedroom', height: 240, walls: [], openings: [] })
    expect(roomSize(scene().room)).toEqual({ length: 300, width: 280 })
    expect(instances()).toEqual([])
    expect(scene().models).toEqual([])
    expect(SceneSchema.safeParse(scene()).success).toBe(true)
    expect(store().history.past).toHaveLength(1)
    store().undo()
    expect(scene()).toBe(before)
  })

  it('names a new room "My room" by default', () => {
    store().createRoom({ ...room, name: '  ' })
    expect(scene().room.name).toBe('My room')
  })

  it.each([
    [{ ...room, length: 40 }, 'Length and width must be between 50 and 3000 cm.'],
    [{ ...room, width: 3001 }, 'Length and width must be between 50 and 3000 cm.'],
    [{ ...room, height: 100 }, 'The ceiling height must be between 150 and 600 cm.'],
    [{ ...room, height: 'high' }, 'The ceiling height must be between 150 and 600 cm.'],
  ])('rejects an invalid room with a message (%o)', (input, error) => {
    expect(formatMessage(store().createRoom(input), 'metric')).toBe(error)
    expect(formatMessage(store().updateRoom(input), 'metric')).toBe(error)
    expect(store().history.past).toHaveLength(0)
  })

  it('updates only the given fields of the room', () => {
    const before = scene().room
    expect(store().updateRoom({ width: 500 })).toBeUndefined()
    expect(scene().room).toMatchObject({ id: before.id, name: before.name, height: before.height })
    expect(roomSize(scene().room)).toEqual({ length: roomSize(before).length, width: 500 })
  })

  it('moves the windows of a shortened side back inside it', () => {
    const windowed = emptyScene()
    windowed.room.openings = [
      { id: 'o1', type: 'window', host: 'e0', position: 350, width: 80, height: 120, sill: 90 },
      { id: 'o2', type: 'window', host: 'e1', position: 150, width: 80, height: 120, sill: 90 },
    ]
    useLayoutStore.setState({ scene: windowed })
    store().updateRoom({ length: 200 })
    expect(scene().room.openings.map((o) => o.position)).toEqual([160, 150])
    expect(SceneSchema.safeParse(scene()).success).toBe(true)
  })
})

describe('importing a scene', () => {
  it('replaces the scene with valid JSON, as one undo step', () => {
    const before = scene()
    expect(store().importScene(JSON.stringify(emptyScene()))).toBeUndefined()
    expect(scene()).toEqual(emptyScene())
    store().undo()
    expect(scene()).toBe(before)
  })

  it('accepts parsed data as well as JSON text', () => {
    expect(store().importScene(emptyScene())).toBeUndefined()
    expect(scene().room.id).toBe('r')
  })

  it('returns the error and keeps the scene when the import is invalid', () => {
    const before = scene()
    expect(store().importScene('{not json')).toMatch(/^Invalid JSON/)
    expect(store().importScene({ room: {} })).toBe('room.outline, models or layouts is missing.')
    expect(scene()).toBe(before)
    expect(store().history.past).toHaveLength(0)
  })
})

describe('undo and redo', () => {
  it('undoes then redoes an action', () => {
    const { id, x } = firstInstance()
    store().moveInstance(id, x + 10, 50)
    store().undo()
    expect(instance(id)?.x).toBe(x)
    store().redo()
    expect(instance(id)?.x).toBe(x + 10)
  })

  it('does nothing when there is nothing to undo or redo', () => {
    const before = scene()
    store().undo()
    store().redo()
    expect(scene()).toBe(before)
  })

  it('clears the redo stack after a new action', () => {
    const { id } = firstInstance()
    store().rotateInstance(id, 15)
    store().undo()
    expect(store().history.future).toHaveLength(1)
    store().rotateInstance(id, 30)
    expect(store().history.future).toHaveLength(0)
  })

  it(`keeps at most ${HISTORY_LIMIT} undo steps`, () => {
    const { id } = firstInstance()
    for (let k = 0; k < HISTORY_LIMIT + 10; k++) store().moveInstance(id, k, 0)
    expect(store().history.past).toHaveLength(HISTORY_LIMIT)
    for (let k = 0; k < HISTORY_LIMIT + 10; k++) store().undo()
    expect(instance(id)?.x).toBe(9)
  })
})

describe('gestures', () => {
  it('makes a whole drag one undo step', () => {
    const { id, x, y } = firstInstance()
    store().beginGesture()
    for (let k = 1; k <= 5; k++) store().moveInstance(id, x + k, y)
    store().endGesture()
    expect(store().history.past).toHaveLength(1)
    store().undo()
    expect(instance(id)).toMatchObject({ x, y })
  })

  it('saves one step even if beginGesture is called twice', () => {
    const { id, x } = firstInstance()
    store().beginGesture()
    store().moveInstance(id, x + 1, 0)
    store().beginGesture()
    store().moveInstance(id, x + 2, 0)
    store().endGesture()
    expect(store().history.past).toHaveLength(1)
    store().undo()
    expect(instance(id)?.x).toBe(x)
  })

  it('ignores undo and redo during a gesture, which stays one step', () => {
    const { id, x } = firstInstance()
    store().rotateInstance(id, 15)
    store().beginGesture()
    store().moveInstance(id, x + 10, 0)
    store().undo()
    store().redo()
    store().moveInstance(id, x + 20, 0)
    store().endGesture()
    expect(instance(id)?.x).toBe(x + 20)
    expect(store().history.past).toHaveLength(2)
    store().undo()
    expect(instance(id)?.x).toBe(x)
  })

  it('records actions again after the gesture ends', () => {
    const { id } = firstInstance()
    store().beginGesture()
    store().rotateInstance(id, 15)
    store().endGesture()
    store().rotateInstance(id, 15)
    expect(store().history.past).toHaveLength(2)
    expect(store().gestureStart).toBeNull()
  })

  it('saves no undo step for a gesture that changes nothing', () => {
    const { id, x, y } = firstInstance()
    store().beginGesture()
    store().moveInstance(id, x + 10, y)
    store().moveInstance(id, x, y)
    store().endGesture()
    expect(store().history.past).toHaveLength(0)
    store().beginGesture()
    store().endGesture()
    expect(store().history.past).toHaveLength(0)
  })

  it('saves the scene once, when the gesture ends', () => {
    const { id, x, y } = firstInstance()
    const before = localStorage.getItem(SCENE_STORAGE_KEY)
    store().beginGesture()
    store().moveInstance(id, x + 10, y)
    store().moveInstance(id, x + 20, y)
    expect(localStorage.getItem(SCENE_STORAGE_KEY)).toBe(before)
    store().endGesture()
    expect(JSON.parse(localStorage.getItem(SCENE_STORAGE_KEY) ?? 'null').state.scene).toEqual(scene())
  })
})

describe('persistence', () => {
  const saved = () => JSON.parse(localStorage.getItem(SCENE_STORAGE_KEY) ?? 'null')

  it('saves the scene, without the history, after each action', () => {
    store().rotateInstance(firstInstance().id, 15)
    expect(saved()).toEqual({ state: { scene: scene() }, version: 1 })
  })

  it('reloads a saved scene', async () => {
    localStorage.setItem(SCENE_STORAGE_KEY, JSON.stringify({ state: { scene: emptyScene() }, version: 1 }))
    await useLayoutStore.persist.rehydrate()
    expect(scene()).toEqual(emptyScene())
  })

  it('repairs a saved scene through the tolerant parser', async () => {
    const broken = { ...emptyScene(), models: [{ ...emptyScene().models[0], color: 'nope' }] }
    localStorage.setItem(SCENE_STORAGE_KEY, JSON.stringify({ state: { scene: broken }, version: 1 }))
    await useLayoutStore.persist.rehydrate()
    expect(scene().models[0].color).toBe('#a0928a')
  })

  it.each([
    ['corrupted JSON', '{oops'],
    ['an unreadable scene', JSON.stringify({ state: { scene: { room: 1 } }, version: 1 })],
    ['no scene', JSON.stringify({ state: {}, version: 1 })],
    ['another version', JSON.stringify({ state: { scene: emptyScene() }, version: 2 })],
  ])('falls back to the demo scene on %s', async (_, value) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    localStorage.setItem(SCENE_STORAGE_KEY, value)
    await useLayoutStore.persist.rehydrate()
    expect(scene()).toBe(initial.scene)
    vi.restoreAllMocks()
  })
})
