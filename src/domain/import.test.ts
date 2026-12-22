import artifactExport from './__fixtures__/artifact-export.json'
import { CATEGORIES, demoScene } from './catalog'
import { parseScene, parseSceneJson, serializeScene } from './import'
import { ROOM_LIMITS, rectangleOutline } from './room'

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

  it('maps window fields, fits them in their wall, and drops broken walls and windows', () => {
    expect(scene.room.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3'])
    // o2 is 5000 cm wide on the 200 cm wall w1: narrowed to the wall, then centered on it.
    expect(scene.room.openings).toEqual([
      { id: 'o1', type: 'window', host: 'e0', position: 210, width: 120, height: 130, sill: 90 },
      { id: 'o2', type: 'window', host: 'w1', position: 100, width: 200, height: 120, sill: 0 },
    ])
  })

  it('drops the prototype fields mobler does not use', () => {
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

describe('parseScene repairs references', () => {
  const box = (id: string) => ({ id, name: id, size: [50, 50, 50] })
  const base = () => ({
    room: {
      outline: [[0, 0], [400, 0], [400, 300], [0, 300]],
      walls: [
        { id: 'w1', type: 'full', a: [100, 0], b: [100, 200] },
        { id: 'w2', type: 'half', a: [200, 0], b: [200, 200] },
      ],
      openings: [{ id: 'o1', host: 'e0', position: 100 }],
    },
    models: [box('m1'), box('m2')],
    layouts: [{ id: 'l1', instances: [{ id: 'i1', modelId: 'm1', x: 10, y: 10 }] }],
    currentLayout: 'l1',
  })

  function parse(input: unknown) {
    const result = parseScene(input)
    if (!result.ok) throw new Error(result.error)
    return result.scene
  }

  it('gives a fresh id to a repeated instance id and keeps the first one', () => {
    const input = base()
    input.layouts[0].instances.push({ id: 'i1', modelId: 'm2', x: 0, y: 0 })
    const [first, second] = parse(input).layouts[0].instances
    expect(first).toMatchObject({ id: 'i1', modelId: 'm1' })
    expect(second.modelId).toBe('m2')
    expect(second.id).not.toBe('i1')
  })

  it('keeps the same instance id in two different layouts', () => {
    const input = base()
    input.layouts.push({ id: 'l2', instances: [{ id: 'i1', modelId: 'm1', x: 0, y: 0 }] })
    expect(parse(input).layouts.map((l) => l.instances[0].id)).toEqual(['i1', 'i1'])
  })

  it('gives a fresh id to repeated model, layout, wall and window ids', () => {
    const input = base()
    input.models.push(box('m1'))
    input.layouts.push({ id: 'l1', instances: [] })
    input.room.walls.push({ id: 'w1', type: 'full', a: [0, 100], b: [100, 100] })
    input.room.openings.push({ id: 'o1', host: 'e1', position: 50 })
    const scene = parse(input)
    const ids = (items: { id: string }[]) => new Set(items.map((x) => x.id)).size
    expect(ids(scene.models)).toBe(3)
    expect(ids(scene.layouts)).toBe(2)
    expect(ids(scene.room.walls)).toBe(3)
    expect(ids(scene.room.openings)).toBe(2)
    expect(scene.models[0].id).toBe('m1')
    expect(scene.currentLayout).toBe('l1')
  })

  it('drops a wall without length', () => {
    const input = structuredClone(artifactExport)
    input.room.walls[0].b = [...input.room.walls[0].a]
    input.room.walls[0].id = 'dot'
    expect(parse(input).room.walls.map((w) => w.id)).not.toContain('dot')
  })

  it('renames a wall whose id is a room side', () => {
    const input = base()
    input.room.walls[0].id = 'e1'
    expect(parse(input).room.walls[0].id).not.toBe('e1')
  })

  it('drops an instance of an unknown model', () => {
    const input = base()
    input.layouts[0].instances.push({ id: 'i2', modelId: 'deleted', x: 0, y: 0 })
    expect(parse(input).layouts[0].instances.map((i) => i.id)).toEqual(['i1'])
  })

  it('falls back to the first layout when currentLayout names no layout', () => {
    expect(parse({ ...base(), currentLayout: 'missing' }).currentLayout).toBe('l1')
  })

  it('drops a window on an unknown wall or on a wall that is not full', () => {
    const input = base()
    input.room.openings.push(
      { id: 'o2', host: 'w1', position: 50 },
      { id: 'o3', host: 'w2', position: 50 },
      { id: 'o4', host: 'missing', position: 50 },
    )
    expect(parse(input).room.openings.map((o) => o.id)).toEqual(['o1', 'o2'])
  })
})

describe('parseScene repairs the room outline and the windows', () => {
  const input = (outline: unknown[], openings: unknown[] = []) => ({
    room: { outline, openings, walls: [{ id: 'w1', type: 'full', a: [100, 50], b: [100, 60] }] },
    models: [],
    layouts: [{ id: 'l1', instances: [] }],
  })

  function parse(value: unknown) {
    const result = parseScene(value)
    if (!result.ok) throw new Error(result.error)
    return result.scene
  }

  it('rebuilds a rectangle from 0,0 out of an offset or non-rectangular outline', () => {
    expect(parse(input([[100, 100], [500, 100], [500, 400], [100, 400]])).room.outline).toEqual(rectangleOutline(500, 400))
    expect(parse(input([[0, 0], [300, 0], [150, 200]])).room.outline).toEqual(rectangleOutline(300, 200))
  })

  it('clamps the sides of the room to ROOM_LIMITS', () => {
    expect(parse(input([[0, 0], [5000, 0], [5000, 10], [0, 10]])).room.outline).toEqual(
      rectangleOutline(ROOM_LIMITS.side.max, ROOM_LIMITS.side.min),
    )
    expect(parse(input(['x', 'y', 'z'])).room.outline).toEqual(rectangleOutline(ROOM_LIMITS.side.min, ROOM_LIMITS.side.min))
  })

  it('moves a window back inside its wall', () => {
    const outline = rectangleOutline(420, 300)
    const scene = parse(
      input(outline, [
        { id: 'o1', host: 'e0', position: 900, width: 120 },
        { id: 'o2', host: 'e1', position: -50, width: 100 },
      ]),
    )
    expect(scene.room.openings.map((o) => [o.position, o.width])).toEqual([
      [360, 120],
      [50, 100],
    ])
  })

  it('keeps a door, repairs its fields, and reads an opening without a type as a window', () => {
    const { room } = parse(
      input(rectangleOutline(400, 300), [
        { id: 'd1', type: 'door', host: 'e0', position: 100, width: 90, height: 210, sill: 0, hinge: 'end', swing: 'left' },
        { id: 'd2', type: 'door', host: 'e1', position: 100, sill: 50, hinge: 'top', swing: 3 },
        { id: 'o1', host: 'e2', position: 100 },
      ]),
    )
    expect(room.openings).toEqual([
      { id: 'd1', type: 'door', host: 'e0', position: 100, width: 90, height: 210, sill: 0, hinge: 'end', swing: 'left' },
      { id: 'd2', type: 'door', host: 'e1', position: 100, width: 83, height: 204, sill: 0, hinge: 'start', swing: 'right' },
      { id: 'o1', type: 'window', host: 'e2', position: 100, width: 100, height: 120, sill: 90 },
    ])
  })

  it('drops a window on a wall shorter than the narrowest window', () => {
    expect(parse(input(rectangleOutline(400, 300), [{ id: 'o1', host: 'w1', position: 5 }])).room.openings).toEqual([])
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
