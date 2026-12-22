import type { HostSegment, OpeningEnd } from '@/domain/geometry/openings'

/** Konva names of the handles of the selected window or door: one at each end, to change its width. */
export const OPENING_HANDLE_NAMES: Readonly<Record<OpeningEnd, string>> = { start: 'handle:opening-start', end: 'handle:opening-end' }

/** Two-way arrows, for each eighth of a turn clockwise on the plan, from the horizontal. */
const RESIZE_CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'] as const

/** The cursor of a handle that stretches a window or door along its wall: the two-way arrow closest to the direction of the wall. */
export function resizeCursor({ direction: [ux, uy] }: Pick<HostSegment, 'direction'>): (typeof RESIZE_CURSORS)[number] {
  const eighths = Math.round(Math.atan2(uy, ux) / (Math.PI / 4))
  // Both ways along the wall look the same.
  return RESIZE_CURSORS[(eighths + 4) % 4]
}
