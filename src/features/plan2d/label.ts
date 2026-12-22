import { effectiveBulge, wallMiddle } from '@/domain/geometry/walls'
import type { Wall } from '@/domain/wall'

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

/** Text and position (world cm) of the dimension of a wall: beside its middle, `offset` cm from it, and never upside down. */
export function wallLabel(wall: Wall, offset: number): { text: string; x: number; y: number; rotation: number } {
  const bulge = effectiveBulge(wall)
  const [mx, my] = wallMiddle(wall)
  const [dx, dy] = [wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]]
  const length = Math.hypot(dx, dy) || 1
  // On the outside of the curve.
  const away = (bulge < 0 ? -1 : 1) * (wall.thickness / 2 + offset)
  let rotation = (Math.atan2(dy, dx) * 180) / Math.PI
  if (rotation > 90) rotation -= 180
  else if (rotation <= -90) rotation += 180
  return {
    text: `${Math.round(length)} cm${bulge ? ` · bulge ${Math.round(Math.abs(bulge))}` : ''}`,
    x: mx - (dy / length) * away,
    y: my + (dx / length) * away,
    rotation,
  }
}
