import { Ellipse, Line, Rect } from 'react-konva'
import type { FurnitureModel } from '@/domain/furniture-model'
import { lShapeOutline } from '@/domain/geometry/furniture'

interface FurnitureBodyProps {
  model: Pick<FurnitureModel, 'size' | 'shape' | 'seatDepth' | 'returnSide'>
  fill: string
  stroke?: string
  strokeWidth?: number
}

/** The outline of a piece of furniture around its center: block, ellipse or L, by its shape. */
export function FurnitureBody({ model, ...style }: FurnitureBodyProps) {
  const [w, d] = model.size
  const body = { ...style, strokeScaleEnabled: false }
  if (model.shape === 'cylinder') return <Ellipse radiusX={w / 2} radiusY={d / 2} {...body} />
  if (model.shape === 'angle') return <Line points={lShapeOutline(model).flat()} closed {...body} />
  return <Rect x={-w / 2} y={-d / 2} width={w} height={d} cornerRadius={1.5} {...body} />
}
