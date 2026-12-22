import { Input } from '@/components/ui/input'
import { LengthInput } from '@/components/LengthInput'
import { ROOM_LIMITS, type RoomDraft } from '@/domain/room'
import { UNIT_LABELS } from '@/lib/units'
import { useUnits } from '@/store/use-units'
import { INPUT_CLASS } from './dialog-styles'
import { FormField } from './FormField'

const { side, height } = ROOM_LIMITS

interface RoomFieldsProps {
  values: RoomDraft
  onChange: (values: RoomDraft) => void
}

/** Name and dimensions of a new room, shared by both ways to create one. */
export function RoomFields({ values, onChange }: RoomFieldsProps) {
  const unit = UNIT_LABELS[useUnits()]
  const setLength = (key: 'length' | 'width' | 'height') => (cm: number) => onChange({ ...values, [key]: cm })
  return (
    <>
      <FormField label="Name">
        <Input
          className={INPUT_CLASS}
          value={values.name}
          maxLength={60}
          onChange={(e) => onChange({ ...values, name: e.target.value })}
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
    </>
  )
}
