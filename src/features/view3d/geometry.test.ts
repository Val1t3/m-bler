import { PerspectiveCamera, Vector3, type BufferGeometry } from 'three'
import { corners } from '@/domain/geometry/furniture'
import type { FurnitureModel } from '@/domain/furniture-model'
import { OUTER_WALL_THICKNESS, rectangleOutline } from '@/domain/room'
import type { Wall } from '@/domain/wall'
import { CAMERA_FOV, CAMERA_LIMITS, fitCamera, furnitureGeometry, hidesRoom, interiorWallGeometry, outerWallGeometry, outerWalls, panelGeometry, toScene, toSceneRotation } from './geometry'

type Shape = Pick<FurnitureModel, 'size' | 'shape' | 'seatDepth' | 'returnSide'>

const sofa: Shape = { shape: 'angle', size: [250, 200, 80], seatDepth: 90, returnSide: 'right' }

/** Bounds of a geometry in centimeters: `[min, max]` along each 3D axis. */
function bounds(geometry: BufferGeometry) {
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox ?? { min: new Vector3(), max: new Vector3() }
  const cm = (v: number) => Math.round(v * 1000) / 10 + 0
  return { x: [cm(min.x), cm(max.x)], y: [cm(min.y), cm(max.y)], z: [cm(min.z), cm(max.z)] }
}

/** Height in cm of the highest vertex strictly inside a floor rectangle given in cm. */
function heightWithin(geometry: BufferGeometry, x1: number, z1: number, x2: number, z2: number): number {
  const position = geometry.getAttribute('position')
  let top = 0
  for (let k = 0; k < position.count; k++) {
    const x = position.getX(k) * 100
    const z = position.getZ(k) * 100
    if (x > x1 && x < x2 && z > z1 && z < z2) top = Math.max(top, position.getY(k) * 100)
  }
  return Math.round(top)
}

/** Volume in m³ enclosed by the faces, from the signed volume of each triangle with the floor: only right if they all face outwards. */
function volume(geometry: BufferGeometry): number {
  const p = geometry.getAttribute('position')
  let sum = 0
  for (let k = 0; k < p.count; k += 3) {
    const [a, b, c] = [k, k + 1, k + 2].map((n) => new Vector3().fromBufferAttribute(p, n))
    sum += a.dot(b.cross(c)) / 6
  }
  return sum
}

describe('plan to 3D coordinates', () => {
  it('turns the plan y into z, and centimeters into meters', () => {
    const [x, y, z] = toScene(150, 200, 30)
    expect([x, y, z]).toEqual([1.5, 0.3, 2])
  })

  it('places a rotated piece on the same corners as the plan', () => {
    const instance = { x: 120, y: 80, rotation: 30 }
    const [rx, ry, rz] = toSceneRotation(instance.rotation)
    expect([rx, rz]).toEqual([0, 0])
    const [frontRight] = corners(instance, { size: [100, 40, 50] }).slice(2)
    const p = new Vector3(...toScene(50, 20)).applyAxisAngle(new Vector3(0, 1, 0), ry).add(new Vector3(...toScene(instance.x, instance.y)))
    expect(p.x).toBeCloseTo(frontRight[0] / 100)
    expect(p.z).toBeCloseTo(frontRight[1] / 100)
  })
})

describe('furnitureGeometry', () => {
  it.each<[string, Shape]>([
    ['box', { ...sofa, shape: 'box' }],
    ['cylinder', { ...sofa, shape: 'cylinder' }],
    ['corner sofa, return on the right', sofa],
    ['corner sofa, return on the left', { ...sofa, returnSide: 'left' }],
  ])('fills the size of the model, centered and standing on the floor: %s', (_, model) => {
    expect(bounds(furnitureGeometry(model))).toEqual({ x: [-125, 125], y: [0, 80], z: [-100, 100] })
  })

  it('leaves the inner corner of a corner sofa empty, on the side opposite to the return', () => {
    const right = furnitureGeometry(sofa)
    expect(heightWithin(right, -126, 0, 30, 101)).toBe(0)
    expect(heightWithin(right, 30, 0, 126, 101)).toBe(80)
    const left = furnitureGeometry({ ...sofa, returnSide: 'left' })
    expect(heightWithin(left, -30, 0, 126, 101)).toBe(0)
    expect(heightWithin(left, -126, 0, -30, 101)).toBe(80)
  })

  it('gives the corner sofa a seat at half height, in front of the backrest', () => {
    // The front end of the return, without its backrest.
    expect(heightWithin(furnitureGeometry(sofa), 30, 90, 100, 101)).toBe(40)
  })

  it('builds a corner sofa as wide as its seat is deep', () => {
    const geometry = furnitureGeometry({ ...sofa, size: [90, 200, 80] })
    expect(bounds(geometry)).toEqual({ x: [-45, 45], y: [0, 80], z: [-100, 100] })
  })
})

describe('outer walls', () => {
  const walls = outerWalls(rectangleOutline(500, 400))
  const t = OUTER_WALL_THICKNESS

  it('face out of the room, clockwise from the top', () => {
    expect(walls.map((w) => w.id)).toEqual(['e0', 'e1', 'e2', 'e3'])
    expect(walls.map((w) => w.normal.map((v) => v + 0))).toEqual([[0, -1], [1, 0], [0, 1], [-1, 0]])
  })

  it('stand around the floor without overlapping, corners included', () => {
    expect(walls.map((w) => bounds(outerWallGeometry(w, 250)))).toEqual([
      { x: [-t, 500 + t], y: [0, 250], z: [-t, 0] },
      { x: [500, 500 + t], y: [0, 250], z: [0, 400] },
      { x: [-t, 500 + t], y: [0, 250], z: [400, 400 + t] },
      { x: [-t, 0], y: [0, 250], z: [0, 400] },
    ])
  })

  it('hide the room only when they stand between it and the camera', () => {
    // The camera is at the bottom right of the plan and looks at the top left.
    const view = { x: -1, z: -1 }
    expect(walls.filter((w) => hidesRoom(w.normal, view)).map((w) => w.id)).toEqual(['e1', 'e2'])
    // Seen from above, no wall hides the room.
    expect(walls.some((w) => hidesRoom(w.normal, { x: 0, z: 0 }))).toBe(false)
  })
})

describe('fitCamera', () => {
  it.each([
    [500, 400, 250, 1.6],
    [300, 300, 250, 1.6],
    [300, 300, 600, 1.6],
    [500, 400, 250, 0.6],
    [1200, 200, 250, 1],
    [50, 50, 250, 1.6],
    [2000, 2000, 250, 1.6],
    [2000, 2000, 250, 0.65],
    [3000, 3000, 250, 1],
  ])('sees the whole floor and the uncut walls of a %d × %d cm room, %d cm high, in a view of aspect %d', (length, width, height, aspect) => {
    const { position, target } = fitCamera({ length, width, height }, aspect)
    const camera = new PerspectiveCamera(CAMERA_FOV, aspect, 0.05, 300)
    camera.position.copy(position)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    const [topLeft, topRight, bottomRight, bottomLeft] = rectangleOutline(length, width)
    const floor = [topLeft, topRight, bottomRight, bottomLeft].map(([x, y]) => toScene(x, y))
    // The two walls near the camera, which meet at the bottom right, are cut.
    const wallTops = [topLeft, topRight, bottomLeft].map(([x, y]) => toScene(x, y, height))
    for (const point of [...floor, ...wallTops]) {
      const p = new Vector3(...point).project(camera)
      expect(Math.abs(p.x)).toBeLessThan(1)
      expect(Math.abs(p.y)).toBeLessThan(1)
    }
  })

  it('stays within the camera limits in the largest room', () => {
    const { position, target } = fitCamera({ length: 3000, width: 3000, height: 250 }, 0.3)
    expect(position.distanceTo(target)).toBeCloseTo(CAMERA_LIMITS.distance.max)
  })
})

describe('interiorWallGeometry', () => {
  const wall: Wall = { id: 'w', type: 'full', a: [100, 200], b: [300, 200], thickness: 10, height: 110, bulge: 0 }

  it('stands from end to end, up to the ceiling for a full wall and to its own height otherwise', () => {
    expect(bounds(interiorWallGeometry(wall, 250))).toEqual({ x: [100, 300], y: [0, 250], z: [195, 205] })
    expect(bounds(interiorWallGeometry({ ...wall, type: 'half' }, 250))).toEqual({ x: [100, 300], y: [0, 110], z: [195, 205] })
  })

  it('follows the arc of a curved wall, on the side of its bulge', () => {
    const { z } = bounds(interiorWallGeometry({ ...wall, type: 'curved', bulge: 50 }, 250))
    expect(z[1]).toBeCloseTo(255, 0)
    expect(bounds(interiorWallGeometry({ ...wall, type: 'curved', bulge: -50 }, 250)).z[0]).toBeCloseTo(145, 0)
  })

  it('has all its faces turned outwards', () => {
    expect(volume(interiorWallGeometry(wall, 250))).toBeCloseTo(2 * 0.1 * 2.5)
    // An arc of 180° and 1 m of radius.
    expect(volume(interiorWallGeometry({ ...wall, type: 'curved', height: 100, bulge: 100 }, 250))).toBeCloseTo(Math.PI * 0.1, 2)
    expect(volume(interiorWallGeometry({ ...wall, type: 'curved', height: 100, bulge: -100 }, 250))).toBeCloseTo(Math.PI * 0.1, 2)
  })
})

describe('windows and doors', () => {
  const size = { width: 100, height: 120, sill: 90 }
  /** Volume in m³ of the hole of such a window in a wall `thickness` cm thick: 5 mm of wall are left all around it. */
  const holeVolume = (thickness: number) => (0.99 * 1.19 * thickness) / 100
  const [, right] = outerWalls(rectangleOutline(500, 400))

  it('are cut out of an outer wall, whose bounds stay the same', () => {
    const t = OUTER_WALL_THICKNESS
    const pierced = outerWallGeometry(right, 250, [{ ...size, position: 100 }, { ...size, position: 200 }])
    expect(bounds(pierced)).toEqual({ x: [500, 500 + t], y: [0, 250], z: [0, 400] })
    expect(volume(outerWallGeometry(right, 250))).toBeCloseTo((4 * 2.5 * t) / 100)
    expect(volume(pierced)).toBeCloseTo((4 * 2.5 * t) / 100 - 2 * holeVolume(t))
  })

  it('are cut out of a slanted interior wall', () => {
    const wall: Wall = { id: 'w', type: 'full', a: [100, 100], b: [400, 500], thickness: 10, height: 110, bulge: 0 }
    const pierced = interiorWallGeometry(wall, 250, [{ ...size, position: 250 }])
    expect(volume(pierced)).toBeCloseTo(5 * 2.5 * 0.1 - holeVolume(10))
    const plain = bounds(interiorWallGeometry(wall, 250))
    expect(bounds(pierced)).toEqual(plain)
  })

  it('can go from the floor to the ceiling and from end to end', () => {
    const geometry = outerWallGeometry(right, 250, [{ position: 200, width: 400, height: 250, sill: 0 }])
    expect(volume(geometry)).toBeCloseTo((4 * 2.5 - 3.99 * 2.49) * (OUTER_WALL_THICKNESS / 100))
  })

  it('have a pane that fills the hole, in the middle of the wall', () => {
    const { a, b } = right
    expect(bounds(panelGeometry({ type: 'window', ...size, position: 100 }, { a, b, faces: [-12, 0] }))).toEqual({ x: [505, 507], y: [90.5, 209.5], z: [50.5, 149.5] })
  })

  it('leave a hole down to the floor for a door, filled by a thicker leaf', () => {
    const { a, b } = right
    const door = { type: 'door', position: 100, width: 80, height: 204, sill: 0 } as const
    expect(volume(outerWallGeometry(right, 250, [door]))).toBeCloseTo((4 * 2.5 - 0.79 * 2.03) * (OUTER_WALL_THICKNESS / 100))
    expect(bounds(panelGeometry(door, { a, b, faces: [-12, 0] }))).toEqual({ x: [504, 508], y: [0.5, 203.5], z: [60.5, 139.5] })
  })
})
