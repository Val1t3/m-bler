import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { round1, type Point } from '@/domain/geometry/math'
import { effectiveBulge, wallHeight, wallLength } from '@/domain/geometry/walls'
import { WALL_LIMITS, WALL_TYPES, WALL_TYPE_LABELS, type WallDraft } from '@/domain/wall'
import { parseNumberInput, pluralize } from '@/lib/format'
import { useLayoutStore } from '@/store/layout-store'
import { selectRoom, selectWall, selectWallOverlaps } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { Field } from './Field'
import { ACTION_CLASS, DESTRUCTIVE_ACTION_CLASS, WARNING_CLASS } from './inspector-styles'
import { InspectorMessage } from './InspectorMessage'
import { SelectField } from './SelectField'

const TYPE_OPTIONS = WALL_TYPES.map((value) => ({ value, label: WALL_TYPE_LABELS[value] }))

const NOTES = {
  full: 'A full wall follows the ceiling height of the room.',
  half: 'Usual heights: about 90 cm for a worktop, 105 to 110 cm for a bar counter.',
  curved:
    'Bulge: distance from the straight line between the ends to the top of the arc. A negative one curves to the other side. You can also pull the middle handle on the plan.',
} as const

const noteClass = 'm-0 text-[13px] text-muted-foreground'

/** The inspector of the selected interior wall: quick actions, type, dimensions and ends. */
export function WallInspector({ wallId }: { wallId: string }) {
  const wall = useLayoutStore(selectWall(wallId))
  const roomHeight = useLayoutStore((s) => selectRoom(s).height)
  const overlaps = useLayoutStore(selectWallOverlaps(wallId))
  const [error, setError] = useState<string>()
  if (!wall) return null

  const layout = () => useLayoutStore.getState()
  const edit = (input: WallDraft) => setError(layout().updateWall(wall.id, input))
  const curved = wall.type === 'curved'
  const { length, thickness, height } = WALL_LIMITS
  const endFields = [
    { label: 'Start X', value: wall.a[0], move: (v: number): WallDraft => ({ a: [v, wall.a[1]] satisfies Point }) },
    { label: 'Start Y', value: wall.a[1], move: (v: number): WallDraft => ({ a: [wall.a[0], v] satisfies Point }) },
    { label: 'End X', value: wall.b[0], move: (v: number): WallDraft => ({ b: [v, wall.b[1]] satisfies Point }) },
    { label: 'End Y', value: wall.b[1], move: (v: number): WallDraft => ({ b: [wall.b[0], v] satisfies Point }) },
  ]

  return (
    <>
      <h2 className="mb-0.5 text-[25px] leading-tight">{WALL_TYPE_LABELS[wall.type]}</h2>
      <p className="m-0 text-sm text-muted-foreground">
        {Math.round(wallLength(wall))} cm long · {wallHeight(wall, roomHeight)} cm high
      </p>
      <div role="group" aria-label="Wall actions" className="my-3 flex flex-wrap gap-1.5">
        {curved && (
          <Button variant="secondary" className={ACTION_CLASS} onClick={() => layout().flipWall(wall.id)}>
            Flip curve
          </Button>
        )}
        <Button
          variant="secondary"
          className={ACTION_CLASS}
          onClick={() => {
            const copy = layout().duplicateWall(wall.id)
            if (copy) useUiStore.getState().select({ kind: 'wall', id: copy })
          }}
        >
          Duplicate
        </Button>
        <Button variant="secondary" className={DESTRUCTIVE_ACTION_CLASS} onClick={() => layout().deleteWall(wall.id)}>
          Delete
        </Button>
      </div>
      {overlaps > 0 && (
        <p className={WARNING_CLASS}>
          {pluralize(overlaps, 'piece')} of furniture {overlaps === 1 ? 'overlaps' : 'overlap'} this wall.
        </p>
      )}

      <div className="grid gap-2.5">
        <SelectField label="Wall type" value={wall.type} options={TYPE_OPTIONS} onCommit={(type) => edit({ type })} />
        <div className="grid grid-cols-2 gap-2">
          <Field
            label={curved ? 'Length, end to end (cm)' : 'Length (cm)'}
            type="number"
            min={length.min}
            max={length.max}
            value={round1(wallLength(wall))}
            onCommit={(t) => edit({ length: parseNumberInput(t) })}
          />
          <Field
            label="Thickness (cm)"
            type="number"
            min={thickness.min}
            max={thickness.max}
            value={wall.thickness}
            onCommit={(t) => edit({ thickness: parseNumberInput(t) })}
          />
          {wall.type !== 'full' && (
            <Field
              label="Height (cm)"
              type="number"
              min={height.min}
              max={height.max}
              value={wall.height}
              onCommit={(t) => edit({ height: parseNumberInput(t) })}
            />
          )}
          {curved && (
            <Field label="Bulge (cm)" type="number" step={1} value={round1(effectiveBulge(wall))} onCommit={(t) => edit({ bulge: parseNumberInput(t) })} />
          )}
        </div>
        <p className={noteClass}>{NOTES[wall.type]}</p>
      </div>

      <h3 className="mt-5 mb-2 text-base">Ends (cm)</h3>
      <div className="grid grid-cols-2 gap-2">
        {endFields.map(({ label, value, move }) => (
          <Field key={label} label={label} type="number" step={1} value={value} onCommit={(t) => edit(move(parseNumberInput(t)))} />
        ))}
      </div>
      <InspectorMessage message={error} />
    </>
  )
}
