import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { LengthInput } from '@/components/LengthInput'
import { measurementError, type Dimension, type Measurement, type MeasurementField } from '@/domain/photo-room'
import { LENGTH_NOTES, UNIT_LABELS } from '@/lib/units'
import { useUnits } from '@/store/use-units'
import { INPUT_CLASS } from './dialog-styles'
import { FormError } from './FormError'
import { FormField } from './FormField'

const DIMENSION_LABELS: Readonly<Record<Dimension, string>> = { width: 'width', depth: 'depth', height: 'height', sill: 'sill height' }

interface MeasurementsFormProps {
  fields: readonly MeasurementField[]
  /** Lengths typed so far, in cm, by field id. */
  values: Readonly<Record<string, number>>
  onChange: (id: string, cm: number) => void
  /** Why the last generation failed, if it did. */
  error: string | undefined
  onBack: () => void
  onSubmit: (measurements: Measurement[]) => void
}

/** True if a field holds a text, even one that is not a length: a browser hides from `value` what is not a number. */
const isFilled = (input: unknown): boolean => input instanceof HTMLInputElement && (input.value.trim() !== '' || input.validity.badInput)

/** "From photos", second form: what Claude asks to measure. An empty field is left to its estimate. */
export function MeasurementsForm({ fields, values, onChange, error, onBack, onSubmit }: MeasurementsFormProps) {
  const units = useUnits()
  // Not from the field ids: Claude picks the keys, and a space would split aria-describedby.
  const hintId = useId()
  const [refused, setRefused] = useState<string>()

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { elements } = e.currentTarget
    const filled = fields.filter((f) => isFilled(elements.namedItem(f.id)))
    const valueOf = (field: MeasurementField) => values[field.id] ?? Number.NaN
    const message = filled.map((f) => measurementError(f, valueOf(f))).find((m) => m !== undefined)
    setRefused(message)
    if (message) return
    onSubmit(filled.map((f) => ({ itemKey: f.itemKey, dimension: f.dimension, value: valueOf(f) })))
  }

  return (
    <form className="grid gap-3" onSubmit={submit} noValidate>
      <DialogDescription className="text-[13px]">
        {fields.length > 0
          ? 'Claude needs a few measurements to place everything. Leave a field empty to let it estimate.'
          : 'Claude has everything it needs: there is nothing to measure.'}
        {fields.length > 0 && units === 'imperial' && ` ${LENGTH_NOTES.imperial}`}
      </DialogDescription>
      {fields.map(({ id, item, dimension, hint, limits }, k) => (
        <div key={id} className="grid gap-1">
          <FormField label={`${item.name} — ${DIMENSION_LABELS[dimension]} (${UNIT_LABELS[units]})`}>
            <LengthInput
              name={id}
              aria-describedby={`${hintId}-${k}`}
              className={INPUT_CLASS}
              min={limits.min}
              max={limits.max}
              value={values[id] ?? Number.NaN}
              onChange={(cm) => onChange(id, cm)}
            />
          </FormField>
          <span id={`${hintId}-${k}`} className="text-[13px] text-muted-foreground">
            {hint}
          </span>
        </div>
      ))}
      <FormError message={refused ?? error} />
      <DialogFooter>
        <Button type="button" variant="outline" className="rounded-full" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" className="rounded-full">
          Generate the room
        </Button>
      </DialogFooter>
    </form>
  )
}
