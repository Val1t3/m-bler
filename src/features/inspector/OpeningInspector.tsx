import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { round1 } from '@/domain/geometry/math'
import type { OpeningProblem } from '@/domain/geometry/openings'
import { OPENING_LIMITS, isRoomSide, type OpeningDraft, type RoomSide } from '@/domain/opening'
import { parseNumberInput } from '@/lib/format'
import { duplicateAndSelectOpening } from '@/store/duplicate-opening'
import { useLayoutStore } from '@/store/layout-store'
import { selectOpening, selectOpeningProblems } from '@/store/selectors'
import { Field } from './Field'
import { ACTION_CLASS, DESTRUCTIVE_ACTION_CLASS, WARNING_CLASS } from './inspector-styles'
import { InspectorMessage } from './InspectorMessage'

/** The sides of the room, as they appear on the plan. */
const SIDE_NAMES: Record<RoomSide, string> = { e0: 'the top wall', e1: 'the right wall', e2: 'the bottom wall', e3: 'the left wall' }

const PROBLEMS: Record<OpeningProblem, string> = {
  'above-ceiling': 'This window goes above the ceiling: lower its sill or its height.',
  overlap: 'This window overlaps another window of the same wall.',
}

const noteClass = 'm-0 text-[13px] text-muted-foreground'

/** The inspector of the selected window: quick actions, dimensions and position along its wall. */
export function OpeningInspector({ openingId }: { openingId: string }) {
  const opening = useLayoutStore(selectOpening(openingId))
  const problem = useLayoutStore((s) => selectOpeningProblems(s).get(openingId))
  const [error, setError] = useState<string>()
  if (!opening) return null

  const edit = (input: OpeningDraft) => setError(useLayoutStore.getState().updateOpening(opening.id, input))
  const { width, height, sill } = OPENING_LIMITS

  return (
    <>
      <h2 className="mb-0.5 text-[25px] leading-tight">Window</h2>
      <p className="m-0 text-sm text-muted-foreground">
        In {isRoomSide(opening.host) ? SIDE_NAMES[opening.host] : 'an interior wall'} · {round1(opening.width)} × {opening.height} cm
      </p>
      <div role="group" aria-label="Window actions" className="my-3 flex flex-wrap gap-1.5">
        <Button variant="secondary" className={ACTION_CLASS} onClick={() => duplicateAndSelectOpening(opening.id)}>
          Duplicate
        </Button>
        <Button variant="secondary" className={DESTRUCTIVE_ACTION_CLASS} onClick={() => useLayoutStore.getState().deleteOpening(opening.id)}>
          Delete
        </Button>
      </div>
      {problem && <p className={WARNING_CLASS}>{PROBLEMS[problem]}</p>}

      <div className="grid gap-2.5">
        <div className="grid grid-cols-3 gap-2">
          <Field
            label="Width"
            type="number"
            min={width.min}
            max={width.max}
            value={round1(opening.width)}
            onCommit={(t) => edit({ width: parseNumberInput(t) })}
          />
          <Field
            label="Height"
            type="number"
            min={height.min}
            max={height.max}
            value={opening.height}
            onCommit={(t) => edit({ height: parseNumberInput(t) })}
          />
          <Field label="Sill" type="number" min={sill.min} max={sill.max} value={opening.sill} onCommit={(t) => edit({ sill: parseNumberInput(t) })} />
        </div>
        <p className={noteClass}>
          Dimensions in cm. The sill is the height from the floor to the bottom of the window: 0 for a French window.
        </p>
        <Field
          label="Center, from the start of the wall (cm)"
          type="number"
          step={1}
          value={round1(opening.position)}
          onCommit={(t) => edit({ position: parseNumberInput(t) })}
        />
        <p className={noteClass}>Drag the window on the plan to slide it along its wall, or pull one of its ends to change its width.</p>
      </div>
      <InspectorMessage message={error} />
    </>
  )
}
