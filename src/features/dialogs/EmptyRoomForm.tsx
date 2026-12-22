import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter } from '@/components/ui/dialog'
import type { RoomDraft } from '@/domain/room'
import { LENGTH_NOTES } from '@/lib/units'
import { useLayoutStore } from '@/store/layout-store'
import { useUnits } from '@/store/use-units'
import { FormError } from './FormError'
import { RoomFields } from './RoomFields'

interface EmptyRoomFormProps {
  values: RoomDraft
  onChange: (values: RoomDraft) => void
  onBack: () => void
  /** Called once the room is created. */
  onDone: () => void
}

/** "Start from scratch": an empty rectangle with the dimensions of the user. */
export function EmptyRoomForm({ values, onChange, onBack, onDone }: EmptyRoomFormProps) {
  const units = useUnits()
  const [error, setError] = useState<string>()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const message = useLayoutStore.getState().createRoom(values)
    if (message) return setError(message)
    onDone()
  }

  return (
    <form className="grid gap-2.5" onSubmit={submit} noValidate>
      <RoomFields values={values} onChange={onChange} />
      <DialogDescription className="text-[13px]">
        Rectangular room. Measure from wall to wall, along the skirting boards.
        {units === 'imperial' && ` ${LENGTH_NOTES.imperial}`}
      </DialogDescription>
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" className="rounded-full" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" className="rounded-full">
          Create the room
        </Button>
      </DialogFooter>
    </form>
  )
}
