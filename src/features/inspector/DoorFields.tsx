import { planSide } from '@/domain/geometry/openings'
import { isRoomSide, type Door, type OpeningDraft } from '@/domain/opening'
import { pluralize } from '@/lib/format'
import { useLayoutStore } from '@/store/layout-store'
import { selectDoorBlockers, selectHostSegments } from '@/store/selectors'
import { WARNING_CLASS } from './inspector-styles'
import { SelectField } from './SelectField'

/** How a door opens: the end of its hinges and the side of its wall, named as they appear on the plan. */
export function DoorFields({ door, onEdit }: { door: Door; onEdit: (input: OpeningDraft) => void }) {
  const segment = useLayoutStore((s) => selectHostSegments(s).get(door.host))
  const blockers = useLayoutStore(selectDoorBlockers(door.id))
  if (!segment) return null

  const [ux, uy] = segment.direction
  const hinges = [
    { value: 'start', label: `At the ${planSide([-ux, -uy])} end` },
    { value: 'end', label: `At the ${planSide([ux, uy])} end` },
  ] as const
  // The right of the wall, going from its start to its end, is the inside of the room for its sides.
  const swings = isRoomSide(door.host)
    ? ([
        { value: 'right', label: 'Into the room' },
        { value: 'left', label: 'Out of the room' },
      ] as const)
    : ([
        { value: 'right', label: `To the ${planSide([-uy, ux])}` },
        { value: 'left', label: `To the ${planSide([uy, -ux])}` },
      ] as const)

  return (
    <>
      {blockers > 0 && <p className={WARNING_CLASS}>{pluralize(blockers, 'piece')} of furniture in the way: this door cannot open fully.</p>}
      <div className="grid grid-cols-2 gap-2">
        <SelectField label="Hinges" value={door.hinge} options={hinges} onCommit={(hinge) => onEdit({ hinge })} />
        <SelectField label="Opens" value={door.swing} options={swings} onCommit={(swing) => onEdit({ swing })} />
      </div>
    </>
  )
}
