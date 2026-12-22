import { useState } from 'react'
import { floorArea, roomVolume } from '@/domain/geometry/stats'
import { ROOM_LIMITS, roomSize } from '@/domain/room'
import { LENGTH_NOTES, formatArea, formatMessage, formatVolume } from '@/lib/units'
import { useLayoutStore } from '@/store/layout-store'
import { selectRoom } from '@/store/selectors'
import { useUnits } from '@/store/use-units'
import { Field } from './Field'
import { LengthField } from './LengthField'
import { InspectorMessage } from './InspectorMessage'
import { ShortcutList } from './ShortcutList'

const { side, height } = ROOM_LIMITS

/** The inspector when nothing is selected: the room's name and dimensions, its stats and the shortcuts. */
export function RoomInspector() {
  const room = useLayoutStore(selectRoom)
  const units = useUnits()
  const [error, setError] = useState<string>()
  const size = roomSize(room)
  const update = (input: Record<string, unknown>) => setError(useLayoutStore.getState().updateRoom(input))

  return (
    <>
      <h2 className="mb-0.5 text-[25px] leading-tight">Room</h2>
      <p className="m-0 text-sm text-muted-foreground">Nothing selected. Click a piece of furniture, an interior wall, a window or a door on the plan to edit it.</p>
      <div className="mt-2.5 grid gap-2.5">
        <Field label="Name" value={room.name} maxLength={60} onCommit={(name) => update({ name })} />
        <div className="grid grid-cols-3 gap-2">
          <LengthField
            label="Length"
            min={side.min}
            max={side.max}
            value={size.length}
            onCommit={(cm) => update({ length: cm })}
          />
          <LengthField
            label="Width"
            min={side.min}
            max={side.max}
            value={size.width}
            onCommit={(cm) => update({ width: cm })}
          />
          <LengthField
            label="Height"
            min={height.min}
            max={height.max}
            value={room.height}
            onCommit={(cm) => update({ height: cm })}
          />
        </div>
      </div>
      <p className="mt-1.5 mb-0 text-[13px] text-muted-foreground">
        {LENGTH_NOTES[units]} Rectangular room. Furniture that ends up past the walls after a change stays where it is, flagged in red.
      </p>
      <InspectorMessage message={formatMessage(error, units)} />
      <p className="my-2 rounded-[14px] bg-secondary px-3 py-2 text-sm">
        Area: <b className="tabular-nums">{formatArea(floorArea(size), units)}</b> · volume:{' '}
        <b className="tabular-nums">{formatVolume(roomVolume(size, room.height), units)}</b>
      </p>
      <h3 className="mt-5 mb-2 text-base">Interior walls, windows and doors</h3>
      <p className="m-0 text-[13px] text-muted-foreground">
        Pick Wall, Half wall or Curved above the plan, then drag on the plan to draw one. With Window or Door, click a wall to place one in it.
      </p>
      <h3 className="mt-5 mb-2 text-base">Shortcuts</h3>
      <ShortcutList />
    </>
  )
}
