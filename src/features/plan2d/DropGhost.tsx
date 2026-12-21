import { Group } from 'react-konva'
import type { ModelPreview } from '@/domain/catalog'
import { safeColor } from '@/lib/color'
import { CenteredText } from './CenteredText'
import { FurnitureBody } from './FurnitureBody'
import { fitLabel } from './label'
import type { PlanColors } from './usePlanColors'

/** Konva id of the ghost of a piece of furniture dragged from the catalog. */
export const DROP_GHOST_ID = 'drop-ghost'

interface DropGhostProps {
  model: ModelPreview
  /** Center of the piece if dropped now, in cm. */
  x: number
  y: number
  /** False when the piece would stick out of the room or overlap something: drawn in red. */
  valid: boolean
  scale: number
  colors: PlanColors
}

/** Where a piece dragged from the catalog would land, drawn translucent and unrotated. */
export function DropGhost({ model, x, y, valid, scale, colors }: DropGhostProps) {
  const label = fitLabel(model.name, model.size[0] * scale)
  return (
    <Group id={DROP_GHOST_ID} x={x} y={y} opacity={0.7} listening={false}>
      <FurnitureBody
        model={model}
        fill={valid ? safeColor(model.color) : colors.destructive}
        stroke={valid ? colors.furnitureOutline : colors.conflictOutline}
        strokeWidth={valid ? 1.2 : 2}
      />
      {label && (
        <CenteredText text={label} x={0} y={0} fontSize={12 / scale} fill={colors.furnitureLabel} fontStyle="800" halo={{ color: colors.furnitureLabelHalo, width: 3 }} />
      )}
    </Group>
  )
}
