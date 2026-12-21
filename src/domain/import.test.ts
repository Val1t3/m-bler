import artifactExport from './__fixtures__/artifact-export.json'
import { CATEGORIES, demoScene } from './catalog'
import { parseScene, parseSceneJson, serializeScene } from './import'

describe('parseScene with a file exported by the prototype', () => {
  const result = parseScene(structuredClone(artifactExport))
  if (!result.ok) throw new Error(result.error)
  const { scene } = result

  it('keeps the room and the current layout', () => {
    expect(scene.room).toMatchObject({ id: 'living-room', name: 'Living room', height: 250 })
    expect(scene.currentLayout).toBe('current')
    expect(scene.layouts[0].instances).toHaveLength(3)
  })

  it('reads the categories, wall types and corner sofa fields, and maps an unknown category to other', () => {
    expect(scene.models.map((m) => m.category)).toEqual(['seating', 'seating', 'table', 'other'])
    expect(scene.models[1]).toMatchObject({ shape: 'angle', seatDepth: 95, returnSide: 'left', size: [260, 180, 85] })
    expect(scene.room.walls.map((w) => w.type)).toEqual(['full', 'half', 'curved'])
    expect(scene.room.walls[1]).toMatchObject({ thickness: 12, height: 105, bulge: 0 })
    expect(scene.room.walls[2].bulge).toBe(-40)
  })

  it('repairs what it can: colors, shapes, numbers, rotations', () => {
    expect(scene.models[1].color).toBe('#6f97c4')
    expect(scene.models[3]).toMatchObject({ shape: 'box', color: '#a0928a' })
    expect(scene.layouts[0].instances[1]).toMatchObject({ x: 350, rotation: 270 })
    expect(scene.layouts[0].instances[2].rotation).toBe(0)
  })

  it('maps window fields and clamps them, and drops broken walls and windows', () => {
    expect(scene.room.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3'])
    expect(scene.room.openings).toEqual([
      { id: 'o1', type: 'window', host: 'e0', position: 210, width: 120, height: 130, sill: 90 },
      { id: 'o2', type: 'window', host: 'w1', position: 60, width: 1000, height: 120, sill: 0 },
    ])
  })

  it('drops the prototype fields m-bler does not use', () => {
    expect(scene.models[0]).not.toHaveProperty('photo')
    expect(scene.models[0]).not.toHaveProperty('arm')
  })
})

describe('parseScene errors', () => {
  it.each([
    ['not an object', 42],
    ['no layouts', { room: { outline: [[0, 0], [1, 0], [1, 1]] }, models: [], layouts: [] }],
    ['an outline with two points', { room: { outline: [[0, 0], [1, 0]] }, models: [], layouts: [{ instances: [] }] }],
    ['a layout without instances', { room: { outline: [[0, 0], [1, 0], [1, 1]] }, models: [], layouts: [{}] }],
  ])('rejects %s', (_, input) => {
    expect(parseScene(input)).toEqual({ ok: false, error: 'room.outline, models or layouts is missing.' })
  })

  it('rejects a model without its three dimensions', () => {
    const input = { ...structuredClone(artifactExport), models: [{ id: 'm', name: 'X', size: [10, 10] }] }
    expect(parseScene(input)).toEqual({ ok: false, error: 'A piece of furniture has no size [width, depth, height].' })
  })

  it('replaces a color that is not a string with the category color', () => {
    const input = structuredClone(artifactExport)
    const models: Record<string, unknown>[] = input.models
    models[0] = { ...models[0], color: 42 }
    const result = parseScene(input)
    if (!result.ok) throw new Error(result.error)
    expect(result.scene.models[0].color).toBe(CATEGORIES.seating.color)
  })

  it('falls back to the defaults for values that are not English', () => {
    const input = structuredClone(artifactExport)
    const models: Record<string, unknown>[] = input.models
    const walls: Record<string, unknown>[] = input.room.walls
    models[1] = { ...models[1], category: 'assise', side: 'g' }
    walls[1] = { ...walls[1], type: 'demi' }
    const result = parseScene(input)
    if (!result.ok) throw new Error(result.error)
    expect(result.scene.models[1]).toMatchObject({ category: 'other', returnSide: 'right' })
    expect(result.scene.room.walls[1].type).toBe('full')
  })

  it('reports the path of a value the schema refuses', () => {
    const input = structuredClone(artifactExport)
    input.room.height = 90
    const result = parseScene(input)
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toMatch(/^Invalid value at room\.height/)
  })
})

describe('parseSceneJson and serializeScene', () => {
  it('round-trips a scene', () => {
    const scene = demoScene()
    expect(parseSceneJson(serializeScene(scene))).toEqual({ ok: true, scene })
  })

  it('reports invalid JSON', () => {
    const result = parseSceneJson('{ nope')
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toMatch(/^Invalid JSON: /)
  })

  it('falls back to the first layout and default names', () => {
    const result = parseScene({
      room: { outline: [[0, 0], [200, 0], [200, 200], [0, 200]], name: '  ' },
      models: [],
      layouts: [{ id: 'x y!', instances: [] }],
    })
    expect(result.ok && result.scene).toMatchObject({ currentLayout: 'xy', room: { name: 'Room', height: 250 } })
  })
})
