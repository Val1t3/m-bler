import { useEffect } from 'react'
import { hostSegment, slideDirection } from '@/domain/geometry/openings'
import { NUDGE_STEPS, nudgeLength } from '@/lib/units'
import { duplicateAndSelectOpening } from '@/store/duplicate-opening'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstance, selectOpening, selectWall } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { resolveShortcut, type Command } from './keymap'

/** Keys typed in a form field or a dialog belong to it, not to the plan. */
function isTypingOrInDialog(target: EventTarget | null): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]')) return true
  return target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select') !== null)
}

/** Runs a command against the stores. */
function run(command: Command): void {
  const layout = useLayoutStore.getState()
  const ui = useUiStore.getState()
  const id = ui.selection?.kind === 'furniture' ? ui.selection.id : undefined
  const wallId = ui.selection?.kind === 'wall' ? ui.selection.id : undefined
  const openingId = ui.selection?.kind === 'opening' ? ui.selection.id : undefined
  switch (command.type) {
    case 'undo':
      return layout.undo()
    case 'redo':
      return layout.redo()
    case 'escape':
      // First cancels a drag from the catalog, then goes back to the select tool, then clears the selection.
      if (ui.catalogDrag) return ui.endCatalogDrag()
      return ui.tool === 'select' ? ui.select(null) : ui.setTool('select')
    case 'duplicate': {
      const copy = id && layout.duplicateInstance(id)
      if (copy) ui.select({ kind: 'furniture', id: copy })
      const wallCopy = wallId && layout.duplicateWall(wallId)
      if (wallCopy) ui.select({ kind: 'wall', id: wallCopy })
      if (openingId) duplicateAndSelectOpening(openingId)
      return
    }
    case 'remove':
      if (id) layout.removeInstance(id)
      if (wallId) layout.deleteWall(wallId)
      if (openingId) layout.deleteOpening(openingId)
      return
    case 'rotate':
      return id ? layout.rotateInstance(id, command.degrees) : undefined
    case 'nudge': {
      const instance = selectInstance(id)(layout)
      const step = command.large ? ui.gridSize : NUDGE_STEPS[ui.units]
      const nudge = (cm: number, direction: number) => nudgeLength(cm, direction * step, ui.units)
      if (instance) layout.moveInstance(instance.id, nudge(instance.x, command.dx), nudge(instance.y, command.dy))
      const wall = selectWall(wallId)(layout)
      if (wall) layout.moveWall(wall.id, nudge(wall.a[0], command.dx), nudge(wall.a[1], command.dy))
      const opening = selectOpening(openingId)(layout)
      const segment = opening && hostSegment(layout.scene.room, opening.host)
      // A window or a door slides the way the arrow points on the plan, whichever way its wall runs.
      const direction = segment && slideDirection(segment, command.dx, command.dy)
      if (direction) layout.moveOpening(opening.id, nudge(opening.position, direction))
      return
    }
    default: {
      const unknown: never = command
      return unknown
    }
  }
}

/** Listens to the keyboard shortcuts of the plan (see resolveShortcut) on the whole page. */
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTypingOrInDialog(e.target)) return
      const selection = useUiStore.getState().selection
      const command = resolveShortcut(e, { selected: selection?.kind })
      if (!command) return
      e.preventDefault()
      run(command)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
}
