import { memo } from 'react'
import { Circle, Ellipse, Group, Line, Rect } from 'react-konva'
import type { FurnitureModel } from '@/domain/furniture-model'
import { frontEdges, furnitureBox, lShapeOutline } from '@/domain/geometry/furniture'
import type { Instance } from '@/domain/instance'
import { safeColor } from '@/lib/color'
import { CenteredText } from './CenteredText'
import { fitLabel } from './label'
import type { PlanColors } from './usePlanColors'

/** Distance from the back of the selected furniture to its rotation handle, and the handle radius, in screen pixels. */
const HANDLE_OFFSET = 26
const HANDLE_RADIUS = 8
/** Under this size on screen, in pixels, the furniture is too small for its name. */
const MIN_LABEL_PX = 14

/** Prefix of the Konva id of a piece of furniture: `furniture:<instance id>`. */
export const FURNITURE_ID_PREFIX = 'furniture:'
/** Konva name of the rotation handle of the selected furniture. */
export const ROTATE_HANDLE = 'handle:rotate'

interface FurnitureShapeProps {
  instance: Instance
  model: FurnitureModel
  selected: boolean
  /** Out of the room or overlapping something: drawn in red. */
  conflict: boolean
  /** Screen pixels per cm. */
  scale: number
  colors: PlanColors
}

/** A piece of furniture on the plan, drawn around its center and turned by its rotation. */
export const FurnitureShape = memo(function FurnitureShape({ instance, model, selected, conflict, scale, colors }: FurnitureShapeProps) {
  const [w, d] = model.size
  const body = {
    fill: conflict ? colors.destructive : safeColor(model.color),
    stroke: selected ? colors.primary : conflict ? colors.conflictOutline : colors.furnitureOutline,
    strokeWidth: selected ? 3 : conflict ? 2 : 1.2,
    strokeScaleEnabled: false,
  }
  const box = furnitureBox(instance, model)
  const label = w * scale > MIN_LABEL_PX && d * scale > MIN_LABEL_PX ? fitLabel(model.name, (box.x2 - box.x1) * scale) : ''
  const handleY = -d / 2 - HANDLE_OFFSET / scale

  return (
    <Group id={FURNITURE_ID_PREFIX + instance.id} name="furniture" x={instance.x} y={instance.y} rotation={instance.rotation}>
      {model.shape === 'cylinder' ? (
        <Ellipse radiusX={w / 2} radiusY={d / 2} {...body} />
      ) : model.shape === 'angle' ? (
        <Line points={lShapeOutline(model).flat()} closed {...body} />
      ) : (
        <Rect x={-w / 2} y={-d / 2} width={w} height={d} cornerRadius={1.5} {...body} />
      )}
      {/* The front edge sits 3 screen pixels inside the outline. */}
      {frontEdges(model, 3 / scale).map(([from, to]) => (
        <Line
          key={`${from.join()}-${to.join()}`}
          points={[...from, ...to]}
          stroke={colors.furnitureFront}
          strokeWidth={3}
          lineCap="round"
          strokeScaleEnabled={false}
          listening={false}
        />
      ))}
      {label && (
        // The name stays level whatever the rotation of the furniture.
        <Group rotation={-instance.rotation} listening={false}>
          <CenteredText text={label} x={0} y={0} fontSize={12 / scale} fill={colors.furnitureLabel} fontStyle="800" halo={{ color: colors.furnitureLabelHalo, width: 3 }} />
        </Group>
      )}
      {selected && (
        <>
          <Line points={[0, -d / 2, 0, handleY]} stroke={colors.primary} strokeWidth={1.5} strokeScaleEnabled={false} listening={false} />
          <Circle
            name={ROTATE_HANDLE}
            y={handleY}
            radius={HANDLE_RADIUS / scale}
            fill={colors.background}
            stroke={colors.primary}
            strokeWidth={2.5}
            strokeScaleEnabled={false}
          />
        </>
      )}
    </Group>
  )
})
