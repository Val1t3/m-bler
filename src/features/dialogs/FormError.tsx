import { formatMessage } from '@/lib/units'
import { useUnits } from '@/store/use-units'
import { MESSAGE_CLASS } from './dialog-styles'

/** The error under a form, with its lengths in the user's units; an empty line when there is none. */
export function FormError({ message }: { message: string | undefined }) {
  const units = useUnits()
  return (
    <p role="alert" className={`${MESSAGE_CLASS} text-danger`}>
      {formatMessage(message, units)}
    </p>
  )
}
