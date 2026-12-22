import { hostSegment } from '@/domain/geometry/openings'
import type { Opening } from '@/domain/opening'
import { rectangleOutline } from '@/domain/room'
import type { Wall } from '@/domain/wall'
import { fitLabel, openingLabel, wallLabel } from './label'

describe('fitLabel', () => {
  it('keeps a name that fits', () => {
    expect(fitLabel('Sofa', 100)).toBe('Sofa')
  })

  it('cuts a long name with an ellipsis', () => {
    // (68 - 8) / 7.5 = 8 characters: 7 letters and the ellipsis.
    expect(fitLabel('Chest of drawers', 68)).toBe('Chest o…')
  })

  it('hides the name when the furniture is too narrow for it', () => {
    expect(fitLabel('Chest of drawers', 30)).toBe('')
  })
})

describe('wallLabel', () => {
  const wall: Wall = { id: 'w', type: 'full', a: [0, 100], b: [200, 100], thickness: 10, height: 250, bulge: 0 }

  it('sits beside the middle of the wall', () => {
    expect(wallLabel(wall, 15, 'metric')).toEqual({ text: '200 cm', x: 100, y: 120, rotation: 0 })
  })

  it('is never upside down', () => {
    expect(wallLabel({ ...wall, a: wall.b, b: wall.a }, 15, 'metric').rotation).toBe(0)
    expect(wallLabel({ ...wall, a: [0, 100], b: [0, 0] }, 15, 'metric').rotation).toBe(90)
  })

  it('sits outside the curve and gives its bulge', () => {
    expect(wallLabel({ ...wall, type: 'curved', bulge: 40 }, 15, 'metric')).toMatchObject({ text: '200 cm · bulge 40', x: 100, y: 160 })
    expect(wallLabel({ ...wall, type: 'curved', bulge: -40 }, 15, 'metric')).toMatchObject({ text: '200 cm · bulge 40', x: 100, y: 40 })
  })
})

describe('labels in feet and inches', () => {
  it('writes the lengths of a wall and of a window', () => {
    const wall: Wall = { id: 'w', type: 'curved', a: [0, 100], b: [200, 100], thickness: 10, height: 250, bulge: 40 }
    expect(wallLabel(wall, 15, 'imperial').text).toBe('6\' 6 3/4" · bulge 1\' 3 3/4"')
    const opening: Opening = { id: 'o', type: 'window', host: 'e0', position: 100, width: 80, height: 120, sill: 90 }
    const segment = hostSegment({ outline: rectangleOutline(400, 300), walls: [] }, 'e0')
    expect(segment && openingLabel(opening, segment, 15, 'imperial').text).toBe('2\' 7 1/2" · sill 2\' 11 1/2"')
  })
})

describe('openingLabel', () => {
  it('gives the width and the sill inside the room, never upside down', () => {
    const opening: Opening = { id: 'o', type: 'window', host: 'e2', position: 100, width: 80, height: 120, sill: 90 }
    // The bottom wall runs from right to left.
    const segment = hostSegment({ outline: rectangleOutline(400, 300), walls: [] }, 'e2')
    expect(segment && openingLabel(opening, segment, 15, 'metric')).toEqual({ text: '80 cm · sill 90', x: 300, y: 285, rotation: 0 })
  })

  it('goes past the floor that a door sweeps', () => {
    const door: Opening = { id: 'd', type: 'door', host: 'e0', position: 100, width: 80, height: 204, sill: 0, hinge: 'start', swing: 'right' }
    const segment = hostSegment({ outline: rectangleOutline(400, 300), walls: [] }, 'e0')
    expect(segment && openingLabel(door, segment, 15, 'metric')).toEqual({ text: '80 cm', x: 100, y: 95, rotation: 0 })
    expect(segment && openingLabel({ ...door, swing: 'left' }, segment, 15, 'metric').y).toBe(15)
  })
})
