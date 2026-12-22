import { effectiveBulge, wallMiddle } from '@/domain/geometry/walls'
import { hostPoint, type HostSegment } from '@/domain/geometry/openings'
import type { Opening } from '@/domain/opening'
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

/** A text on the plan, centered on x, y (world cm). */
interface PlanLabel {
  text: string
  x: number
  y: number
  rotation: number
}

/** Rotation in degrees of a text written along `dx, dy`, never upside down. */
function textRotation(dx: number, dy: number): number {
  const rotation = (Math.atan2(dy, dx) * 180) / Math.PI
  if (rotation > 90) return rotation - 180
  return rotation <= -90 ? rotation + 180 : rotation
}

/** Distance from the wall to the dimensions of a window or door, in screen pixels. */
export const OPENING_LABEL_OFFSET = 14

/**
 * The dimensions of a window or a door, written along its wall `offset` cm from it, on its right:
 * inside the room, for an outer wall. A door that opens there has them past the floor it sweeps.
 */
export function openingLabel(opening: Opening, segment: HostSegment, offset: number): PlanLabel {
  const swept = opening.type === 'door' && opening.swing === 'right' ? opening.width : 0
  const [x, y] = hostPoint(segment, opening.position, segment.faces[1] + swept + offset)
  const width = `${Math.round(opening.width)} cm`
  return { text: opening.type === 'door' ? width : `${width} · sill ${Math.round(opening.sill)}`, x, y, rotation: textRotation(...segment.direction) }
}

/** Text and position of the dimension of a wall: beside its middle, `offset` cm from it. */
export function wallLabel(wall: Wall, offset: number): PlanLabel {
  const bulge = effectiveBulge(wall)
  const [mx, my] = wallMiddle(wall)
  const [dx, dy] = [wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]]
  const length = Math.hypot(dx, dy) || 1
  // On the outside of the curve.
  const away = (bulge < 0 ? -1 : 1) * (wall.thickness / 2 + offset)
  return {
    text: `${Math.round(length)} cm${bulge ? ` · bulge ${Math.round(Math.abs(bulge))}` : ''}`,
    x: mx - (dy / length) * away,
    y: my + (dx / length) * away,
    rotation: textRotation(dx, dy),
  }
}
