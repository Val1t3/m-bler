import { FALLBACK_COLOR, safeColor } from './color'
import { formatCubicMeters, formatNumber, formatSquareMeters, parseNumberInput, pluralize } from './format'
import { createId } from './ids'

describe('createId', () => {
  it('keeps the prefix and returns a different id on each call', () => {
    const a = createId('m')
    const b = createId('m')
    expect(a).toMatch(/^m[0-9a-f]{12}$/)
    expect(a).not.toBe(b)
  })
})

describe('format', () => {
  it('rounds to one decimal and groups thousands', () => {
    expect(formatNumber(15.12)).toBe('15.1')
    expect(formatNumber(1250)).toBe('1,250')
  })

  it('converts areas and volumes from centimeters', () => {
    expect(formatSquareMeters(420 * 360)).toBe('15.1 m²')
    expect(formatCubicMeters(420 * 360 * 250)).toBe('37.8 m³')
  })

  it('reads typed numbers, an empty field being no number', () => {
    expect(parseNumberInput(' 12.5 ')).toBe(12.5)
    expect(parseNumberInput('')).toBeNaN()
    expect(parseNumberInput('abc')).toBeNaN()
  })

  it('pluralizes counters', () => {
    expect(pluralize(1, 'wall')).toBe('1 wall')
    expect(pluralize(0, 'wall')).toBe('0 walls')
    expect(pluralize(2, 'piece', 'pieces of furniture')).toBe('2 pieces of furniture')
  })
})

describe('safeColor', () => {
  it.each(['#23877d', '#ABCDEF'])('keeps the valid color %s', (c) => {
    expect(safeColor(c)).toBe(c)
  })

  it.each([undefined, null, '', 'red', '#fff', '#12345g', 'url(x)'])('replaces %s with the fallback', (c) => {
    expect(safeColor(c)).toBe(FALLBACK_COLOR)
  })
})
