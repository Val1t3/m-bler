import { Circle } from 'react-konva'
import { wallMiddle } from '@/domain/geometry/walls'
import type { Wall } from '@/domain/wall'
import type { Units } from '@/lib/units'
import { CenteredText } from './CenteredText'
import { wallLabel } from './label'
import type { PlanColors } from './usePlanColors'
import { WALL_HANDLE_NAMES, type WallHandle } from './wall-handles'

/** Radius of a handle, and distance from the wall to its label, in screen pixels. */
const HANDLE_RADIUS = 7
const LABEL_OFFSET = 14

interface WallOverlayProps {
  wall: Wall
  /** The handles to show, if the wall has them. */
  handles: readonly WallHandle[]
  units: Units
  /** Screen pixels per cm. */
  scale: number
  fontSize: number
  colors: PlanColors
}

/** The length of the wall being drawn or selected, and the handles that reshape it, on top of the plan. */
export function WallOverlay({ wall, handles, units, scale, fontSize, colors }: WallOverlayProps) {
  const label = wallLabel(wall, LABEL_OFFSET / scale, units)
  const positions = { a: wall.a, b: wall.b, bulge: wallMiddle(wall) }
  return (
    <>
      <CenteredText {...label} fontSize={fontSize * 0.95} fill={colors.foreground} halo={{ color: colors.floor, width: 4 }} />
      {handles
        .filter((handle) => handle !== 'bulge' || wall.type === 'curved')
        .map((handle) => (
          <Circle
            key={handle}
            name={WALL_HANDLE_NAMES[handle]}
            x={positions[handle][0]}
            y={positions[handle][1]}
            radius={HANDLE_RADIUS / scale}
            fill={colors.background}
            stroke={colors.primary}
            strokeWidth={2.5}
            strokeScaleEnabled={false}
          />
        ))}
    </>
  )
}
