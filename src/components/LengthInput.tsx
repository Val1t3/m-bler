import { useState, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { lengthInputProps, lengthInputText, parseLengthInput } from '@/lib/units'
import { useUnits } from '@/store/use-units'

interface LengthInputProps extends Omit<ComponentProps<'input'>, 'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step'> {
  /** The length in cm; NaN when the field holds no valid length. */
  value: number
  /** Called on every keystroke with the length in cm, NaN if the text is not one. */
  onChange: (cm: number) => void
  /** Limits in cm. */
  min?: number
  max?: number
}

/**
 * A form field for a length, typed in the user's units and handed over in centimeters. A length
 * the user leaves as it was shown keeps its exact value, whatever the rounding on screen.
 */
export function LengthInput({ value, onChange, min, max, ...props }: LengthInputProps) {
  const units = useUnits()
  const [initial] = useState(value)
  // What was typed and the length it gave: once the form sets another length, that one is shown instead.
  const [typed, setTyped] = useState<{ text: string; cm: number } | null>(null)
  const text = typed && Object.is(typed.cm, value) ? typed.text : lengthInputText(value, units)
  return (
    <Input
      {...props}
      {...lengthInputProps(units, { min, max })}
      value={text}
      onChange={(e) => {
        const next = e.target.value
        const cm = next === lengthInputText(initial, units) ? initial : parseLengthInput(next, units)
        setTyped({ text: next, cm })
        onChange(cm)
      }}
    />
  )
}
