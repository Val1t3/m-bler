import { fitLabel } from './label'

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
