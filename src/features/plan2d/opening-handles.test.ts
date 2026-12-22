import type { Point } from '@/domain/geometry/math'
import { resizeCursor } from './opening-handles'

describe('resizeCursor', () => {
  it.each<[string, Point, string]>([
    ['a horizontal wall', [1, 0], 'ew-resize'],
    ['a horizontal wall that runs backwards', [-1, 0], 'ew-resize'],
    ['a vertical wall', [0, 1], 'ns-resize'],
    ['a vertical wall that runs upwards', [0, -1], 'ns-resize'],
    ['a wall that goes down to the right', [Math.SQRT1_2, Math.SQRT1_2], 'nwse-resize'],
    ['a wall that goes up to the left', [-Math.SQRT1_2, -Math.SQRT1_2], 'nwse-resize'],
    ['a wall that goes up to the right', [Math.SQRT1_2, -Math.SQRT1_2], 'nesw-resize'],
    ['a slightly slanted wall', [0.98, 0.2], 'ew-resize'],
  ])('follows %s', (_, direction, cursor) => {
    expect(resizeCursor({ direction })).toBe(cursor)
  })
})
