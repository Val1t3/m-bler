/** Handles of the selected wall: its two ends, and the top of the arc of a curved one. */
export const WALL_HANDLES = ['a', 'b', 'bulge'] as const
export type WallHandle = (typeof WALL_HANDLES)[number]

/** Konva names of the handles. */
export const WALL_HANDLE_NAMES: Readonly<Record<WallHandle, string>> = { a: 'handle:wall-a', b: 'handle:wall-b', bulge: 'handle:wall-bulge' }
