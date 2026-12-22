import type { Wall } from '../wall'
import { anyOverlap } from './collision'
import { distance, type Point } from './math'
import {
  bulgeInRoom,
  bulgeTowards,
  createWall,
  drawWall,
  effectiveBulge,
  fitWallInRoom,
  isWallInRoom,
  moveWallTo,
  pointInRoom,
  reachableEnd,
  wallBox,
  wallEnds,
  wallHeight,
  wallLength,
  wallMiddle,
  wallOutline,
  wallPoints,
  wallQuads,
  withWallLength,
  withWallType,
} from './walls'

const straight: Wall = { id: 'w', type: 'full', a: [100, 100], b: [300, 100], thickness: 10, height: 110, bulge: 0 }
const curved: Wall = { ...straight, type: 'curved', bulge: 40 }
const square = (x: number, y: number, side: number): Point[] => [[x, y], [x + side, y], [x + side, y + side], [x, y + side]]

describe('wallPoints', () => {
  it('keeps only the ends of a straight wall, whatever its bulge', () => {
    expect(wallPoints(straight)).toEqual([[100, 100], [300, 100]])
    expect(wallPoints({ ...straight, bulge: 40 })).toEqual([[100, 100], [300, 100]])
    expect(wallPoints({ ...curved, bulge: 0 })).toEqual([[100, 100], [300, 100]])
  })

  it.each([40, -40, 100, -100, 180, -200])('samples an arc through both ends and the top of a bulge of %d cm', (bulge) => {
    const points = wallPoints({ ...curved, bulge })
    expect(points[0]).toEqual(curved.a)
    expect(points.at(-1)).toEqual(curved.b)
    // Every point is at one radius from the center, which sits on the axis of the chord.
    const radius = (100 ** 2 + bulge ** 2) / (2 * Math.abs(bulge))
    const center: Point = [200, 100 + bulge - Math.sign(bulge) * radius]
    for (const p of points) expect(distance(p, center)).toBeCloseTo(radius)
    const farthest = Math.max(...points.map((p) => (p[1] - 100) * Math.sign(bulge)))
    expect(farthest).toBeGreaterThan(Math.abs(bulge) * 0.99)
    expect(farthest).toBeLessThan(Math.abs(bulge) + 1e-6)
  })

  it('never bends a wall more than its length', () => {
    expect(effectiveBulge({ ...curved, bulge: 900 })).toBe(200)
    expect(effectiveBulge({ ...curved, bulge: -900 })).toBe(-200)
  })

  it('keeps the segments of a tiny arc long enough for the collisions to see them', () => {
    const points = wallPoints({ ...curved, b: [110, 100], bulge: 10 })
    for (let k = 1; k < points.length; k++) expect(distance(points[k - 1], points[k])).toBeGreaterThan(0.9)
  })
})

describe('wall outline', () => {
  it('surrounds a straight wall by half its thickness', () => {
    expect(wallOutline(straight)).toEqual([[100, 105], [300, 105], [300, 95], [100, 95]])
    expect(wallBox(straight)).toEqual({ x1: 100, y1: 95, x2: 300, y2: 105 })
    expect(wallQuads(straight)).toHaveLength(1)
  })

  it('keeps the thickness constant along an arc', () => {
    for (const [a, b, c, d] of wallQuads(curved)) {
      // Distance between the two long sides, which are parallel.
      const cross = (d[0] - a[0]) * (b[1] - a[1]) - (d[1] - a[1]) * (b[0] - a[0])
      expect(Math.abs(cross) / distance(a, b)).toBeCloseTo(10)
      expect(distance(c, d)).toBeGreaterThan(0)
    }
  })

  it('collides along the arc, not along its chord', () => {
    const quads = wallQuads({ ...curved, bulge: 80 })
    expect(anyOverlap([square(190, 170, 20)], quads)).toBe(true)
    expect(anyOverlap([square(190, 90, 20)], quads)).toBe(false)
  })
})

describe('building and editing', () => {
  it('gives each type its default height and bulge', () => {
    expect(createWall('full', [0, 0], [200, 0], 260)).toMatchObject({ type: 'full', thickness: 10, height: 260, bulge: 0 })
    expect(createWall('half', [0, 0], [200, 0], 260)).toMatchObject({ type: 'half', height: 110, bulge: 0 })
    expect(createWall('curved', [0, 0], [200, 0], 260)).toMatchObject({ type: 'curved', height: 260, bulge: 50 })
  })

  it('changes type, keeping the wall as it is if the type is the same', () => {
    expect(withWallType(straight, 'full', 250)).toBe(straight)
    expect(withWallType(curved, 'half', 250)).toMatchObject({ type: 'half', height: 110, bulge: 0 })
  })

  it('reads the height of a full wall from the room', () => {
    expect(wallHeight(straight, 250)).toBe(250)
    expect(wallHeight(curved, 250)).toBe(110)
  })

  it('changes the length by moving the second end', () => {
    const longer = withWallLength({ ...straight, a: [0, 0], b: [30, 40] }, 100)
    expect(longer).toMatchObject({ a: [0, 0], b: [60, 80] })
    expect(wallLength(longer)).toBe(100)
  })

  it('moves both ends together', () => {
    expect(moveWallTo(straight, [110.04, 90])).toMatchObject({ a: [110, 90], b: [310, 90] })
  })

  it('bends towards the pointer, flat near the chord and at most by the length', () => {
    expect(bulgeTowards(straight, [150, 140.4])).toBe(40)
    expect(bulgeTowards(straight, [150, 59.6])).toBe(-40)
    expect(bulgeTowards(straight, [150, 140.44], true)).toBe(40.4)
    expect(bulgeTowards(straight, [200, 102])).toBe(0)
    expect(bulgeTowards(straight, [200, 900])).toBe(200)
  })

  it('puts the middle handle on top of the arc', () => {
    expect(wallMiddle(straight)).toEqual([200, 100])
    expect(wallMiddle(curved)).toEqual([200, 140])
  })

  it('lists the ends of the other walls', () => {
    const other = { ...straight, id: 'x', a: [0, 0] satisfies Point, b: [0, 50] satisfies Point }
    expect(wallEnds([straight, other], 'w')).toEqual([[0, 0], [0, 50]])
    expect(wallEnds([straight, other])).toHaveLength(4)
  })
})

describe('staying in the room', () => {
  const room = { length: 423, width: 300, height: 250 }

  it('accepts a wall up to the outer walls, slanted or along them', () => {
    expect(isWallInRoom({ ...straight, a: [0, 100], b: [423, 100] }, room)).toBe(true)
    expect(isWallInRoom({ ...straight, a: [0, 0], b: [423, 300] }, room)).toBe(true)
    expect(isWallInRoom({ ...straight, a: [0, 0], b: [0, 300] }, room)).toBe(true)
  })

  it('rejects an end, an arc or a thick side past them', () => {
    expect(isWallInRoom({ ...straight, b: [430, 100] }, room)).toBe(false)
    expect(isWallInRoom({ ...curved, bulge: -120 }, room)).toBe(false)
    expect(isWallInRoom({ ...straight, a: [0, 0], b: [0, 300], thickness: 60 }, room)).toBe(false)
  })

  it('moves a wall back inside without changing its shape', () => {
    expect(fitWallInRoom(straight, room)).toBe(straight)
    expect(fitWallInRoom({ ...straight, a: [350, 320], b: [550, 320] }, room)).toMatchObject({ a: [223, 300], b: [423, 300] })
    expect(fitWallInRoom({ ...curved, a: [100, -50], b: [300, -50], bulge: -40 }, room)).toMatchObject({ a: [100, 40], b: [300, 40], bulge: -40 })
  })

  it.each<[string, Partial<Wall>]>([
    ['straight', { a: [-500, 100], b: [900, 100] }],
    ['slanted', { a: [-500, -500], b: [900, 900] }],
    ['curved', { type: 'curved', a: [0, 100], b: [900, 100], bulge: 900 }],
    ['thick', { a: [-100, 0], b: [900, 0], thickness: 60 }],
  ])('makes a wall smaller when it is too big for the room: %s', (_, wall) => {
    const fitted = fitWallInRoom({ ...straight, ...wall }, room)
    expect(isWallInRoom(fitted, room)).toBe(true)
    expect(wallLength(fitted)).toBeGreaterThan(100)
    // Fitting again changes nothing, so a saved scene loads as it was.
    expect(isWallInRoom(fitWallInRoom(fitted, room), room)).toBe(true)
  })

  it('flattens an arc that would leave the room, on the same side', () => {
    expect(bulgeInRoom(curved, room)).toBe(40)
    expect(bulgeInRoom({ ...curved, bulge: -180 }, room)).toBeCloseTo(-100, 0)
    expect(bulgeInRoom({ ...curved, a: [100, 0], b: [300, 0], bulge: -50 }, room)).toBe(0)
  })

  it('draws a curved wall along an outer wall with its arc towards the room', () => {
    expect(drawWall('curved', [100, 300], [300, 300], room).bulge).toBe(-50)
    expect(drawWall('curved', [100, 100], [300, 100], room).bulge).toBe(50)
  })

  it('stops a point at the outer walls, keeping its angle from the origin if there is one', () => {
    expect(pointInRoom([430, -20], room)).toEqual([423, 0])
    expect(pointInRoom([100, 50], room, [0, 0])).toEqual([100, 50])
    expect(pointInRoom([400, 400], room, [100, 100])).toEqual([300, 300])
    expect(pointInRoom([-50, 100], room, [0, 100])).toEqual([0, 100])
  })

  it('slides the end of a thick wall along an outer wall', () => {
    const thick: Wall = { ...straight, a: [100, 3], b: [300, 3], thickness: 30 }
    expect(reachableEnd(thick, 'b', [350, 0], room)).toEqual([350, 3])
    expect(reachableEnd(thick, 'b', [350, 40], room)).toEqual([350, 40])
    expect(reachableEnd(thick, 'b', [900, 900], room)).toEqual([300, 3])
  })

  it('slides the end of a thick curved wall whose slanted ends fit where a straight wall would not', () => {
    const thick: Wall = { ...curved, a: [100, 0], b: [300, 0], bulge: 50, thickness: 30 }
    expect(reachableEnd(thick, 'b', [320, 0], room)).toEqual([320, 0])
  })
})
