const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/** Formats a number with at most one decimal, e.g. `15.1` or `1,250`. */
export function formatNumber(value: number): string {
  return numberFormat.format(value)
}

/** Plural helper for UI counters: `pluralize(2, 'wall')` → `2 walls`. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** Reads a number typed in a form field; an empty field is NaN, so validation reports it like any non-number. */
export function parseNumberInput(text: string): number {
  return text.trim() === '' ? Number.NaN : Number(text)
}
