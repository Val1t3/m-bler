import { lengthRangeTag, maxLengthTag, minLengthTag } from './length-tags'
import {
  formatArea,
  formatCompactSize,
  formatGridSize,
  formatLength,
  formatLengthValue,
  formatMessage,
  formatSize,
  formatVolume,
  lengthInputText,
  nudgeLength,
  parseLengthInput,
} from './units'

describe('lengths', () => {
  it.each([
    [420, '13\' 9 1/4"'],
    [365.76, '12\' 0"'],
    [30.4, '1\' 0"'],
    [25.4, '10"'],
    [1.27, '1/2"'],
    [0, '0"'],
    [-0.1, '0"'],
    [-45.72, '-1\' 6"'],
  ])('writes %d cm as %s', (cm, text) => {
    expect(formatLength(cm, 'imperial')).toBe(text)
  })

  it('writes centimeters to the millimeter, or whole', () => {
    expect(formatLength(224.06, 'metric')).toBe('224.1 cm')
    expect(formatLength(224.06, 'metric', { whole: true })).toBe('224 cm')
    expect(formatLengthValue(224.06, 'metric', { whole: true })).toBe('224')
  })

  it('writes dimensions side by side', () => {
    expect(formatSize([180, 90, 75], 'metric')).toBe('180 × 90 × 75 cm')
    expect(formatSize([180, 90], 'imperial')).toBe('5\' 10 3/4" × 2\' 11 1/2"')
    expect(formatCompactSize([180, 90, 75], 'metric')).toBe('180 × 90 × 75 cm')
    expect(formatCompactSize([180, 90, 1], 'imperial')).toBe('71 × 35 × 1 in')
  })

  it('writes the size of a grid square in inches', () => {
    expect(formatGridSize(60.96, 'imperial')).toBe('24"')
    expect(formatGridSize(25, 'metric')).toBe('25 cm')
  })

  it('writes areas and volumes', () => {
    expect(formatArea(420 * 360, 'metric')).toBe('15.1 m²')
    expect(formatVolume(420 * 360 * 250, 'metric')).toBe('37.8 m³')
    expect(formatArea(420 * 360, 'imperial')).toBe('162.8 sq ft')
    expect(formatVolume(420 * 360 * 250, 'imperial')).toBe('1,334.9 cu ft')
  })
})

describe('parseLengthInput', () => {
  it.each([
    ['5\' 10"', 177.8],
    ['5\'10', 177.8],
    ['5 ft 10 in', 177.8],
    ['5ft. 10in.', 177.8],
    ['5 feet 10 inches', 177.8],
    ['5’ 10”', 177.8],
    ["5' 10''", 177.8],
    ['70"', 177.8],
    [' 70 ', 177.8],
    ["5'", 152.4],
    ["5.5'", 167.6],
    ['5\' 10 1/2"', 179.1],
    ['10 1/2', 26.7],
    ['3/4"', 1.9],
    ['.5', 1.3],
    ['-1\' 6"', -45.7],
    ['0', 0],
  ])('reads %s', (text, cm) => {
    expect(parseLengthInput(text, 'imperial')).toBe(cm)
  })

  it.each(['', ' ', '-', '"', 'wide', '180 cm', '5 10', '1/0', "5' 10' 3", '1e3'])('refuses "%s"', (text) => {
    expect(parseLengthInput(text, 'imperial')).toBeNaN()
  })

  it('reads centimeters', () => {
    expect(parseLengthInput(' 12.5 ', 'metric')).toBe(12.5)
    expect(parseLengthInput('', 'metric')).toBeNaN()
  })

  it('shows again what it read', () => {
    for (let quarters = 0; quarters < 500; quarters++) {
      const text = formatLength(quarters * 0.635, 'imperial')
      expect(lengthInputText(parseLengthInput(text, 'imperial'), 'imperial')).toBe(text)
    }
    expect(lengthInputText(12.55, 'metric')).toBe('12.55')
    expect(lengthInputText(Number.NaN, 'imperial')).toBe('')
  })
})

describe('formatMessage', () => {
  const message = `Between ${lengthRangeTag(-150, 600.5)}, from ${minLengthTag(20)} to ${maxLengthTag(400)}.`

  it('writes the lengths of a message in the units of the user', () => {
    expect(formatMessage(message, 'metric')).toBe('Between -150 and 600.5 cm, from 20 cm to 400 cm.')
    expect(formatMessage(message, 'imperial')).toBe('Between -4\' 11" and 19\' 8 1/4", from 8" to 13\' 1 1/4".')
  })

  it('keeps the bounds of a range narrower than a quarter inch in order', () => {
    expect(formatMessage(lengthRangeTag(50, 50), 'imperial')).toBe('1\' 7 3/4" and 1\' 7 3/4"')
  })

  it('leaves a message without lengths as it is', () => {
    expect(formatMessage('Enter a number.', 'imperial')).toBe('Enter a number.')
    expect(formatMessage(undefined, 'imperial')).toBeUndefined()
  })

  it.each([1, 10, 20, 50, 60, 150, 600, 1000, 3000])('gives limits of %d cm that are accepted once typed', (cm) => {
    expect(parseLengthInput(formatMessage(minLengthTag(cm), 'imperial'), 'imperial')).toBeGreaterThanOrEqual(cm)
    expect(parseLengthInput(formatMessage(maxLengthTag(cm), 'imperial'), 'imperial')).toBeLessThanOrEqual(cm)
  })
})

describe('nudgeLength', () => {
  it('moves from the quarter inch shown, with imperial units only', () => {
    expect(nudgeLength(50, 1, 'metric')).toBe(51)
    expect(nudgeLength(50, 1.27, 'imperial')).toBeCloseTo(19.75 * 2.54 + 1.27)
    expect(nudgeLength(50, 0, 'imperial')).toBe(50)
  })
})
