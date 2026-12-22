const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/** Formats a number with at most one decimal, e.g. `15.1` or `1,250`. */
export function formatNumber(value: number): string {
  return numberFormat.format(value)
}

/** Converts an area in cm² to m², formatted. */
export function formatSquareMeters(squareCentimeters: number): string {
  return `${formatNumber(squareCentimeters / 1e4)} m²`
}

/** Converts a volume in cm³ to m³, formatted. */
export function formatCubicMeters(cubicCentimeters: number): string {
  return `${formatNumber(cubicCentimeters / 1e6)} m³`
}

/** Plural helper for UI counters: `pluralize(2, 'wall')` → `2 walls`. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** Reads a number typed in a form field; an empty field is NaN, so validation reports it like any non-number. */
export function parseNumberInput(text: string): number {
  return text.trim() === '' ? Number.NaN : Number(text)
}
