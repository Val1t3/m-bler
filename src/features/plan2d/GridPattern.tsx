import type { Context } from 'konva/lib/Context'
import { Shape } from 'react-konva'

interface GridPatternProps {
  /** Area covered by the grid, from 0,0, in cm. */
  length: number
  width: number
  /** Size of a square, in cm. */
  gridSize: number
  /** Screen pixels per cm. */
  scale: number
  color: string
  majorColor: string
}

/** Below this size on screen, in pixels, the small squares turn into noise: only the meter lines stay. */
const MIN_SQUARE_PX = 4
/** Spacing of the major lines, in cm. */
const MAJOR_STEP = 100

function strokeLines(ctx: Context, length: number, width: number, step: number) {
  ctx.beginPath()
  for (let x = step; x < length; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, width)
  }
  for (let y = step; y < width; y += step) {
    ctx.moveTo(0, y)
    ctx.lineTo(length, y)
  }
}

/** The floor grid: a line every `gridSize` cm, and a darker one every meter. */
export function GridPattern({ length, width, gridSize, scale, color, majorColor }: GridPatternProps) {
  return (
    <>
      {gridSize * scale >= MIN_SQUARE_PX && (
        <Shape
          sceneFunc={(ctx, shape) => {
            strokeLines(ctx, length, width, gridSize)
            ctx.strokeShape(shape)
          }}
          stroke={color}
          strokeWidth={0.6}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      <Shape
        sceneFunc={(ctx, shape) => {
          strokeLines(ctx, length, width, MAJOR_STEP)
          ctx.strokeShape(shape)
        }}
        stroke={majorColor}
        strokeWidth={1.2}
        strokeScaleEnabled={false}
        listening={false}
      />
    </>
  )
}
