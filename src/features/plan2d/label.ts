/** Average width of one character of the label, in screen pixels (12 px bold Nunito). */
const CHAR_WIDTH = 7.5

/**
 * The name to write on a piece of furniture that is `widthPx` screen pixels wide: cut with
 * an ellipsis when it does not fit, or empty when not even four characters fit.
 */
export function fitLabel(name: string, widthPx: number): string {
  const chars = Math.floor((widthPx - 8) / CHAR_WIDTH)
  if (name.length <= chars) return name
  return chars > 3 ? `${name.slice(0, chars - 1)}…` : ''
}
