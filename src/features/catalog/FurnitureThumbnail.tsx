import type { ModelPreview } from '@/domain/catalog'
import { lShapeOutline } from '@/domain/geometry/furniture'
import { safeColor } from '@/lib/color'

/** Size of the drawing inside the 40 × 40 thumbnail, in its own units. */
const DRAWING = 30

/** The outline of a piece of furniture seen from above, scaled into a small rounded square. */
export function FurnitureThumbnail({ model }: { model: ModelPreview }) {
  const [w, d] = model.size
  const scale = DRAWING / Math.max(w, d)
  const color = safeColor(model.color)
  const width = w * scale
  const depth = d * scale
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="size-12" data-shape={model.shape}>
      <rect x={1} y={1} width={38} height={38} rx={8} fill={color} fillOpacity={0.13} />
      {model.shape === 'angle' ? (
        <polygon
          transform={`translate(20 20) scale(${scale})`}
          points={lShapeOutline(model)
            .map(([x, y]) => `${x},${y}`)
            .join(' ')}
          fill={color}
        />
      ) : model.shape === 'cylinder' ? (
        <ellipse cx={20} cy={20} rx={width / 2} ry={depth / 2} fill={color} />
      ) : (
        <rect x={20 - width / 2} y={20 - depth / 2} width={width} height={depth} rx={1.5} fill={color} />
      )}
    </svg>
  )
}
