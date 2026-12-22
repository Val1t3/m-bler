import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ROOM_LIMITS } from '@/domain/room'
import { parseNumberInput } from '@/lib/format'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { DIALOG_CLASS, INPUT_CLASS, MESSAGE_CLASS } from './dialog-styles'
import { FormField } from './FormField'
import { useReturnFocus } from './useReturnFocus'

const { side, height } = ROOM_LIMITS

/** "New room": replaces the room with an empty rectangle, optionally clearing the furniture. */
export function RoomDialog() {
  const closeDialog = useUiStore((s) => s.closeDialog)
  const returnFocus = useReturnFocus()
  const [values, setValues] = useState({ name: 'My room', length: '420', width: '360', height: '250' })
  const [clearFurniture, setClearFurniture] = useState(true)
  const [error, setError] = useState<string>()
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input = {
      name: values.name,
      length: parseNumberInput(values.length),
      width: parseNumberInput(values.width),
      height: parseNumberInput(values.height),
    }
    const message = useLayoutStore.getState().createRoom(input, { clearFurniture })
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
            <Input className={INPUT_CLASS} value={values.name} maxLength={60} onChange={set('name')} onFocus={(e) => e.currentTarget.select()} />
          </FormField>
          <div className="grid grid-cols-3 gap-2">
            <FormField label="Length (cm)">
              <Input className={INPUT_CLASS} type="number" min={side.min} max={side.max} value={values.length} onChange={set('length')} />
            </FormField>
            <FormField label="Width (cm)">
              <Input className={INPUT_CLASS} type="number" min={side.min} max={side.max} value={values.width} onChange={set('width')} />
            </FormField>
            <FormField label="Height (cm)">
              <Input className={INPUT_CLASS} type="number" min={height.min} max={height.max} value={values.height} onChange={set('height')} />
            </FormField>
          </div>
          <DialogDescription className="text-[13px]">Rectangular room. Measure from wall to wall, along the skirting boards.</DialogDescription>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={clearFurniture} onCheckedChange={(checked) => setClearFurniture(checked === true)} />
            Remove the placed furniture (it stays in the catalog)
          </label>
          <p role="alert" className={`${MESSAGE_CLASS} text-danger`}>
            {error}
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
