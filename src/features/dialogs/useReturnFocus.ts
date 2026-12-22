import { useRef } from 'react'

interface ReturnFocusHandlers {
  onOpenAutoFocus: () => void
  onCloseAutoFocus: (e: Event) => void
}

/**
 * Gives the focus back to the control that opened a dialog. Radix does it for a dialog with its
 * own trigger; ours are opened through ui-store, from several features. Spread on the content.
 */
export function useReturnFocus(): ReturnFocusHandlers {
  const openerRef = useRef<Element | null>(null)
  return {
    onOpenAutoFocus: () => {
      // Kept when the dialog shows again after a confirmation: the focus was in that one then.
      if (!openerRef.current?.isConnected) openerRef.current = document.activeElement
    },
    onCloseAutoFocus: (e) => {
      e.preventDefault()
      // An opener that is gone (its item was deleted) cannot take the focus: this does nothing then.
      if (openerRef.current instanceof HTMLElement) openerRef.current.focus()
    },
  }
}
