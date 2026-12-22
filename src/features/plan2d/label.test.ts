import type { Wall } from '@/domain/wall'
import { fitLabel, wallLabel } from './label'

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
    expect(wallLabel(wall, 15)).toEqual({ text: '200 cm', x: 100, y: 120, rotation: 0 })
  })

  it('is never upside down', () => {
    expect(wallLabel({ ...wall, a: wall.b, b: wall.a }, 15).rotation).toBe(0)
    expect(wallLabel({ ...wall, a: [0, 100], b: [0, 0] }, 15).rotation).toBe(90)
  })

  it('sits outside the curve and gives its bulge', () => {
    expect(wallLabel({ ...wall, type: 'curved', bulge: 40 }, 15)).toMatchObject({ text: '200 cm · bulge 40', x: 100, y: 160 })
    expect(wallLabel({ ...wall, type: 'curved', bulge: -40 }, 15)).toMatchObject({ text: '200 cm · bulge 40', x: 100, y: 40 })
  })
})
