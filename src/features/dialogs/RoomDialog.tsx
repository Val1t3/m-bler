import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { LengthInput } from '@/components/LengthInput'
import { ROOM_LIMITS } from '@/domain/room'
import { LENGTH_NOTES, UNIT_LABELS, formatMessage } from '@/lib/units'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { useUnits } from '@/store/use-units'
import { DIALOG_CLASS, INPUT_CLASS, MESSAGE_CLASS } from './dialog-styles'
import { FormField } from './FormField'
import { useReturnFocus } from './useReturnFocus'

const { side, height } = ROOM_LIMITS

/** "New room": replaces the room with an empty rectangle, optionally clearing the furniture. */
export function RoomDialog() {
  const closeDialog = useUiStore((s) => s.closeDialog)
  const returnFocus = useReturnFocus()
  const units = useUnits()
  const unit = UNIT_LABELS[units]
  const [values, setValues] = useState({ name: 'My room', length: 420, width: 360, height: 250 })
  const [clearFurniture, setClearFurniture] = useState(true)
  const [error, setError] = useState<string>()
  const setLength = (key: 'length' | 'width' | 'height') => (cm: number) => setValues((v) => ({ ...v, [key]: cm }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const message = useLayoutStore.getState().createRoom(values, { clearFurniture })
    if (message) return setError(message)
    const ui = useUiStore.getState()
    ui.select(null)
    ui.requestFit()
    ui.closeDialog()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className={DIALOG_CLASS} showCloseButton={false} {...returnFocus}>
        <DialogTitle className="text-2xl">New room</DialogTitle>
        <form className="grid gap-2.5" onSubmit={submit} noValidate>
          <FormField label="Name">
            <Input
              className={INPUT_CLASS}
              value={values.name}
              maxLength={60}
              onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
              onFocus={(e) => e.currentTarget.select()}
            />
          </FormField>
          <div className="grid grid-cols-3 gap-2">
            <FormField label={`Length (${unit})`}>
              <LengthInput className={INPUT_CLASS} min={side.min} max={side.max} value={values.length} onChange={setLength('length')} />
            </FormField>
            <FormField label={`Width (${unit})`}>
              <LengthInput className={INPUT_CLASS} min={side.min} max={side.max} value={values.width} onChange={setLength('width')} />
            </FormField>
            <FormField label={`Height (${unit})`}>
              <LengthInput className={INPUT_CLASS} min={height.min} max={height.max} value={values.height} onChange={setLength('height')} />
            </FormField>
          </div>
          <DialogDescription className="text-[13px]">
            Rectangular room. Measure from wall to wall, along the skirting boards.
            {units === 'imperial' && ` ${LENGTH_NOTES.imperial}`}
          </DialogDescription>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={clearFurniture} onCheckedChange={(checked) => setClearFurniture(checked === true)} />
            Remove the placed furniture (it stays in the catalog)
          </label>
          <p role="alert" className={`${MESSAGE_CLASS} text-danger`}>
            {formatMessage(error, units)}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={closeDialog}>
              Cancel
            </Button>
            <Button type="submit" className="rounded-full">
              Create the room
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
