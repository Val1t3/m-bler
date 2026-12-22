import type { Door, Opening } from '../opening'
import { rectangleOutline, type Room } from '../room'
import type { Wall } from '../wall'
import {
  createOpening,
  doorClearance,
  doorSwing,
  freePositionBeside,
  hostPoint,
  hostSegment,
  nearestHost,
  openingEnds,
  openingFits,
  openingOutline,
  openingProblem,
  planSide,
  positionAlong,
  resizeOpening,
  slideDirection,
  slideOpening,
  type HostSegment,
} from './openings'

const wall = (id: string, a: Wall['a'], b: Wall['b'], type: Wall['type'] = 'full'): Wall => ({ id, type, a, b, thickness: 10, height: 110, bulge: 0 })
const opening = (id: string, position: number, width = 100, host = 'e0'): Extract<Opening, { type: 'window' }> => ({ id, type: 'window', host, position, width, height: 120, sill: 90 })
const door = (host: string, options: Partial<Pick<Door, 'hinge' | 'swing'>> = {}): Door => ({
  id: 'd', type: 'door', host, position: 50, width: 80, height: 204, sill: 0, hinge: 'start', swing: 'right', ...options,
})

const room: Pick<Room, 'outline' | 'walls' | 'height' | 'openings'> = {
  outline: rectangleOutline(400, 300),
  height: 250,
  walls: [wall('w', [100, 100], [100, 200]), wall('half', [200, 100], [200, 200], 'half'), wall('short', [300, 100], [315, 100])],
  openings: [],
}

const segment = (host: string): HostSegment => {
  const found = hostSegment(room, host)
  if (!found) throw new Error(`No wall ${host}`)
  return found
}

describe('hostSegment', () => {
  it('has the inside of the room on the right of each side', () => {
    for (const host of ['e0', 'e1', 'e2', 'e3']) {
      const s = segment(host)
      const [x, y] = hostPoint(s, s.length / 2, 10)
      expect(x > 0 && x < 400 && y > 0 && y < 300).toBe(true)
      expect(s.faces).toEqual([-12, 0])
    }
  })

  it('follows a full interior wall, and no other', () => {
    expect(segment('w')).toMatchObject({ length: 100, direction: [0, 1], faces: [-5, 5] })
    expect(hostSegment(room, 'half')).toBeUndefined()
    expect(hostSegment(room, 'missing')).toBeUndefined()
  })

  it('projects a point on the wall', () => {
    expect(positionAlong(segment('e2'), [150, 280])).toBe(250)
    expect(positionAlong(segment('w'), [130, 80])).toBe(-20)
  })
})

describe('nearestHost', () => {
  it.each([
    ['the outer wall under the pointer', [150, -6], { host: 'e0', position: 150 }],
    ['an outer wall from inside the room', [385, 120], { host: 'e1', position: 120 }],
    ['an outer wall that runs backwards', [150, 310], { host: 'e2', position: 250 }],
    ['an interior full wall', [110, 130], { host: 'w', position: 30 }],
    ['the end of a wall for a pointer past it', [100, 210], { host: 'w', position: 100 }],
    ['nothing in the middle of the floor', [250, 200], undefined],
    ['nothing on a half wall', [200, 150], undefined],
    ['nothing on a wall too short for a window', [308, 100], undefined],
  ] as const)('finds %s', (_, [x, y], expected) => {
    expect(nearestHost(room, [x, y], 20)).toEqual(expected)
  })
})

describe('createOpening', () => {
  it('centers the window on the pointer, its start on the grid', () => {
    expect(createOpening(room, 'e0', 153, { grid: 10 })).toMatchObject({ type: 'window', host: 'e0', position: 150, width: 100, height: 120, sill: 90 })
    expect(createOpening(room, 'e0', 153)?.position).toBe(153)
  })

  it('stays inside the wall', () => {
    expect(createOpening(room, 'e0', 5, { grid: 10 })?.position).toBe(50)
    expect(createOpening(room, 'e0', 398, { grid: 10 })?.position).toBe(350)
  })

  it('fits a short wall and a low ceiling', () => {
    expect(createOpening(room, 'w', 50, { grid: 10 })).toMatchObject({ width: 80, position: 50 })
    expect(createOpening({ ...room, height: 150 }, 'e0', 100)).toMatchObject({ height: 60, sill: 90 })
    expect(createOpening({ ...room, height: 209.7 }, 'e0', 100)?.height).toBe(119.7)
  })

  it('makes a door that stands on the floor and opens into the room', () => {
    expect(createOpening(room, 'e0', 153, { type: 'door', grid: 10 })).toMatchObject({
      type: 'door', position: 151.5, width: 83, height: 204, sill: 0, hinge: 'start', swing: 'right',
    })
    expect(createOpening({ ...room, height: 180 }, 'w', 50, { type: 'door' })).toMatchObject({ width: 80, height: 180 })
  })

  it('needs a wall that can hold it', () => {
    for (const host of ['half', 'short', 'missing']) expect(createOpening(room, host, 5)).toBeUndefined()
  })
})

describe('slideOpening and resizeOpening', () => {
  it('slides on the grid, or freely, without leaving the wall', () => {
    expect(slideOpening(opening('o', 100, 85), 400, 158, 10).position).toBe(162.5)
    expect(slideOpening(opening('o', 100, 85), 400, 158.04).position).toBe(158)
    expect(slideOpening(opening('o', 100, 85), 400, 1000, 10).position).toBe(357.5)
  })

  it('moves one end and keeps the other', () => {
    expect(resizeOpening(opening('o', 100), 400, 'end', 203, 10)).toMatchObject({ position: 125, width: 150 })
    expect(resizeOpening(opening('o', 100), 400, 'start', 18, 10)).toMatchObject({ position: 85, width: 130 })
  })

  it('stops at the narrowest width and at the ends of the wall', () => {
    expect(resizeOpening(opening('o', 100), 400, 'end', 0, 10)).toMatchObject({ position: 60, width: 20 })
    expect(resizeOpening(opening('o', 100), 400, 'start', 300, 10)).toMatchObject({ position: 140, width: 20 })
    expect(resizeOpening(opening('o', 100), 400, 'end', 900, 10)).toMatchObject({ position: 225, width: 350 })
    expect(resizeOpening(opening('o', 100), 400, 'start', -90, 10)).toMatchObject({ position: 75, width: 150 })
  })

  it('does not drift over a long free drag, on a wall of any length', () => {
    const length = Math.hypot(200, 201)
    let window = slideOpening(opening('o', 100), length, 1000)
    const fixed = window.position + window.width / 2
    for (let k = 0; k < 500; k++) {
      window = resizeOpening(window, length, 'start', 37.77 + ((k * 7.313) % 90))
      expect(openingFits(window, length)).toBe(true)
    }
    expect(Math.abs(window.position + window.width / 2 - fixed)).toBeLessThan(0.11)
  })
})

describe('openingProblem', () => {
  it('reports a window above the ceiling, or over another one on the same wall', () => {
    const placed = { height: 250, openings: [opening('o1', 100), opening('o2', 200), opening('o3', 100, 100, 'e1')] }
    expect(openingProblem(opening('o1', 100), placed)).toBeUndefined()
    expect(openingProblem({ ...opening('o1', 100), sill: 130 }, placed)).toBeUndefined()
    expect(openingProblem({ ...opening('o1', 100), sill: 131 }, placed)).toBe('above-ceiling')
    expect(openingProblem(opening('new', 260), placed)).toBe('overlap')
  })
})

describe('openingProblem of a door', () => {
  it('reports a door over a window, or taller than the ceiling', () => {
    expect(openingProblem(door('e0'), { height: 250, openings: [opening('o', 120)] })).toBe('overlap')
    expect(openingProblem(door('e0'), { height: 250, openings: [opening('o', 140)] })).toBeUndefined()
    expect(openingProblem(door('e0'), { height: 200, openings: [] })).toBe('above-ceiling')
  })
})

describe('doorSwing', () => {
  const rounded = (points: readonly (readonly number[])[]) => points.map((p) => p.map((v) => Math.round(v * 100) / 100 + 0))
  /** The hinge, the tip of the open leaf, and its closed position. */
  const swing = (d: Door) => {
    const { hinge, tip, sweep } = doorSwing(d, segment(d.host))
    return rounded([hinge, tip, sweep[sweep.length - 1]])
  }

  it.each([
    ['e0', [[10, 0], [10, 80], [90, 0]]],
    ['e1', [[400, 10], [320, 10], [400, 90]]],
    ['e2', [[390, 300], [390, 220], [310, 300]]],
    ['e3', [[0, 290], [80, 290], [0, 210]]],
    ['w', [[95, 110], [15, 110], [95, 190]]],
  ])('opens on the right of the wall %s, from its start', (host, expected) => {
    expect(swing(door(host))).toEqual(expected)
  })

  it('opens from the other end, or to the other side', () => {
    expect(swing(door('e0', { hinge: 'end' }))).toEqual([[90, 0], [90, 80], [10, 0]])
    expect(swing(door('e0', { swing: 'left' }))).toEqual([[10, -12], [10, -92], [90, -12]])
    expect(swing(door('w', { swing: 'left', hinge: 'end' }))).toEqual([[105, 190], [185, 190], [105, 110]])
  })

  it('sweeps a quarter of a disc around its hinges', () => {
    const { hinge, sweep } = doorSwing(door('w'), segment('w'))
    expect(sweep[0]).toEqual(hinge)
    for (const p of sweep.slice(1)) expect(Math.hypot(p[0] - hinge[0], p[1] - hinge[1])).toBeCloseTo(80)
  })

  it('takes no floor of the room when it opens out of it', () => {
    expect(doorClearance(door('e0'), room)).toHaveLength(18)
    expect(doorClearance(door('e0', { swing: 'left' }), room)).toBeUndefined()
    expect(doorClearance(door('w', { swing: 'left' }), room)).toHaveLength(18)
    expect(doorClearance(door('missing'), room)).toBeUndefined()
  })
})

describe('planSide', () => {
  it('names the closest side of the plan', () => {
    expect([[1, 0], [-1, 0.5], [0, 1], [0.2, -1]].map(([x, y]) => planSide([x, y]))).toEqual(['right', 'left', 'bottom', 'top'])
  })
})

describe('freePositionBeside', () => {
  const beside = (...openings: Opening[]) => freePositionBeside(openings[0], { ...room, openings })

  it('goes after the window, else before it, 20 cm away', () => {
    expect(beside(opening('o', 100))).toBe(220)
    expect(beside(opening('o', 300))).toBe(180)
  })

  it('skips the other windows, and tightens the spacing if it has to', () => {
    expect(beside(opening('o', 50, 60), opening('p', 130, 60))).toBe(210)
    expect(beside(opening('o', 100, 200))).toBe(300)
  })

  it('gives up on a full wall', () => {
    expect(beside(opening('o', 200, 300))).toBeUndefined()
  })
})

describe('window on the plan', () => {
  it('covers the thickness of its wall', () => {
    expect(openingOutline(opening('o', 100), segment('e1'))).toEqual([[412, 50], [412, 150], [400, 150], [400, 50]])
    expect(openingEnds(opening('o', 100), segment('e1'))).toEqual({ start: [406, 50], end: [406, 150] })
  })

  it('slides the way an arrow points, unless it points across the wall', () => {
    expect(slideDirection(segment('e0'), 1, 0)).toBe(1)
    expect(slideDirection(segment('e2'), 1, 0)).toBe(-1)
    expect(slideDirection(segment('e2'), 0, 1)).toBe(0)
    const diagonal = { ...segment('e0'), direction: [Math.SQRT1_2, -Math.SQRT1_2] } satisfies HostSegment
    expect([slideDirection(diagonal, 1, 0), slideDirection(diagonal, 0, 1)]).toEqual([1, -1])
  })
})
