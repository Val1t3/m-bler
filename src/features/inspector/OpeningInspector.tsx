import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { round1 } from '@/domain/geometry/math'
import type { OpeningProblem } from '@/domain/geometry/openings'
import { OPENING_LIMITS, isRoomSide, type OpeningDraft, type OpeningType, type RoomSide } from '@/domain/opening'
import { LENGTH_NOTES, UNIT_LABELS, formatMessage, formatSize } from '@/lib/units'
import { duplicateAndSelectOpening } from '@/store/duplicate-opening'
import { useLayoutStore } from '@/store/layout-store'
import { selectOpening, selectOpeningProblems } from '@/store/selectors'
import { useUnits } from '@/store/use-units'
import { DoorFields } from './DoorFields'
import { LengthField } from './LengthField'
import { ACTION_CLASS, DESTRUCTIVE_ACTION_CLASS, NOTE_CLASS, WARNING_CLASS } from './inspector-styles'
import { InspectorMessage } from './InspectorMessage'

/** The sides of the room, as they appear on the plan. */
const SIDE_NAMES: Record<RoomSide, string> = { e0: 'the top wall', e1: 'the right wall', e2: 'the bottom wall', e3: 'the left wall' }

const TITLES: Record<OpeningType, string> = { window: 'Window', door: 'Door' }

const PROBLEMS: Record<OpeningType, Record<OpeningProblem, string>> = {
  window: {
    'above-ceiling': 'This window goes above the ceiling: lower its sill or its height.',
    overlap: 'This window overlaps another window or door of the same wall.',
  },
  door: {
    'above-ceiling': 'This door goes above the ceiling: lower its height.',
    overlap: 'This door overlaps another window or door of the same wall.',
  },
}

/** The inspector of the selected window or door: quick actions, dimensions, position along its wall and, for a door, how it opens. */
export function OpeningInspector({ openingId }: { openingId: string }) {
  const opening = useLayoutStore(selectOpening(openingId))
  const problem = useLayoutStore((s) => selectOpeningProblems(s).get(openingId))
  const units = useUnits()
  const unit = UNIT_LABELS[units]
  const [error, setError] = useState<string>()
  if (!opening) return null

  const edit = (input: OpeningDraft) => setError(useLayoutStore.getState().updateOpening(opening.id, input))
  const { width, height, sill } = OPENING_LIMITS
  const { type } = opening

  return (
    <>
      <h2 className="mb-0.5 text-[25px] leading-tight">{TITLES[type]}</h2>
      <p className="m-0 text-sm text-muted-foreground">
        In {isRoomSide(opening.host) ? SIDE_NAMES[opening.host] : 'an interior wall'} · {formatSize([opening.width, opening.height], units)}
      </p>
      <div role="group" aria-label={`${TITLES[type]} actions`} className="my-3 flex flex-wrap gap-1.5">
        <Button variant="secondary" className={ACTION_CLASS} onClick={() => duplicateAndSelectOpening(opening.id)}>
          Duplicate
        </Button>
        <Button variant="secondary" className={DESTRUCTIVE_ACTION_CLASS} onClick={() => useLayoutStore.getState().deleteOpening(opening.id)}>
          Delete
        </Button>
      </div>
      {problem && <p className={WARNING_CLASS}>{PROBLEMS[type][problem]}</p>}

      <div className="grid gap-2.5">
        <div className="grid grid-cols-3 gap-2">
          <LengthField
            label="Width"
            min={width.min}
            max={width.max}
            value={round1(opening.width)}
            onCommit={(cm) => edit({ width: cm })}
          />
          <LengthField
            label="Height"
            min={height.min}
            max={height.max}
            value={opening.height}
            onCommit={(cm) => edit({ height: cm })}
          />
          {type === 'window' && (
            <LengthField label="Sill" min={sill.min} max={sill.max} value={opening.sill} onCommit={(cm) => edit({ sill: cm })} />
          )}
        </div>
        <p className={NOTE_CLASS}>
          {LENGTH_NOTES[units]}
          {type === 'window' && ' The sill is the height from the floor to the bottom of the window: 0 for a French window.'}
        </p>
        {type === 'door' && <DoorFields door={opening} onEdit={edit} />}
        <LengthField
          label={`Center, from the start of the wall (${unit})`}
          step={1}
          value={round1(opening.position)}
          onCommit={(cm) => edit({ position: cm })}
        />
        <p className={NOTE_CLASS}>Drag the {type} on the plan to slide it along its wall, or pull one of its ends to change its width.</p>
      </div>
      <InspectorMessage message={formatMessage(error, units)} />
    </>
  )
}
