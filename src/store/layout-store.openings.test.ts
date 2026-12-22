import { demoScene } from '@/domain/catalog'
import { rectangleOutline } from '@/domain/room'
import { SceneSchema } from '@/domain/scene'
import { formatMessage } from '@/lib/units'
import { useLayoutStore } from './layout-store'
import { selectBuildableOpenings, selectDoorBlockers, selectDoorways, selectHostSegments, selectIssues, selectOpeningProblems } from './selectors'

const initial = useLayoutStore.getState()
const store = () => useLayoutStore.getState()
const openings = () => store().scene.room.openings
const steps = () => store().history.past.length
/** Adds a 100 cm window to the top wall of the room, 400 cm long. */
const add = (position = 100) => store().addOpening('e0', position) ?? ''

beforeEach(() => {
  localStorage.clear()
  const scene = demoScene()
  useLayoutStore.setState({ ...initial, scene: { ...scene, room: { ...scene.room, outline: rectangleOutline(400, 300) } } }, true)
})

afterEach(() => {
  // Whatever the action, the saved scene must load again.
  expect(SceneSchema.safeParse(store().scene).error).toBeUndefined()
})

describe('addOpening', () => {
  it('sets a window in a wall, as one undo step', () => {
    const id = store().addOpening('e1', 104, { grid: 10 })
    expect(openings()).toEqual([{ id, type: 'window', host: 'e1', position: 100, width: 100, height: 120, sill: 90 }])
    expect(steps()).toBe(1)
    store().undo()
    expect(openings()).toEqual([])
  })

  it('needs a wall that can hold windows', () => {
    const half = store().addWall('half', [100, 100], [300, 100]) ?? ''
    const before = store().scene
    expect(store().addOpening(half, 100)).toBeUndefined()
    expect(store().addOpening('missing', 100)).toBeUndefined()
    expect(store().addOpening('e0', Number.NaN)).toBeUndefined()
    expect(store().scene).toBe(before)
  })
})

describe('moveOpening and resizeOpening', () => {
  it('slide and stretch a window along its wall', () => {
    const id = add()
    store().moveOpening(id, 203, { grid: 10 })
    expect(openings()[0].position).toBe(200)
    store().resizeOpening(id, 'end', 299, { grid: 10 })
    expect(openings()[0]).toMatchObject({ position: 225, width: 150 })
  })

  it('make one undo step of a drag, and none when nothing changes', () => {
    const id = add()
    store().beginGesture()
    for (const p of [120, 140, 160]) store().moveOpening(id, p)
    store().endGesture()
    expect(steps()).toBe(2)
    store().moveOpening(id, 160)
    store().moveOpening(id, Number.NaN)
    store().resizeOpening(id, 'end', Number.NaN)
    store().resizeOpening('missing', 'end', 100)
    expect(steps()).toBe(2)
  })
})

describe('updateOpening', () => {
  it('edits the dimensions and the position', () => {
    const id = add()
    expect(store().updateOpening(id, { width: 80, height: 200, sill: 0, position: 150 })).toBeUndefined()
    expect(openings()[0]).toMatchObject({ width: 80, height: 200, sill: 0, position: 150 })
    expect(steps()).toBe(2)
    expect(store().updateOpening(id, { width: 80 })).toBeUndefined()
    expect(steps()).toBe(2)
  })

  it('keeps a typed position to a tenth of a millimeter', () => {
    const id = add()
    store().updateOpening(id, { position: 123.45678 })
    expect(openings()[0].position).toBe(123.46)
  })

  it('moves a window made wider back inside its wall', () => {
    const id = add(50)
    expect(store().updateOpening(id, { width: 300 })).toBeUndefined()
    expect(openings()[0]).toMatchObject({ width: 300, position: 150 })
  })

  it.each([
    [{ width: 10 }, 'The width must be between 20 and 1000 cm.'],
    [{ width: 500 }, 'The window cannot be wider than its wall (400 cm).'],
    [{ height: Number.NaN }, 'The height must be between 20 and 600 cm.'],
    [{ sill: -1 }, 'The sill height must be between 0 and 600 cm.'],
    [{ position: 30 }, 'The center must be between 50 and 350 cm, so that the window stays in its wall.'],
    [{ position: 'left' }, 'Enter a number.'],
  ])('refuses %o', (input, message) => {
    const id = add()
    const before = store().scene
    expect(formatMessage(store().updateOpening(id, input), 'metric')).toBe(message)
    expect(store().scene).toBe(before)
  })

  it('accepts the rounded length of a diagonal wall', () => {
    const wall = store().addWall('full', [50, 50], [250, 151]) ?? ''
    const id = store().addOpening(wall, 100) ?? ''
    // The wall is 224.06 cm long, shown as 224.1.
    expect(store().updateOpening(id, { width: 224.1 })).toBeUndefined()
  })

  it('reports a window that no longer exists', () => {
    expect(store().updateOpening('missing', { width: 50 })).toBe('This opening no longer exists.')
  })
})

describe('duplicateOpening and deleteOpening', () => {
  it('copy a window beside the original, while its wall has some space left', () => {
    const id = add()
    const copy = store().duplicateOpening(id)
    expect(openings()[1]).toMatchObject({ id: copy, host: 'e0', position: 220, width: 100 })
    expect(selectOpeningProblems(store()).size).toBe(0)
    expect(store().duplicateOpening(id)).toBeDefined()
    expect(store().duplicateOpening(id)).toBeUndefined()
    expect(store().duplicateOpening('missing')).toBeUndefined()
    expect(steps()).toBe(3)
  })

  it('delete a window', () => {
    const id = add()
    store().deleteOpening('missing')
    expect(steps()).toBe(1)
    store().deleteOpening(id)
    expect(openings()).toEqual([])
  })
})

describe('window selectors', () => {
  it('report the problems, and leave those windows out of the walls to build', () => {
    const [a, b] = [add(100), add(150)]
    const other = store().addOpening('e1', 100) ?? ''
    expect([...selectOpeningProblems(store())]).toEqual([[a, 'overlap'], [b, 'overlap']])
    expect([...selectBuildableOpenings(store()).keys()]).toEqual(['e1'])
    store().moveOpening(b, 300)
    expect(selectBuildableOpenings(store()).get('e0')?.map((o) => o.id)).toEqual([a, b])
    store().updateRoom({ height: 200 })
    expect(selectOpeningProblems(store()).get(other)).toBe('above-ceiling')
    expect(selectBuildableOpenings(store())).toBe(selectBuildableOpenings(store()))
  })

  it('keep the same objects for the walls that did not change', () => {
    add()
    const right = store().addOpening('e1', 100) ?? ''
    const read = (host: string) => [selectBuildableOpenings(store()).get(host), selectHostSegments(store()).get(host)]
    const [[topWindows, topWall], [rightWindows, rightWall]] = [read('e0'), read('e1')]
    store().moveOpening(right, 200)
    expect(read('e0')[0]).toBe(topWindows)
    expect(read('e0')[1]).toBe(topWall)
    expect(read('e1')[0]).not.toBe(rightWindows)
    expect(read('e1')[1]).toBe(rightWall)
    store().updateRoom({ width: 350 })
    expect(read('e0')[1]).toBe(topWall)
    expect(read('e1')[1]).toMatchObject({ length: 350 })
  })
})

describe('doors', () => {
  const addDoor = (host = 'e0', position = 100) => store().addOpening(host, position, { type: 'door' }) ?? ''

  it('are placed, moved and copied like windows', () => {
    const id = addDoor()
    expect(openings()).toEqual([{ id, type: 'door', host: 'e0', position: 100, width: 83, height: 204, sill: 0, hinge: 'start', swing: 'right' }])
    store().moveOpening(id, 120)
    store().updateOpening(id, { hinge: 'end' })
    store().duplicateOpening(id)
    expect(openings()[1]).toMatchObject({ type: 'door', position: 223, hinge: 'end' })
    expect(steps()).toBe(4)
  })

  it('change their hinges and their side, as one undo step each, but never leave the floor', () => {
    const id = addDoor()
    expect(store().updateOpening(id, { hinge: 'end' })).toBeUndefined()
    expect(store().updateOpening(id, { swing: 'left' })).toBeUndefined()
    expect(openings()[0]).toMatchObject({ hinge: 'end', swing: 'left' })
    expect(steps()).toBe(3)
    store().updateOpening(id, { hinge: 'end' })
    store().updateOpening(id, { sill: 50 })
    expect(openings()[0].sill).toBe(0)
    expect(steps()).toBe(3)
    expect(store().updateOpening(id, { hinge: 'middle' })).toBeDefined()
    expect(formatMessage(store().updateOpening(id, { width: 500 }), 'metric')).toBe('The door cannot be wider than its wall (400 cm).')
  })

  it('leave a window without hinges', () => {
    const id = add()
    store().updateOpening(id, { hinge: 'end' })
    expect(openings()[0]).not.toHaveProperty('hinge')
    expect(steps()).toBe(1)
  })

  it('warn about the furniture in their way, unless they open out of the room', () => {
    // Clears the demo furniture, then puts a chair in front of the door.
    store().createRoom({ name: 'Test', length: 400, width: 300, height: 250 }, { clearFurniture: true })
    const id = addDoor()
    const chair = store().placeFurniture({ template: 5 }, { x: 90, y: 40 }) ?? ''
    expect(selectIssues(store()).get(chair)).toEqual({ out: false, hit: false, wall: false, door: true })
    expect(selectDoorBlockers(id)(store())).toBe(1)
    expect(selectDoorBlockers(add(300))(store())).toBe(0)
    expect(selectDoorways(store())).toBe(selectDoorways(store()))
    store().updateOpening(id, { swing: 'left' })
    expect(selectIssues(store()).size).toBe(0)
    expect(selectDoorBlockers(id)(store())).toBe(0)
  })
})
