import { FurnitureDraftSchema, FurnitureModelSchema } from './furniture-model'
import { InstanceSchema, PlacementDraftSchema } from './instance'
import { OpeningSchema, isRoomSide, type Opening } from './opening'
import { ROOM_LIMITS, RoomDraftSchema, RoomSchema, rectangleOutline, roomSize } from './room'
import { SceneSchema, currentLayoutOf, type Scene } from './scene'
import { WallSchema, type Wall } from './wall'

const model = { id: 'm1', name: 'Sofa', category: 'seating', size: [210, 92, 80], color: '#6f97c4' }

describe('FurnitureModelSchema', () => {
  it('applies defaults for the shape, the corner sofa fields and the link', () => {
    expect(FurnitureModelSchema.parse(model)).toEqual({
      ...model,
      shape: 'box',
      seatDepth: 90,
      returnSide: 'right',
      link: '',
    })
  })

  it('trims the name and rejects an empty one', () => {
    expect(FurnitureModelSchema.parse({ ...model, name: '  Sofa  ' }).name).toBe('Sofa')
    expect(FurnitureModelSchema.safeParse({ ...model, name: '   ' }).success).toBe(false)
  })

  it.each([
    ['a size out of range', { size: [0, 92, 80] }],
    ['a size with two values', { size: [210, 92] }],
    ['an unknown category', { category: 'lighting' }],
    ['an unknown shape', { shape: 'pyramid' }],
    ['a named color', { color: 'red' }],
  ])('rejects %s', (_, patch) => {
    expect(FurnitureModelSchema.safeParse({ ...model, ...patch }).success).toBe(false)
  })
})

describe('InstanceSchema', () => {
  it('defaults the rotation to 0 and keeps it below 360', () => {
    expect(InstanceSchema.parse({ id: 'i', modelId: 'm', x: 1, y: 2 }).rotation).toBe(0)
    expect(InstanceSchema.safeParse({ id: 'i', modelId: 'm', x: 1, y: 2, rotation: 360 }).success).toBe(false)
  })
})

describe('PlacementDraftSchema', () => {
  it('accepts any subset of the position and the rotation', () => {
    expect(PlacementDraftSchema.parse({ x: 12.5 })).toEqual({ x: 12.5 })
    expect(PlacementDraftSchema.parse({ y: -3, rotation: 400 })).toEqual({ y: -3, rotation: 400 })
  })

  it.each([NaN, Infinity, '12'])('rejects %s with a message for the user', (x) => {
    const result = PlacementDraftSchema.safeParse({ x })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe('Enter a number.')
  })
})

describe('WallSchema and OpeningSchema', () => {
  it('applies the wall defaults', () => {
    expect(WallSchema.parse({ id: 'w', type: 'half', a: [0, 0], b: [100, 0] })).toMatchObject({
      thickness: 10,
      height: 110,
      bulge: 0,
    })
  })

  it('rejects a wall thinner than 2 cm', () => {
    expect(WallSchema.safeParse({ id: 'w', type: 'full', a: [0, 0], b: [1, 0], thickness: 1 }).success).toBe(false)
  })

  it('applies the window defaults', () => {
    expect(OpeningSchema.parse({ id: 'o', type: 'window', host: 'e0', position: 100 })).toEqual({
      id: 'o',
      type: 'window',
      host: 'e0',
      position: 100,
      width: 100,
      height: 120,
      sill: 90,
    })
  })

  it('applies the door defaults', () => {
    expect(OpeningSchema.parse({ id: 'd', type: 'door', host: 'e0', position: 100 })).toEqual({
      id: 'd', type: 'door', host: 'e0', position: 100, width: 83, height: 204, sill: 0, hinge: 'start', swing: 'right',
    })
  })

  it('rejects a door above the floor, and an unknown opening', () => {
    expect(OpeningSchema.safeParse({ id: 'd', type: 'door', host: 'e0', position: 100, sill: 10 }).success).toBe(false)
    expect(OpeningSchema.safeParse({ id: 'd', type: 'hatch', host: 'e0', position: 100 }).success).toBe(false)
  })

  it('recognizes the sides of the room', () => {
    expect(['e0', 'e3', 'w1', 'e4'].map(isRoomSide)).toEqual([true, true, false, false])
  })
})

describe('RoomSchema', () => {
  it('builds a rectangle and measures it', () => {
    const room = RoomSchema.parse({ id: 'r', name: 'Bedroom', outline: rectangleOutline(420, 360), height: 250 })
    expect(room.walls).toEqual([])
    expect(room.openings).toEqual([])
    expect(roomSize(room)).toEqual({ length: 420, width: 360 })
  })

  it.each([
    ['a triangle', [[0, 0], [300, 0], [150, 200]]],
    ['an offset rectangle', [[100, 100], [500, 100], [500, 400], [100, 400]]],
    ['a counterclockwise rectangle', [[0, 0], [0, 300], [400, 300], [400, 0]]],
    ['a side longer than the limit', rectangleOutline(ROOM_LIMITS.side.max + 1, 300)],
    ['a side shorter than the limit', rectangleOutline(400, ROOM_LIMITS.side.min - 1)],
  ])('rejects an outline that is %s', (_, outline) => {
    const result = RoomSchema.safeParse({ id: 'r', name: 'R', outline, height: 250 })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['outline'])
  })

  it('rejects a ceiling lower than 150 cm', () => {
    expect(RoomSchema.safeParse({ id: 'r', name: 'R', outline: rectangleOutline(100, 100), height: 140 }).success).toBe(
      false,
    )
  })
})

describe('SceneSchema', () => {
  const wall: Wall = { id: 'w1', type: 'full', a: [100, 0], b: [100, 200], thickness: 10, height: 110, bulge: 0 }
  const opening: Opening = { id: 'o1', type: 'window', host: 'e0', position: 100, width: 100, height: 120, sill: 90 }
  const scene = {
    version: 1,
    room: { id: 'r', name: 'R', outline: rectangleOutline(300, 300), height: 250 },
    models: [model],
    layouts: [
      { id: 'a', name: 'A', instances: [] },
      { id: 'b', name: 'B', instances: [{ id: 'i', modelId: 'm1', x: 0, y: 0 }] },
    ],
    currentLayout: 'b',
  }

  it('requires at least one layout', () => {
    expect(SceneSchema.safeParse({ ...scene, layouts: [] }).success).toBe(false)
  })

  it.each([
    ['a repeated model id', (s: Scene) => s.models.push({ ...s.models[0] }), ['models', 1, 'id']],
    ['a repeated layout id', (s: Scene) => s.layouts.push({ ...s.layouts[0] }), ['layouts', 2, 'id']],
    [
      'a repeated instance id in a layout',
      (s: Scene) => s.layouts[1].instances.push({ ...s.layouts[1].instances[0] }),
      ['layouts', 1, 'instances', 1, 'id'],
    ],
    [
      'an instance of an unknown model',
      (s: Scene) => (s.layouts[1].instances[0].modelId = 'missing'),
      ['layouts', 1, 'instances', 0, 'modelId'],
    ],
    ['an unknown current layout', (s: Scene) => (s.currentLayout = 'missing'), ['currentLayout']],
    [
      'a repeated wall id',
      (s: Scene) => s.room.walls.push({ ...wall }, { ...wall }),
      ['room', 'walls', 1, 'id'],
    ],
    ['a wall named like a room side', (s: Scene) => s.room.walls.push({ ...wall, id: 'e2' }), ['room', 'walls', 0, 'id']],
    [
      'a repeated window id',
      (s: Scene) => s.room.openings.push({ ...opening }, { ...opening }),
      ['room', 'openings', 1, 'id'],
    ],
    [
      'a window on an unknown wall',
      (s: Scene) => s.room.openings.push({ ...opening, host: 'missing' }),
      ['room', 'openings', 0, 'host'],
    ],
    [
      'a window on a half wall',
      (s: Scene) => {
        s.room.walls.push({ ...wall, type: 'half' })
        s.room.openings.push({ ...opening, host: wall.id })
      },
      ['room', 'openings', 0, 'host'],
    ],
    [
      'a window past the end of its wall',
      (s: Scene) => s.room.openings.push({ ...opening, position: 260 }),
      ['room', 'openings', 0, 'position'],
    ],
    [
      'a window before the start of its wall',
      (s: Scene) => s.room.openings.push({ ...opening, position: 40 }),
      ['room', 'openings', 0, 'position'],
    ],
    [
      'a window wider than its interior wall',
      (s: Scene) => {
        s.room.walls.push({ ...wall })
        s.room.openings.push({ ...opening, host: wall.id, width: 300 })
      },
      ['room', 'openings', 0, 'position'],
    ],
  ])('rejects %s', (_, mutate, path) => {
    const parsed = SceneSchema.parse(scene)
    mutate(parsed)
    const result = SceneSchema.safeParse(parsed)
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.path)).toEqual([path])
  })

  it('accepts a window on a room side or on an interior full wall', () => {
    const parsed = SceneSchema.parse(scene)
    parsed.room.walls.push({ ...wall })
    parsed.room.openings.push({ ...opening, host: 'e3' }, { ...opening, id: 'o2', host: wall.id })
    expect(SceneSchema.safeParse(parsed).success).toBe(true)
  })

  it('finds the current layout, or falls back to the first one', () => {
    const parsed = SceneSchema.parse(scene)
    expect(currentLayoutOf(parsed).id).toBe('b')
    expect(currentLayoutOf({ ...parsed, currentLayout: 'missing' }).id).toBe('a')
  })
})

describe('FurnitureDraftSchema', () => {
  const draft = { name: ' Sofa ', category: 'seating', size: [210, 92, 80] }

  it('trims the name and applies the defaults, leaving the color to the category', () => {
    expect(FurnitureDraftSchema.parse(draft)).toEqual({
      name: 'Sofa',
      category: 'seating',
      shape: 'box',
      size: [210, 92, 80],
      seatDepth: 90,
      returnSide: 'right',
      link: '',
    })
  })

  it('checks the seat depth of a corner sofa only', () => {
    expect(FurnitureDraftSchema.safeParse({ ...draft, seatDepth: 500 }).success).toBe(true)
    expect(FurnitureDraftSchema.safeParse({ ...draft, shape: 'angle', seatDepth: 92 }).success).toBe(true)
    expect(FurnitureDraftSchema.safeParse({ ...draft, shape: 'angle', seatDepth: 93 }).success).toBe(false)
    expect(FurnitureDraftSchema.safeParse({ ...draft, shape: 'angle', seatDepth: 9 }).success).toBe(false)
  })
})

describe('RoomDraftSchema', () => {
  it('names an unnamed room "My room"', () => {
    expect(RoomDraftSchema.parse({ name: ' ', length: 400, width: 300, height: 250 }).name).toBe('My room')
  })

  it('rejects a name longer than 60 characters', () => {
    expect(RoomDraftSchema.safeParse({ name: 'x'.repeat(61), length: 400, width: 300, height: 250 }).success).toBe(false)
  })
})
