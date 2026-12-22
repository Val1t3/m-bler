import { SceneSchema, type Scene } from '@/domain/scene'
import { wallLength } from '@/domain/geometry/walls'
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
    expect(store().updateWall('c', input)).toBe(message)
    expect(steps()).toBe(0)
  })

  it('refuses to edit a wall that is gone', () => {
    expect(store().updateWall('missing', { length: 100 })).toBe('This wall no longer exists.')
  })

  it('only lets a full wall hold windows', () => {
    expect(store().updateWall('w', { type: 'half' })).toMatch(/Remove the windows of this wall first/)
    expect(store().updateWall('w', { length: 15 })).toBe('A wall with windows must be at least 20 cm long.')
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
