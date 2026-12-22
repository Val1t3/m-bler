import { memo } from 'react'
import { Group, Line } from 'react-konva'
import { clamp } from '@/domain/geometry/math'
import { wallHeight, wallOutline } from '@/domain/geometry/walls'
import type { Wall } from '@/domain/wall'
import type { PlanColors } from './usePlanColors'

/** Prefix of the Konva id of an interior wall: `wall:<wall id>`. */
export const WALL_ID_PREFIX = 'wall:'

/** Width that takes the pointer along the outline, in screen pixels: a thin wall stays easy to grab. */
const HIT_WIDTH = 8

interface WallShapeProps {
  wall: Wall
  /** Ceiling height of the room, in cm. */
  roomHeight: number
  selected: boolean
  /** Still being drawn: dashed, and it takes no pointer events. */
  draft?: boolean
  colors: PlanColors
}

/** An interior wall seen from above; the lower it is, the lighter its color. */
export const WallShape = memo(function WallShape({ wall, roomHeight, selected, draft = false, colors }: WallShapeProps) {
  const points = wallOutline(wall).flat()
  return (
    <Group id={WALL_ID_PREFIX + wall.id} name="wall" listening={!draft}>
      <Line points={points} closed fill={colors.wall} opacity={0.3 + 0.7 * clamp(wallHeight(wall, roomHeight) / roomHeight, 0, 1)} />
      <Line
        points={points}
        closed
        stroke={selected || draft ? colors.primary : colors.wall}
        strokeWidth={selected ? 2.5 : 1}
        dash={draft ? [5, 3] : undefined}
        lineJoin="round"
        strokeScaleEnabled={false}
        hitStrokeWidth={HIT_WIDTH}
      />
    </Group>
  )
})
