import { SceneSchema, type Scene } from '@/domain/scene'
import { wallLength } from '@/domain/geometry/walls'
import { formatMessage } from '@/lib/units'
import { useLayoutStore } from './layout-store'

const initial = useLayoutStore.getState()
const store = () => useLayoutStore.getState()
const walls = () => store().scene.room.walls
const openings = () => store().scene.room.openings
const steps = () => store().history.past.length

/** A 400 × 300 room with a 200 cm full wall `w` that holds one window, and a curved wall `c`. */
const walledScene = (): Scene => ({
  version: 1,
  room: {
    id: 'r',
    name: 'Room',
    outline: [[0, 0], [400, 0], [400, 300], [0, 300]],
    height: 250,
    walls: [
      { id: 'w', type: 'full', a: [100, 100], b: [300, 100], thickness: 10, height: 250, bulge: 0 },
      { id: 'c', type: 'curved', a: [100, 200], b: [300, 200], thickness: 10, height: 250, bulge: 50 },
    ],
    openings: [{ id: 'o', type: 'window', host: 'w', position: 140, width: 100, height: 120, sill: 90 }],
  },
  models: [],
  layouts: [{ id: 'l', name: 'Current', instances: [] }],
  currentLayout: 'l',
})

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState({ ...initial, scene: walledScene() }, true)
})

afterEach(() => {
  // Whatever the action, the saved scene must load again.
  expect(SceneSchema.safeParse(store().scene).error).toBeUndefined()
})

describe('addWall', () => {
  it('builds a wall in one undo step and returns its id', () => {
    const id = store().addWall('half', [10, 10.04], [10, 90])
    expect(walls()[2]).toMatchObject({ id, type: 'half', a: [10, 10], b: [10, 90], height: 110 })
    expect(steps()).toBe(1)
  })

  it('refuses a wall under 10 cm or longer than any room', () => {
    expect(store().addWall('full', [0, 0], [9, 0])).toBeUndefined()
    expect(store().addWall('full', [0, 0], [9000, 0])).toBeUndefined()
    expect(steps()).toBe(0)
  })
})

describe('moveWall', () => {
  it('moves both ends and keeps the windows', () => {
    store().moveWall('w', 50, 80)
    expect(walls()[0]).toMatchObject({ a: [50, 80], b: [250, 80] })
    expect(openings()[0]).toMatchObject({ position: 140, width: 100 })
    expect(steps()).toBe(1)
  })

  it('ignores a move to the same place, an unknown wall and an invalid position', () => {
    store().moveWall('w', 100, 100)
    store().moveWall('missing', 0, 0)
    store().moveWall('w', Number.NaN, 0)
    expect(steps()).toBe(0)
  })
})

describe('updateWall', () => {
  it('edits the dimensions, one undo step each', () => {
    expect(store().updateWall('c', { length: 150 })).toBeUndefined()
    expect(store().updateWall('c', { thickness: 20 })).toBeUndefined()
    expect(store().updateWall('c', { height: 90 })).toBeUndefined()
    expect(store().updateWall('c', { bulge: -60 })).toBeUndefined()
    expect(store().updateWall('c', { a: [90, 200] })).toBeUndefined()
    expect(walls()[1]).toMatchObject({ a: [90, 200], b: [250, 200], thickness: 20, height: 90, bulge: -60 })
    expect(steps()).toBe(5)
  })

  it('saves no undo step when nothing changes', () => {
    expect(store().updateWall('c', { length: 200, bulge: 50, type: 'curved' })).toBeUndefined()
    expect(steps()).toBe(0)
  })

  it('keeps the bulge within a wall that gets shorter', () => {
    store().updateWall('c', { length: 30 })
    expect(walls()[1].bulge).toBe(30)
  })

  it('gives a new type its default height and bulge', () => {
    store().updateWall('c', { type: 'half' })
    expect(walls()[1]).toMatchObject({ type: 'half', height: 110, bulge: 0 })
    store().updateWall('c', { type: 'curved' })
    expect(walls()[1]).toMatchObject({ type: 'curved', height: 250, bulge: 50 })
  })

  it.each([
    [{ length: 5 }, 'The length must be between 10 and 4300 cm.'],
    [{ b: [105, 200] }, 'The length must be between 10 and 4300 cm.'],
    [{ thickness: 1 }, 'The thickness must be between 2 and 60 cm.'],
    [{ height: Number.NaN }, 'The height must be between 1 and 600 cm.'],
    [{ bulge: 201 }, 'The bulge must be between -200 and 200 cm.'],
    [{ a: [Number.NaN, 0] }, 'Enter a number.'],
  ])('refuses %o with a message', (input, message) => {
    expect(formatMessage(store().updateWall('c', input), 'metric')).toBe(message)
    expect(steps()).toBe(0)
  })

  it('refuses to edit a wall that is gone', () => {
    expect(store().updateWall('missing', { length: 100 })).toBe('This wall no longer exists.')
  })

  it('only lets a full wall hold windows', () => {
    expect(store().updateWall('w', { type: 'half' })).toMatch(/Remove the windows and doors of this wall first/)
    expect(formatMessage(store().updateWall('w', { length: 15 }), 'metric')).toBe('A wall with windows or doors must be at least 20 cm long.')
  })

  it('keeps the windows inside a wall that gets shorter', () => {
    store().updateWall('w', { length: 120 })
    expect(openings()[0]).toMatchObject({ width: 100, position: 70 })
  })

  it('gives a window its size back when the wall is made longer again in the same drag', () => {
    store().beginGesture()
    store().updateWall('w', { b: [150, 100] })
    expect(openings()[0].width).toBe(50)
    store().updateWall('w', { b: [320, 100] })
    store().endGesture()
    expect(openings()[0]).toMatchObject({ width: 100, position: 140 })
    expect(steps()).toBe(1)
  })

  it('gives a curve its bulge back when the wall is made longer again in the same drag', () => {
    store().beginGesture()
    store().updateWall('c', { b: [120, 200] })
    expect(walls()[1].bulge).toBe(20)
    store().updateWall('c', { b: [300, 200] })
    expect(walls()[1].bulge).toBe(50)
    store().updateWall('c', { bulge: 70 })
    store().endGesture()
    expect(walls()[1].bulge).toBe(70)
  })

  it('edits an imported wall that is out of the limits', () => {
    const scene = walledScene()
    scene.room.walls[1] = { ...scene.room.walls[1], b: [105, 200], bulge: 0 }
    useLayoutStore.setState({ scene })
    expect(store().updateWall('c', { thickness: 12 })).toBeUndefined()
    expect(wallLength(walls()[1])).toBe(5)
  })
})

describe('flipWall, duplicateWall and deleteWall', () => {
  it('curves to the other side, and leaves a straight wall alone', () => {
    store().flipWall('c')
    expect(walls()[1].bulge).toBe(-50)
    store().flipWall('w')
    expect(steps()).toBe(1)
  })

  it('copies a wall beside the original, without its windows', () => {
    const id = store().duplicateWall('w')
    expect(walls()[2]).toMatchObject({ id, a: [120, 120], b: [320, 120] })
    expect(openings()).toHaveLength(1)
    expect(store().duplicateWall('missing')).toBeUndefined()
  })

  it('deletes a wall with its windows, and undo brings both back', () => {
    store().deleteWall('w')
    expect(walls().map((w) => w.id)).toEqual(['c'])
    expect(openings()).toHaveLength(0)
    store().undo()
    expect(walls()).toHaveLength(2)
    expect(openings()).toHaveLength(1)
    store().deleteWall('missing')
    expect(steps()).toBe(0)
  })
})

// The scene is checked after each test: no wall may be out of the room.
describe('staying in the room', () => {
  it('shortens a wall built past the outer walls', () => {
    store().addWall('full', [100, 50], [600, 50])
    expect(walls()[2].b[0]).toBeLessThanOrEqual(400)
    expect(store().addWall('full', [500, 50], [600, 50])).toBeDefined()
  })

  it('stops a moved wall at the outer walls', () => {
    store().moveWall('w', 900, -50)
    expect(walls()[0]).toMatchObject({ a: [200, 0], b: [400, 0] })
    store().moveWall('w', 210, 0)
    expect(steps()).toBe(1)
  })

  it.each([{ b: [450, 100] }, { length: 310 }, { a: [100, -5] }])('refuses %o typed in the inspector', (input) => {
    expect(store().updateWall('w', input)).toBe('The wall must stay inside the room.')
    expect(steps()).toBe(0)
  })

  it('refuses a typed bulge that goes out, but flattens the arc when its ends come near an outer wall', () => {
    expect(store().updateWall('c', { bulge: 150 })).toBe('The wall must stay inside the room.')
    expect(store().updateWall('c', { a: [100, 280], b: [300, 280] })).toBeUndefined()
    expect(walls()[1].bulge).toBeCloseTo(20, 0)
  })

  it('moves a wall whose flipped arc would go out', () => {
    store().moveWall('c', 100, 10)
    store().flipWall('c')
    expect(walls()[1]).toMatchObject({ a: [100, 50], b: [300, 50], bulge: -50 })
  })

  it('copies a wall of the bottom right corner to the other side', () => {
    store().moveWall('w', 200, 300)
    store().duplicateWall('w')
    expect(walls()[2]).toMatchObject({ a: [180, 280], b: [380, 280] })
  })

  it('brings the walls back, with their windows, when the room shrinks', () => {
    expect(store().updateRoom({ length: 150, width: 150 })).toBeUndefined()
    expect(walls()[0]).toMatchObject({ a: [0, 100], b: [150, 100] })
    expect(openings()[0]).toMatchObject({ width: 100, position: 100 })
    expect(steps()).toBe(1)
  })

  it('brings the walls of an imported scene back', () => {
    const scene = walledScene()
    scene.room.walls[0] = { ...scene.room.walls[0], a: [300, 500], b: [500, 500] }
    expect(store().importScene(scene)).toBeUndefined()
    expect(walls()[0]).toMatchObject({ a: [200, 300], b: [400, 300] })
  })

  it('copies a wall that is almost in the corner to the side with more room', () => {
    store().moveWall('w', 199, 299)
    store().duplicateWall('w')
    expect(walls()[2]).toMatchObject({ a: [179, 279] })
  })

  it('does not copy a wall that fills the room over itself', () => {
    const id = store().addWall('full', [0, 0], [400, 300]) ?? ''
    expect(store().duplicateWall(id)).toBeUndefined()
    expect(walls()).toHaveLength(3)
  })

  it('bends a wall along an outer wall towards the room when it becomes curved', () => {
    const id = store().addWall('full', [100, 300], [300, 300]) ?? ''
    store().updateWall(id, { type: 'curved' })
    expect(walls()[2]).toMatchObject({ type: 'curved', a: [100, 300], bulge: -50 })
  })

  it('moves a wall that gets thicker away from the outer wall', () => {
    const id = store().addWall('full', [100, 0], [300, 0]) ?? ''
    expect(store().updateWall(id, { thickness: 30 })).toBeUndefined()
    expect(walls()[2]).toMatchObject({ a: [100, 3], b: [300, 3], thickness: 30 })
  })

  it('keeps the arc of a curved wall that gets thicker against an outer wall', () => {
    const id = store().addWall('curved', [100, 0], [300, 0]) ?? ''
    expect(store().updateWall(id, { thickness: 40 })).toBeUndefined()
    expect(walls()[2]).toMatchObject({ bulge: 50, thickness: 40 })
    expect(walls()[2].a[1]).toBeGreaterThan(0)
    expect(walls()[2].a[1]).toBeLessThan(2)
  })
})
