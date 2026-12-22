import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { CATEGORIES } from '@/domain/catalog'
import { FURNITURE_LIMITS } from '@/domain/furniture-model'
import { furnitureBox } from '@/domain/geometry/furniture'
import { TIGHT_CLEARANCE, wallClearances } from '@/domain/geometry/stats'
import { roomSize } from '@/domain/room'
import { parseNumberInput } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstance, selectInstanceCounts, selectIssues, selectModel, selectRoom } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { CATEGORY_OPTIONS, RETURN_SIDE_OPTIONS, SHAPE_OPTIONS } from './furniture-options'
import { Field } from './Field'
import { InspectorMessage } from './InspectorMessage'
import { SelectField } from './SelectField'

/** Rotation of the ↺ / ↻ buttons and step of the rotation field, in degrees. */
const ROTATION_STEP = 15

const SIZE_LABELS = ['Width', 'Depth', 'Height'] as const

const actionClass = 'min-h-9 rounded-full bg-secondary px-3 text-sm shadow-none hover:bg-accent hover:text-accent-foreground'

/**
 * The inspector of the selected piece of furniture: quick actions, warnings, distances to the
 * walls, its position, and the fields of its model, which change every copy placed.
 */
export function FurnitureInspector({ instanceId }: { instanceId: string }) {
  const instance = useLayoutStore(selectInstance(instanceId))
  const model = useLayoutStore(selectModel(instance?.modelId))
  const copies = useLayoutStore((s) => (instance ? (selectInstanceCounts(s).get(instance.modelId) ?? 0) : 0))
  const issue = useLayoutStore((s) => selectIssues(s).get(instanceId))
  const room = useLayoutStore(selectRoom)
  const [error, setError] = useState<string>()
  if (!instance || !model) return null

  const layout = () => useLayoutStore.getState()
  const place = (input: Record<string, number>) => setError(layout().positionInstance(instance.id, input))
  const edit = (input: Record<string, unknown>) => setError(layout().updateModel(model.id, input))
  const gaps = wallClearances(furnitureBox(instance, model), roomSize(room))
  const distances = [
    ['left', gaps.left],
    ['right', gaps.right],
    ['top', gaps.top],
    ['bottom', gaps.bottom],
  ] as const
  const { min, max } = FURNITURE_LIMITS.size

  return (
    <>
      <h2 className="mb-0.5 text-[25px] leading-tight break-words">{model.name}</h2>
      <p className="m-0 text-sm text-muted-foreground">
        {CATEGORIES[model.category].label} · {model.size.join(' × ')} cm
      </p>
      <div role="group" aria-label="Furniture actions" className="my-3 flex flex-wrap gap-1.5">
        <Button variant="secondary" className={actionClass} aria-label={`Rotate left by ${ROTATION_STEP}°`} onClick={() => layout().rotateInstance(instance.id, -ROTATION_STEP)}>
          ↺ {ROTATION_STEP}°
        </Button>
        <Button variant="secondary" className={actionClass} aria-label={`Rotate right by ${ROTATION_STEP}°`} onClick={() => layout().rotateInstance(instance.id, ROTATION_STEP)}>
          ↻ {ROTATION_STEP}°
        </Button>
        <Button
          variant="secondary"
          className={actionClass}
          onClick={() => {
            const copy = layout().duplicateInstance(instance.id)
            if (copy) useUiStore.getState().select({ kind: 'furniture', id: copy })
          }}
        >
          Duplicate
        </Button>
        <Button
          variant="secondary"
          className={cn(actionClass, 'text-destructive hover:text-destructive')}
          onClick={() => layout().removeInstance(instance.id)}
        >
          Remove
        </Button>
      </div>
      {issue?.out && <p className="my-1.5 rounded-[14px] bg-destructive/15 px-3 py-2 text-sm font-extrabold text-destructive">Goes past the walls of the room.</p>}
      {issue?.hit && <p className="my-1.5 rounded-[14px] bg-destructive/15 px-3 py-2 text-sm font-extrabold text-destructive">Overlaps another piece of furniture.</p>}
      {issue?.wall && <p className="my-1.5 rounded-[14px] bg-destructive/15 px-3 py-2 text-sm font-extrabold text-destructive">Overlaps an interior wall.</p>}
      <p className="my-2 rounded-[14px] bg-secondary px-3 py-2 text-sm">
        Distance to the walls (cm):{' '}
        {distances.map(([side, gap], k) => (
          <span key={side}>
            {k > 0 && ' · '}
            {side}{' '}
            <b className={cn('tabular-nums', gap >= 1 && gap < TIGHT_CLEARANCE && 'text-warn')}>{Math.max(0, Math.round(gap))}</b>
          </span>
        ))}
      </p>

      <h3 className="mt-5 mb-2 text-base">Position in the room</h3>
      <div className="grid grid-cols-3 gap-2">
        <Field label="X (cm)" type="number" step={1} value={instance.x} onCommit={(t) => place({ x: parseNumberInput(t) })} />
        <Field label="Y (cm)" type="number" step={1} value={instance.y} onCommit={(t) => place({ y: parseNumberInput(t) })} />
        <Field
          label="Rotation (°)"
          type="number"
          step={ROTATION_STEP}
          value={instance.rotation}
          onCommit={(t) => place({ rotation: parseNumberInput(t) })}
        />
      </div>

      <h3 className="mt-5 mb-2 text-base">Furniture</h3>
      <p className="mt-0 mb-2 text-[13px] text-muted-foreground">
        {copies > 1 ? `These fields change the ${copies} placed copies of this furniture.` : 'These fields change the furniture in the catalog.'}
      </p>
      <div className="grid gap-2.5">
        <Field label="Name" value={model.name} maxLength={60} onCommit={(name) => edit({ name })} />
        <div className="grid grid-cols-3 gap-2">
          {SIZE_LABELS.map((label, n) => (
            <Field
              key={label}
              label={label}
              type="number"
              min={min}
              max={max}
              value={model.size[n]}
              onCommit={(t) => edit({ size: model.size.map((v, k) => (k === n ? parseNumberInput(t) : v)) })}
            />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SelectField label="Category" value={model.category} options={CATEGORY_OPTIONS} onCommit={(category) => edit({ category })} />
          <SelectField label="Shape" value={model.shape} options={SHAPE_OPTIONS} onCommit={(shape) => edit({ shape })} />
        </div>
        {model.shape === 'angle' && (
          <div className="grid grid-cols-2 gap-2">
            <Field
              label="Seat depth"
              type="number"
              min={FURNITURE_LIMITS.seatDepth.min}
              max={max}
              value={model.seatDepth}
              onCommit={(t) => edit({ seatDepth: parseNumberInput(t) })}
            />
            <SelectField label="Corner return" value={model.returnSide} options={RETURN_SIDE_OPTIONS} onCommit={(returnSide) => edit({ returnSide })} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Field label="Color" type="color" className="p-1" value={model.color} onCommit={(color) => edit({ color })} />
          <Field label="Product link" type="url" placeholder="https://" value={model.link} onCommit={(link) => edit({ link })} />
        </div>
      </div>
      <InspectorMessage message={error} />
      {copies > 1 && (
        <Button variant="outline" className="mt-2 rounded-full" onClick={() => layout().detachInstance(instance.id)}>
          Detach this copy
        </Button>
      )}
    </>
  )
}
