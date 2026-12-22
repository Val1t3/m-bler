import { Layer, Rect } from 'react-konva'
import { OUTER_WALL_THICKNESS } from '@/domain/room'
import { formatLength, type Units } from '@/lib/units'
import { CenteredText } from './CenteredText'
import { GridPattern } from './GridPattern'
import type { PlanColors } from './usePlanColors'

interface RoomLayerProps {
  length: number
  width: number
  gridSize: number
  units: Units
  scale: number
  fontSize: number
  colors: PlanColors
}

/** The room seen from above: outer walls, floor, grid, and its length and width. */
export function RoomLayer({ length, width, gridSize, units, scale, fontSize, colors }: RoomLayerProps) {
  return (
    <Layer listening={false}>
      <Rect x={-OUTER_WALL_THICKNESS} y={-OUTER_WALL_THICKNESS} width={length + 2 * OUTER_WALL_THICKNESS} height={width + 2 * OUTER_WALL_THICKNESS} fill={colors.wall} />
      <Rect id="room-floor" width={length} height={width} fill={colors.floor} />
      <GridPattern length={length} width={width} gridSize={gridSize} units={units} scale={scale} color={colors.grid} majorColor={colors.gridMajor} />
      <CenteredText name="room-dimension" text={formatLength(length, units)} x={length / 2} y={-OUTER_WALL_THICKNESS - fontSize} fontSize={fontSize} fill={colors.muted} />
      <CenteredText
        text={formatLength(width, units)}
        x={-OUTER_WALL_THICKNESS - fontSize}
        y={width / 2}
        rotation={-90}
        fontSize={fontSize}
        fill={colors.muted}
      />
    </Layer>
  )
}
