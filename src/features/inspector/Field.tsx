import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface FieldProps extends Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange' | 'ref'> {
  label: string
  /** The value in the store, shown whenever the user is not typing in the field. */
  value: string | number
  /**
   * Called once the user is done with the value: Enter, leaving the field, or closing the
   * color picker (the native `change` event), so that one edit is one undo step.
   */
  onCommit: (text: string) => void
}

/**
 * A labeled input of the inspector. What the user types stays a draft until it is committed;
 * the field then shows the store value again, which is the previous one if the store refused
 * the input. Escape drops the draft.
 */
export function Field({ label, value, onCommit, onKeyDown, className, ...props }: FieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  // The draft and where to commit it, for the unmount below (refs are only written in handlers).
  const pending = useRef<{ text: string; commit: (text: string) => void } | null>(null)
  // A click on the plan can select another item and unmount the field before it loses focus,
  // so the native change event never fires: commit what was typed then, to the item it was typed for.
  // If the store refuses it, the stored value simply stays: the inspector that would show the message is gone.
  useEffect(
    () => () => {
      const typed = pending.current
      if (typed) typed.commit(typed.text)
    },
    [],
  )
  return (
    <label className="grid min-w-0 gap-[3px] text-[13px] font-bold text-muted-foreground">
      <span>{label}</span>
      <Input
        {...props}
        className={cn('bg-card text-foreground', className)}
        value={draft ?? String(value)}
        onChange={(e) => {
          setDraft(e.target.value)
          pending.current = { text: e.target.value, commit: onCommit }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setDraft(null)
            pending.current = null
          }
          onKeyDown?.(e)
        }}
        // React's onChange fires on every keystroke; the native change event fires once the value is settled.
        ref={(el) => {
          if (!el) return
          const commit = () => {
            pending.current = null
            onCommit(el.value)
            setDraft(null)
          }
          el.addEventListener('change', commit)
          return () => el.removeEventListener('change', commit)
        }}
      />
    </label>
  )
}
