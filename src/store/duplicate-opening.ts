import { useLayoutStore } from './layout-store'
import { selectOpening } from './selectors'
import { useUiStore } from './ui-store'

/** Copies a window or a door beside the original and selects the copy, or says in the status bar that its wall is full. */
export function duplicateAndSelectOpening(id: string): void {
  const layout = useLayoutStore.getState()
  const original = selectOpening(id)(layout)
  if (!original) return
  const copy = layout.duplicateOpening(id)
  const ui = useUiStore.getState()
  if (copy) ui.select({ kind: 'opening', id: copy })
  else ui.showFlash(`There is no free space on this wall for a copy of the ${original.type}.`)
}
