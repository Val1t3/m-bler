import { FurnitureModelSchema } from './furniture-model'
import { InstanceSchema } from './instance'
import { OpeningSchema, isRoomSide } from './opening'
import { RoomSchema, rectangleOutline, roomSize } from './room'
import { SceneSchema, currentLayoutOf } from './scene'
import { WallSchema } from './wall'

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
    expect(OpeningSchema.parse({ id: 'o', host: 'e0', position: 100 })).toEqual({
      id: 'o',
      type: 'window',
      host: 'e0',
      position: 100,
      width: 100,
      height: 120,
      sill: 90,
    })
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

  it('rejects a ceiling lower than 150 cm', () => {
    expect(RoomSchema.safeParse({ id: 'r', name: 'R', outline: rectangleOutline(100, 100), height: 140 }).success).toBe(
      false,
    )
  })
})

describe('SceneSchema', () => {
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

  it('finds the current layout, or falls back to the first one', () => {
    const parsed = SceneSchema.parse(scene)
    expect(currentLayoutOf(parsed).id).toBe('b')
    expect(currentLayoutOf({ ...parsed, currentLayout: 'missing' }).id).toBe('a')
  })
})
