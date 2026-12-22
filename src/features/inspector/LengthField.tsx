import { lengthInputProps, lengthInputText, parseLengthInput, type LengthLimits } from '@/lib/units'
import { useUnits } from '@/store/use-units'
import { Field } from './Field'

interface LengthFieldProps extends LengthLimits {
  label: string
  /** The length in the store, in cm. */
  value: number
  /** Called with the length typed, in cm, NaN if the text is not one. */
  onCommit: (cm: number) => void
}

/** A length of the inspector, shown and typed in the user's units. Text left as it was shown is not saved again: it is rounded. */
export function LengthField({ label, value, onCommit, ...limits }: LengthFieldProps) {
  const units = useUnits()
  const shown = lengthInputText(value, units)
  return (
    <Field
      // A draft typed in the previous units would be read in the new ones: start the field over.
      key={units}
      label={label}
      {...lengthInputProps(units, limits)}
      value={shown}
      onCommit={(text) => {
        if (text.trim() !== shown) onCommit(parseLengthInput(text, units))
      }}
    />
  )
}
