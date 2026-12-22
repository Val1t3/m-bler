import { anyOverlap, computeIssues, isFreeSpot, isOutsideRoom, isValidPlacement, polygonsOverlap } from './collision'
import { corners, defaultSeatDepth, footprintArea, frontEdges, furnitureBox, lShapeOutline, lShapeRects, parts, seatDepthOf } from './furniture'
import { boundingBox, clamp, distance, normalizeDegrees, round1, toWorld, type Point } from './math'
import { fitOpening, hostLength, openingFits } from './openings'
import { constrain45, rotationStep, rotationTowards, snapInstance, snapPoint } from './snapping'
import { clearanceLines, floorArea, freeFloorArea, roomVolume, wallClearances } from './stats'
import type { FurnitureModel } from '../furniture-model'
import { rectangleOutline } from '../room'
import type { Wall } from '../wall'

const box = (size: [number, number, number], patch: Partial<FurnitureModel> = {}): FurnitureModel => ({
  id: 'm',
  name: 'Box',
  category: 'other',
  shape: 'box',
  size,
  seatDepth: 90,
  returnSide: 'right',
  color: '#000000',
  link: '',
  ...patch,
})

const square = (x: number, y: number, s: number): Point[] => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
]

const rounded = (points: Point[]) => points.map(([x, y]) => [round1(x) + 0, round1(y) + 0])

describe('math', () => {
  it('rounds, clamps and normalizes angles', () => {
    expect(round1(12.345)).toBe(12.3)
    expect(clamp(5, 0, 3)).toBe(3)
    expect([-90, 0, 360, 725].map(normalizeDegrees)).toEqual([270, 0, 0, 5])
  })

  it('rotates a local point around an origin', () => {
    expect(rounded([toWorld({ x: 10, y: 20 }, 90, [5, 0])])).toEqual([[10, 25]])
  })

  it('measures boxes and distances', () => {
    expect(boundingBox([[1, 5], [-2, 3], [4, -1]])).toEqual({ x1: -2, y1: -1, x2: 4, y2: 5 })
    expect(distance([0, 0], [3, 4])).toBe(5)
  })
})

describe('furniture geometry', () => {
  it('computes the corners of a rotated piece around its center', () => {
    const m = box([100, 50, 80])
    expect(rounded(corners({ x: 0, y: 0, rotation: 0 }, m))).toEqual([[-50, -25], [50, -25], [50, 25], [-50, 25]])
    expect(furnitureBox({ x: 100, y: 100, rotation: 90 }, m)).toMatchObject({ x1: 75, x2: 125 })
    expect(round1(furnitureBox({ x: 100, y: 100, rotation: 90 }, m).y1)).toBe(50)
  })

  it('keeps the seat depth of a corner sofa within its floor size', () => {
    expect(seatDepthOf(box([260, 180, 85], { seatDepth: 95 }))).toBe(95)
    expect(seatDepthOf(box([100, 50, 80], { seatDepth: 500 }))).toBe(50)
    expect(seatDepthOf(box([100, 50, 80], { seatDepth: 2 }))).toBe(10)
  })

  it.each([
    [[260, 180, 85], 90],
    [[100, 50, 80], 25],
    [[12, 12, 40], 10],
    [[Number.NaN, 50, 80], 90],
    [[], 90],
  ])('gives a piece of %j turned into a corner sofa a seat depth of %i cm', (size, expected) => {
    expect(defaultSeatDepth(size)).toBe(expected)
  })

  it('splits a corner sofa into its back and its return, on either side', () => {
    const right = box([260, 180, 85], { shape: 'angle', seatDepth: 95 })
    expect(lShapeRects(right)).toEqual([
      [[-130, -90], [130, -90], [130, 5], [-130, 5]],
      [[35, 5], [130, 5], [130, 90], [35, 90]],
    ])
    const left = { ...right, returnSide: 'left' as const }
    expect(lShapeRects(left)[1]).toEqual([[-130, 5], [-35, 5], [-35, 90], [-130, 90]])
    expect(lShapeOutline(left)[3]).toEqual([-35, 90])
    expect(lShapeOutline(right)).toHaveLength(6)
  })

  it('marks the front of a box along its depth side, and none on a cylinder', () => {
    expect(frontEdges(box([100, 50, 80]), 2)).toEqual([[[-46, 23], [46, 23]]])
    expect(frontEdges(box([80, 80, 40], { shape: 'cylinder' }), 2)).toEqual([])
  })

  it('marks the inner corner of a corner sofa as its front, on the side of its return', () => {
    const right = box([260, 180, 85], { shape: 'angle', seatDepth: 95 })
    expect(frontEdges(right, 0)).toEqual([
      [[-126, 5], [35, 5]],
      [[35, 5], [35, 86]],
    ])
    expect(frontEdges({ ...right, returnSide: 'left' }, 0)).toEqual([
      [[126, 5], [-35, 5]],
      [[-35, 5], [-35, 86]],
    ])
  })

  it('closes the inner corner of the corner sofa whatever the inset', () => {
    const [seat, ret] = frontEdges(box([260, 180, 85], { shape: 'angle', seatDepth: 95 }), 3)
    expect(seat[1]).toEqual(ret[0])
    expect(seat[1]).toEqual([38, 2])
  })

  it('returns one part for a box and two for a corner sofa', () => {
    const at = { x: 0, y: 0, rotation: 0 }
    expect(parts(at, box([100, 50, 80]))).toHaveLength(1)
    expect(parts(at, box([260, 180, 85], { shape: 'angle' }))).toHaveLength(2)
  })

  it('computes the floor area of each shape', () => {
    expect(footprintArea(box([100, 50, 80]))).toBe(5000)
    expect(round1(footprintArea(box([80, 80, 40], { shape: 'cylinder' })))).toBe(5026.5)
    expect(footprintArea(box([260, 180, 85], { shape: 'angle', seatDepth: 95 }))).toBe(260 * 95 + 95 * 85)
  })
})

describe('collisions', () => {
  it('lets furniture touch but not overlap', () => {
    expect(polygonsOverlap(square(0, 0, 10), square(10, 0, 10))).toBe(false)
    expect(polygonsOverlap(square(0, 0, 10), square(9.6, 0, 10))).toBe(false)
    expect(polygonsOverlap(square(0, 0, 10), square(9, 0, 10))).toBe(true)
  })

  it('separates rotated shapes whose bounding boxes overlap', () => {
    const diamond = corners({ x: 17, y: 13, rotation: 45 }, box([10, 10, 10]))
    expect(polygonsOverlap(square(0, 0, 10), diamond)).toBe(false)
    expect(polygonsOverlap(square(0, 0, 10), corners({ x: 15, y: 5, rotation: 45 }, box([10, 10, 10])))).toBe(true)
  })

  it('checks every part of an L-shaped sofa, not its bounding box', () => {
    const sofa = parts({ x: 130, y: 90, rotation: 0 }, box([260, 180, 85], { shape: 'angle', seatDepth: 95 }))
    // The empty corner of the L, in front of the back and beside the return.
    expect(anyOverlap(sofa, [square(10, 110, 50)])).toBe(false)
    expect(anyOverlap(sofa, [square(10, 50, 50)])).toBe(true)
  })

  it('detects corners outside the room', () => {
    expect(isOutsideRoom(square(0, 0, 100), { length: 100, width: 100 })).toBe(false)
    expect(isOutsideRoom(square(-1, 0, 100), { length: 100, width: 100 })).toBe(true)
  })

  it('reports out-of-room, overlapping and wall-overlapping furniture', () => {
    const m = box([100, 50, 80])
    const issues = computeIssues({
      room: { length: 300, width: 300 },
      models: [m],
      instances: [
        { id: 'a', modelId: 'm', x: 50, y: 25, rotation: 0 },
        { id: 'b', modelId: 'm', x: 40, y: 60, rotation: 0 },
        { id: 'c', modelId: 'm', x: 200, y: 200, rotation: 0 },
        { id: 'd', modelId: 'm', x: 200, y: 100, rotation: 0 },
        { id: 'orphan', modelId: 'missing', x: 50, y: 25, rotation: 0 },
      ],
      obstacles: [square(240, 190, 20)],
    })
    expect(Object.fromEntries(issues)).toEqual({
      a: { out: false, hit: true, wall: false, door: false },
      b: { out: true, hit: true, wall: false, door: false },
      c: { out: false, hit: false, wall: true, door: false },
    })
  })

  it('validates a drop position for the drag ghost', () => {
    const room = { length: 300, width: 300 }
    const ghost = square(100, 100, 50)
    expect(isValidPlacement([ghost], ghost, [], room)).toBe(true)
    expect(isValidPlacement([ghost], ghost, [[square(120, 120, 50)]], room)).toBe(false)
    expect(isValidPlacement([ghost], ghost, [], room, [square(140, 100, 20)])).toBe(false)
    expect(isValidPlacement([square(280, 0, 50)], square(280, 0, 50), [], room)).toBe(false)
  })

  it('finds a free spot among the placed furniture', () => {
    const m = box([100, 50, 80])
    const scene = {
      room: { length: 300, width: 300 },
      models: [m],
      instances: [
        { id: 'a', modelId: 'm', x: 50, y: 25, rotation: 0 },
        { id: 'orphan', modelId: 'missing', x: 200, y: 200, rotation: 0 },
      ],
    }
    expect(isFreeSpot({ x: 200, y: 200, rotation: 0 }, m, scene)).toBe(true)
    expect(isFreeSpot({ x: 80, y: 40, rotation: 0 }, m, scene)).toBe(false)
    // Turned a quarter, the 100 cm side no longer fits between the top wall and y = 40.
    expect(isFreeSpot({ x: 200, y: 40, rotation: 90 }, m, scene)).toBe(false)
    expect(isFreeSpot({ x: 200, y: 200, rotation: 0 }, m, { ...scene, obstacles: [square(240, 190, 20)] })).toBe(false)
    expect(isFreeSpot({ x: 200, y: 200, rotation: 0 }, m, { ...scene, doorways: [square(240, 190, 20)] })).toBe(false)
  })

  it('reports the furniture in the way of a door', () => {
    const m = box([100, 50, 80])
    const issues = computeIssues({
      room: { length: 300, width: 300 },
      models: [m],
      instances: [
        { id: 'a', modelId: 'm', x: 50, y: 25, rotation: 0 },
        { id: 'b', modelId: 'm', x: 200, y: 200, rotation: 0 },
      ],
      doorways: [square(80, 0, 80)],
    })
    expect(Object.fromEntries(issues)).toEqual({ a: { out: false, hit: false, wall: false, door: true } })
  })
})

describe('snapping', () => {
  const room = { length: 420, width: 360 }
  const m = box([100, 50, 80])

  it('aligns the top-left corner of the bounding box on the grid', () => {
    expect(snapInstance({ x: 123, y: 77, rotation: 0 }, m, room, 10)).toEqual({ x: 120, y: 75 })
    expect(snapInstance({ x: 123, y: 77, rotation: 0 }, m, room, 25)).toEqual({ x: 125, y: 75 })
  })

  it('sticks to a wall of the room within 8 cm', () => {
    expect(snapInstance({ x: 55, y: 100, rotation: 0 }, m, room, 10)).toMatchObject({ x: 50 })
    expect(snapInstance({ x: 365, y: 330, rotation: 0 }, m, room, 10)).toEqual({ x: 370, y: 335 })
    expect(snapInstance({ x: 30, y: 100, rotation: 90 }, m, room, 10)).toMatchObject({ x: 25 })
  })

  it('snaps a point to the nearest anchor, else to the grid', () => {
    expect(snapPoint([100, 100], { grid: 10, anchors: [[103, 98], [101, 140]], radius: 12 })).toEqual([103, 98])
    expect(snapPoint([97, 104], { grid: 10, anchors: [[200, 200]], radius: 12 })).toEqual([100, 100])
    expect(snapPoint([97.04, 104.06], { grid: 10, free: true })).toEqual([97, 104.1])
  })

  it('constrains a direction to 45° steps with a length on the grid', () => {
    expect(constrain45([0, 0], [100, 90], 10)).toEqual([91.9, 91.9])
    expect(constrain45([10, 10], [113, 14], 10)).toEqual([110, 10])
  })

  it('picks the rotation step from the modifier keys', () => {
    expect(rotationStep({})).toBe(15)
    expect(rotationStep({ shift: true })).toBe(90)
    expect(rotationStep({ alt: true })).toBe(1)
    expect(rotationStep({ shift: true, alt: true })).toBe(90)
  })

  it.each([
    { pointer: [100, 0], step: 15, expected: 0 },
    { pointer: [200, 100], step: 15, expected: 90 },
    { pointer: [100, 200], step: 15, expected: 180 },
    { pointer: [0, 100], step: 15, expected: 270 },
    { pointer: [130, 40], step: 15, expected: 30 },
    { pointer: [130, 40], step: 90, expected: 0 },
    { pointer: [130, 40], step: 1, expected: 27 },
  ] as const)('turns the back of the furniture towards $pointer in steps of $step°', ({ pointer, step, expected }) => {
    expect(rotationTowards({ x: 100, y: 100 }, [...pointer], step)).toBe(expected)
  })
})

describe('stats', () => {
  const room = { length: 420, width: 360 }

  it('computes the floor area and the volume', () => {
    expect(floorArea(room)).toBe(151200)
    expect(roomVolume(room, 250)).toBe(37800000)
  })

  it('subtracts the furniture footprint from the floor, never below zero', () => {
    const m = box([100, 50, 80])
    const instances = [{ id: 'a', modelId: 'm', x: 0, y: 0, rotation: 0 }, { id: 'b', modelId: 'gone', x: 0, y: 0, rotation: 0 }]
    expect(freeFloorArea(room, instances, [m])).toBe(146200)
    expect(freeFloorArea({ length: 10, width: 10 }, instances, [m])).toBe(0)
  })

  it('measures the clearance to each wall', () => {
    expect(wallClearances({ x1: 10, y1: 20, x2: 110, y2: 70 }, room)).toEqual({ left: 10, right: 310, top: 20, bottom: 290 })
  })

  it('draws a dimension line to each wall, flagging tight gaps', () => {
    expect(clearanceLines({ x1: 10, y1: 100, x2: 110, y2: 300 }, room)).toEqual([
      { from: [0, 200], to: [10, 200], value: 10, tight: true },
      { from: [110, 200], to: [420, 200], value: 310, tight: false },
      { from: [60, 0], to: [60, 100], value: 100, tight: false },
      { from: [60, 300], to: [60, 360], value: 60, tight: false },
    ])
  })

  it('leaves out the walls the furniture stands against', () => {
    const lines = clearanceLines({ x1: 0, y1: 0.5, x2: 420, y2: 100 }, room)
    expect(lines).toEqual([{ from: [210, 100], to: [210, 360], value: 260, tight: false }])
  })
})

describe('window placement', () => {
  const wall = (id: string, type: Wall['type'], a: Point, b: Point): Wall => ({
    id,
    type,
    a,
    b,
    thickness: 10,
    height: 110,
    bulge: 0,
  })
  const room = {
    outline: rectangleOutline(420, 300),
    walls: [wall('w1', 'full', [0, 0], [300, 400]), wall('w2', 'half', [0, 0], [100, 0])],
  }

  it('measures the host wall: room sides along x and y, interior full walls end to end', () => {
    expect(['e0', 'e1', 'e2', 'e3', 'w1'].map((host) => hostLength(room, host))).toEqual([420, 300, 420, 300, 500])
  })

  it('finds no host for a wall that is not full or does not exist', () => {
    expect(hostLength(room, 'w2')).toBeUndefined()
    expect(hostLength(room, 'missing')).toBeUndefined()
  })

  it('moves a window back inside its wall', () => {
    expect(fitOpening({ position: 900, width: 120 }, 420)).toEqual({ position: 360, width: 120 })
    expect(fitOpening({ position: -50, width: 100 }, 420)).toEqual({ position: 50, width: 100 })
    expect(fitOpening({ position: 200, width: 100 }, 420)).toEqual({ position: 200, width: 100 })
  })

  it('narrows a window wider than its wall to the wall', () => {
    expect(fitOpening({ position: 10, width: 1000 }, 200)).toEqual({ position: 100, width: 200 })
  })

  it('tells whether a window lies entirely within its wall', () => {
    expect(openingFits({ position: 60, width: 120 }, 420)).toBe(true)
    expect(openingFits({ position: 360, width: 120 }, 420)).toBe(true)
    expect(openingFits({ position: 59, width: 120 }, 420)).toBe(false)
    expect(openingFits({ position: 361, width: 120 }, 420)).toBe(false)
  })

  it('accepts a window fitted on a diagonal wall despite float error', () => {
    const length = hostLength({ outline: room.outline, walls: [wall('d', 'full', [0, 0], [123.4, 56.7])] }, 'd') ?? 0
    expect(openingFits(fitOpening({ position: 1e6, width: 37.3 }, length), length)).toBe(true)
  })
})
