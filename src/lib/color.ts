export const FALLBACK_COLOR = '#8a8f96'

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** Returns the color if it is a 6-digit hex color (the format of `<input type="color">`), else a neutral gray. */
export function safeColor(color: string | null | undefined): string {
  return color && HEX_COLOR.test(color) ? color : FALLBACK_COLOR
}
