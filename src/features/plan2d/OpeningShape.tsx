import { memo } from 'react'
import { Group, Line } from 'react-konva'
import { openingEnds, openingOutline, type HostSegment } from '@/domain/geometry/openings'
import type { Opening } from '@/domain/opening'
import { DoorLeaf } from './DoorLeaf'
import type { PlanColors } from './usePlanColors'

/** Prefix of the Konva id of a window or a door: `opening:<its id>`. */
export const OPENING_ID_PREFIX = 'opening:'

/** Konva id of the preview of a window or a door under the pointer, with their tools. */
export const OPENING_GHOST_ID = 'opening-ghost'

/** Width that takes the pointer along the outline, in screen pixels: an opening in a thin wall stays easy to grab. */
const HIT_WIDTH = 8

interface OpeningShapeProps {
  opening: Opening
  /** The wall that holds it. */
  segment: HostSegment
  selected: boolean
  /** It cannot be built as it is: drawn in red. */
  invalid: boolean
  /** Not in the scene yet: translucent, and it takes no pointer events. */
  ghost?: boolean
  colors: PlanColors
}

/** A window seen from above: a pane across its wall, with the line of the glass; or a door: its frame, its open leaf and the arc it follows. */
export const OpeningShape = memo(function OpeningShape({ opening, segment, selected, invalid, ghost = false, colors }: OpeningShapeProps) {
  const { start, end } = openingEnds(opening, segment)
  const isDoor = opening.type === 'door'
  const [fill, line] = isDoor ? [colors.door, colors.doorOutline] : [colors.window, colors.windowOutline]
  const outline = invalid ? colors.conflictOutline : line
  return (
    <Group id={ghost ? OPENING_GHOST_ID : OPENING_ID_PREFIX + opening.id} name={ghost ? undefined : 'opening'} opacity={ghost ? 0.7 : 1} listening={!ghost}>
      <Line
        points={openingOutline(opening, segment).flat()}
        closed
        fill={invalid ? colors.destructive : fill}
        stroke={selected ? colors.primary : outline}
        strokeWidth={selected ? 2.5 : 1.2}
        strokeScaleEnabled={false}
        hitStrokeWidth={HIT_WIDTH}
      />
      {isDoor ? (
        <DoorLeaf door={opening} segment={segment} color={selected ? colors.primary : outline} />
      ) : (
        <Line points={[...start, ...end]} stroke={outline} strokeWidth={1} strokeScaleEnabled={false} listening={false} />
      )}
    </Group>
  )
})
