import { formatNumber, parseNumberInput } from './format'
import { replaceLengthTags, type LengthBound } from './length-tags'

/*
 * The units lengths are shown and typed in. The scene, its JSON and every calculation stay in
 * centimeters: only the text on screen changes.
 */

/** Centimeters, or feet and inches. */
export const UNITS = ['metric', 'imperial'] as const
export type Units = (typeof UNITS)[number]

/** Name of the units next to a label, e.g. `Length (cm)`. */
export const UNIT_LABELS: Readonly<Record<Units, string>> = { metric: 'cm', imperial: 'ft in' }

export const CM_PER_INCH = 2.54
const INCHES_PER_FOOT = 12
const CM_PER_FOOT = CM_PER_INCH * INCHES_PER_FOOT
/** Lengths in inches are shown to the nearest quarter. */
const QUARTERS_PER_INCH = 4
const QUARTER_INCH = CM_PER_INCH / QUARTERS_PER_INCH
const FRACTIONS = ['', '1/4', '1/2', '3/4'] as const

/** Distance the arrow keys move the selection by, in cm: 1 cm or half an inch. */
export const NUDGE_STEPS: Readonly<Record<Units, number>> = { metric: 1, imperial: CM_PER_INCH / 2 }

/** Rounds to a millimeter, the precision stored in the scene. */
const toMillimeter = (cm: number) => Math.round(cm * 10) / 10

/** Absorbs the floating-point noise of a conversion, so that a bound already on a quarter inch stays there. */
const EPSILON = 1e-6

/** Number of quarter inches in `cm`: the nearest, or the closest one inside a bound. */
function quarterInches(cm: number, bound?: LengthBound): number {
  const quarters = cm / QUARTER_INCH
  if (bound === 'min') return Math.ceil(quarters - EPSILON)
  if (bound === 'max') return Math.floor(quarters + EPSILON)
  return Math.round(quarters)
}

/** Inches as text, from a positive number of quarters: `9`, `3/4` or `9 3/4`. */
function inchesText(quarters: number): string {
  const whole = Math.floor(quarters / QUARTERS_PER_INCH)
  const fraction = FRACTIONS[quarters % QUARTERS_PER_INCH]
  if (!fraction) return String(whole)
  return whole > 0 ? `${whole} ${fraction}` : fraction
}

/** Feet and inches, e.g. `13' 9 1/4"`; no feet under one foot. */
function feetAndInches(cm: number, bound?: LengthBound): string {
  const signed = quarterInches(cm, bound)
  const quarters = Math.abs(signed)
  const perFoot = INCHES_PER_FOOT * QUARTERS_PER_INCH
  const feet = Math.floor(quarters / perFoot)
  return `${signed < 0 ? '-' : ''}${feet > 0 ? `${feet}' ` : ''}${inchesText(quarters % perFoot)}"`
}

export interface LengthOptions {
  /** Rounds centimeters to a whole number, for the labels of the plan. Feet and inches keep their quarters. */
  whole?: boolean
}

/** A length without its unit in cm, for a text that already gives it: `420`, or `13' 9 1/4"`. */
export function formatLengthValue(cm: number, units: Units, { whole = false }: LengthOptions = {}): string {
  if (units === 'imperial') return feetAndInches(cm)
  return String(whole ? Math.round(cm) : toMillimeter(cm))
}

/** A length with its unit: `420 cm`, or `13' 9 1/4"`. */
export function formatLength(cm: number, units: Units, options?: LengthOptions): string {
  const value = formatLengthValue(cm, units, options)
  return units === 'imperial' ? value : `${value} ${UNIT_LABELS.metric}`
}

/** Dimensions side by side: `180 × 90 × 75 cm`, or `5' 10 3/4" × 2' 11 1/2" × 2' 5 1/2"`. */
export function formatSize(size: readonly number[], units: Units): string {
  const text = size.map((v) => formatLengthValue(v, units)).join(' × ')
  return units === 'imperial' ? text : `${text} ${UNIT_LABELS.metric}`
}

/** Dimensions where there is little room: in whole inches (`71 × 35 × 30 in`) rather than in feet. */
export function formatCompactSize(size: readonly number[], units: Units): string {
  if (units === 'metric') return formatSize(size, units)
  return `${size.map((v) => Math.max(1, Math.round(v / CM_PER_INCH))).join(' × ')} in`
}

/** The size of a grid square: `10 cm`, or `6"`, never in feet. */
export function formatGridSize(cm: number, units: Units): string {
  return units === 'imperial' ? `${inchesText(quarterInches(cm))}"` : formatLength(cm, units)
}

/** An area given in cm², in m² or square feet. */
export function formatArea(squareCentimeters: number, units: Units): string {
  if (units === 'imperial') return `${formatNumber(squareCentimeters / CM_PER_FOOT ** 2)} sq ft`
  return `${formatNumber(squareCentimeters / 1e4)} m²`
}

/** A volume given in cm³, in m³ or cubic feet. */
export function formatVolume(cubicCentimeters: number, units: Units): string {
  if (units === 'imperial') return `${formatNumber(cubicCentimeters / CM_PER_FOOT ** 3)} cu ft`
  return `${formatNumber(cubicCentimeters / 1e6)} m³`
}

/** A message of the domain or the store, with its lengths (see lib/length-tags) in the user's units. */
export function formatMessage(message: string, units: Units): string
export function formatMessage(message: string | undefined, units: Units): string | undefined
export function formatMessage(message: string | undefined, units: Units): string | undefined {
  if (message === undefined) return undefined
  const imperial = units === 'imperial'
  return replaceLengthTags(message, {
    bound: (cm, bound) => (imperial ? feetAndInches(cm, bound) : formatLength(cm, units)),
    range: (min, max) => {
      if (!imperial) return `${toMillimeter(min)} and ${formatLength(max, units)}`
      // A range narrower than a quarter inch may hold none: its bounds would come out reversed.
      const narrow = quarterInches(min, 'min') > quarterInches(max, 'max')
      return `${feetAndInches(min, narrow ? undefined : 'min')} and ${feetAndInches(max, narrow ? undefined : 'max')}`
    },
  })
}

/** How to type a length, for the notes under the forms. */
export const LENGTH_NOTES: Readonly<Record<Units, string>> = {
  metric: 'Dimensions in cm.',
  imperial: 'Dimensions in feet and inches, like 5\' 10". A number alone is in inches.',
}

/** The text of a field that holds a length in cm; empty when there is no number yet. */
export function lengthInputText(cm: number, units: Units): string {
  if (Number.isNaN(cm)) return ''
  return units === 'imperial' ? feetAndInches(cm) : String(cm)
}

const NUMBER = String.raw`\d+(?:\.\d+)?|\.\d+`
const INCHES = String.raw`(?:(?<whole>\d+)\s+)?(?<top>\d+)\/(?<bottom>\d+)|(?<inches>${NUMBER})`
const FEET_AND_INCHES = new RegExp(String.raw`^(?<sign>-)?\s*(?:(?<feet>${NUMBER})\s*')?\s*(?:(?:${INCHES})\s*"?)?$`)

/** Reads `5' 10"`, `5 ft 10 in`, `10 1/2"` or `70` (inches) into cm, to the millimeter; NaN for anything else. */
function parseFeetAndInches(text: string): number {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[’‘′]/g, "'")
    .replace(/[”“″]|''/g, '"')
    .replace(/\s*(?:feet|foot|ft)\.?/g, "'")
    .replace(/\s*(?:inches|inch|in)\.?/g, '"')
  const { sign, feet, whole, top, bottom, inches } = FEET_AND_INCHES.exec(normalized)?.groups ?? {}
  if (feet === undefined && inches === undefined && top === undefined) return Number.NaN
  const fraction = top === undefined ? 0 : Number(top) / Number(bottom)
  const total = Number(feet ?? 0) * INCHES_PER_FOOT + Number(inches ?? whole ?? 0) + fraction
  if (!Number.isFinite(total)) return Number.NaN
  return toMillimeter((sign ? -total : total) * CM_PER_INCH)
}

/** Reads a length typed in a field, in cm; NaN if it is not one, so that validation reports it. */
export function parseLengthInput(text: string, units: Units): number {
  return units === 'imperial' ? parseFeetAndInches(text) : parseNumberInput(text)
}

export interface LengthLimits {
  /** In cm. */
  min?: number
  max?: number
  step?: number
}

/** The input attributes of a length: a number field in cm, a text field for feet and inches. */
export function lengthInputProps(units: Units, limits: LengthLimits): { type: 'text' | 'number' } & LengthLimits {
  return units === 'imperial' ? { type: 'text' } : { type: 'number', ...limits }
}

/**
 * A coordinate in cm moved by `delta` cm with the keyboard. The scene is stored to the millimeter,
 * so half inches added to one another would drift: with imperial units, the move starts from
 * the quarter inch shown on screen.
 */
export function nudgeLength(cm: number, delta: number, units: Units): number {
  if (units === 'metric' || delta === 0) return cm + delta
  return quarterInches(cm) * QUARTER_INCH + delta
}
