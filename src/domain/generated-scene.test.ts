import { CATEGORIES } from './catalog'
import { generatedScene } from './generated-scene'
import { furnitureBox } from './geometry/furniture'
import { parseScene } from './import'
import type { GeneratedRoom, Measurement } from './photo-room'
import { roomSize } from './room'

const room = { name: 'Office', length: 400, width: 300, height: 250 }
const empty: GeneratedRoom = { furniture: [], windows: [], doors: [], walls: [] }

const desk: GeneratedRoom['furniture'][number] = {
  key: 'desk',
  name: 'Desk',
  category: 'table',
  shape: 'box',
  width: 120,
  depth: 60,
  height: 75,
  color: '#aa8855',
  placements: [{ x: 200, y: 30, rotation: 0 }],
}
const window = { key: 'window', wall: 'top', offset: 100, width: 120, height: 130, sill: 90 } as const
const door = { key: 'door', wall: 'top', offset: 100, width: 80, height: 204, hinge: 'near', opensInward: true } as const

/** The scene as the store gets it: repaired and validated by the import. */
function build(generated: Partial<GeneratedRoom>, measurements: Measurement[] = []) {
  const result = parseScene(generatedScene(room, { ...empty, ...generated }, measurements))
  if (!result.ok) throw new Error(result.error)
  return result.scene
}

describe('generatedScene', () => {
  it('builds the room with the dimensions of the user', () => {
    const scene = build({})
    expect(scene.room).toMatchObject({ name: 'Office', height: 250 })
    expect(roomSize(scene.room)).toEqual({ length: 400, width: 300 })
    expect(scene.models).toEqual([])
  })

  it('shares one model between identical pieces', () => {
    const placements = [0, 90, 180, 270].map((rotation, k) => ({ x: 100 + k * 50, y: 150, rotation }))
    const scene = build({ furniture: [{ ...desk, placements }] })
    expect(scene.models).toHaveLength(1)
    expect(scene.layouts[0].instances).toMatchObject(placements.map((p) => ({ ...p, modelId: scene.models[0].id })))
  })

  it('puts the measurements of the user before the estimates', () => {
    const scene = build({ furniture: [desk], windows: [window], doors: [{ ...door, wall: 'left' }] }, [
      { itemKey: 'desk', dimension: 'width', value: 143.5 },
      { itemKey: 'window', dimension: 'sill', value: 84 },
      { itemKey: 'door', dimension: 'width', value: 73 },
      { itemKey: 'ghost', dimension: 'width', value: 10 },
    ])
    expect(scene.models[0].size).toEqual([143.5, 60, 75])
    expect(scene.room.openings).toMatchObject([{ width: 120, sill: 84 }, { width: 73 }])
  })

  it.each([
    ['top', 'e0', 100, 'start'],
    ['right', 'e1', 100, 'start'],
    ['bottom', 'e2', 300, 'end'],
    ['left', 'e3', 200, 'end'],
  ] as const)('sets windows and doors in the %s wall', (wall, host, position, hinge) => {
    expect(build({ windows: [{ ...window, wall }] }).room.openings).toMatchObject([{ type: 'window', host, position }])
    expect(build({ doors: [{ ...door, wall }] }).room.openings).toMatchObject([{ type: 'door', host, position, hinge, swing: 'right', sill: 0 }])
  })

  it('opens a door out of the room, with its hinges at the far end', () => {
    expect(build({ doors: [{ ...door, hinge: 'far', opensInward: false }] }).room.openings).toMatchObject([{ hinge: 'end', swing: 'left' }])
  })

  it('keeps an estimated window under the ceiling and inside its wall, but not a measured height', () => {
    const tall = { ...window, offset: 10, height: 220 }
    expect(build({ windows: [tall] }).room.openings).toMatchObject([{ position: 60, height: 160 }])
    expect(build({ windows: [tall] }, [{ itemKey: 'window', dimension: 'height', value: 200 }]).room.openings).toMatchObject([{ height: 200 }])
  })

  it('brings the furniture back inside the room, and centers what is larger', () => {
    const scene = build({
      furniture: [
        { ...desk, placements: [{ x: 395, y: -20, rotation: 90 }] },
        { ...desk, width: 500, placements: [{ x: 0, y: 150, rotation: 0 }] },
      ],
    })
    const [outside, large] = scene.layouts[0].instances
    const box = furnitureBox(outside, scene.models[0])
    expect(box.x2).toBeCloseTo(400)
    expect(box.y1).toBeCloseTo(0)
    expect(large).toMatchObject({ x: 200, y: 150 })
  })

  it('keeps the values that the scene would refuse within their limits', () => {
    const scene = build({
      furniture: [{ ...desk, name: '  ', shape: 'angle', width: 0, depth: 5000, seatDepth: 400, color: 'brown', placements: [{ x: 0, y: 0, rotation: -90 }] }],
      walls: [
        { x1: 200, y1: -50, x2: 200, y2: 150, thickness: 0, type: 'full' },
        { x1: 50, y1: 50, x2: 50, y2: 50, thickness: 10, type: 'half' },
      ],
    })
    expect(scene.models[0]).toMatchObject({ name: 'Furniture', size: [1, 1000, 75], color: CATEGORIES.table.color })
    expect(scene.layouts[0].instances[0].rotation).toBe(270)
    expect(scene.room.walls).toHaveLength(1)
    expect(scene.room.walls[0].thickness).toBe(2)
  })
})
