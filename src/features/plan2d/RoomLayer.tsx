import { Layer, Rect } from 'react-konva'
import { CenteredText } from './CenteredText'
import { GridPattern } from './GridPattern'
import type { PlanColors } from './usePlanColors'

/** Thickness of the outer walls drawn around the floor, in cm. */
const OUTER_WALL = 12

interface RoomLayerProps {
  length: number
  width: number
  gridSize: number
  scale: number
  fontSize: number
  colors: PlanColors
}

/** The room seen from above: outer walls, floor, grid, and its length and width. */
export function RoomLayer({ length, width, gridSize, scale, fontSize, colors }: RoomLayerProps) {
  return (
    <Layer listening={false}>
      <Rect x={-OUTER_WALL} y={-OUTER_WALL} width={length + 2 * OUTER_WALL} height={width + 2 * OUTER_WALL} fill={colors.wall} />
      <Rect width={length} height={width} fill={colors.floor} />
      <GridPattern length={length} width={width} gridSize={gridSize} scale={scale} color={colors.grid} majorColor={colors.gridMajor} />
      <CenteredText text={`${length} cm`} x={length / 2} y={-OUTER_WALL - fontSize} fontSize={fontSize} fill={colors.muted} />
      <CenteredText
        text={`${width} cm`}
        x={-OUTER_WALL - fontSize}
        y={width / 2}
        rotation={-90}
        fontSize={fontSize}
        fill={colors.muted}
      />
    </Layer>
  )
}
