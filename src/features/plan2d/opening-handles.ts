import type { OpeningEnd } from '@/domain/geometry/openings'

/** Konva names of the handles of the selected window: one at each end, to change its width. */
export const OPENING_HANDLE_NAMES: Readonly<Record<OpeningEnd, string>> = { start: 'handle:opening-start', end: 'handle:opening-end' }
