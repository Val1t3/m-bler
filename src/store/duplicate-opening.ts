import { useLayoutStore } from './layout-store'
import { useUiStore } from './ui-store'

/** Copies a window beside the original and selects the copy, or says in the status bar that its wall is full. */
export function duplicateAndSelectOpening(id: string): void {
  const copy = useLayoutStore.getState().duplicateOpening(id)
  const ui = useUiStore.getState()
  if (copy) ui.select({ kind: 'opening', id: copy })
  else ui.showFlash('There is no free space on this wall for a copy of the window.')
}
