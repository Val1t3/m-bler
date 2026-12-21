import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import type { CatalogEntry } from './catalog-entries'

/** A press that moves less than this, in screen pixels, stays a click on the thumbnail. */
export const CATALOG_DRAG_THRESHOLD = 5

/** The label that follows the pointer while it is off the plan. */
export interface DragChip {
  label: string
  x: number
  y: number
}

export interface CatalogDragHandlers {
  onPointerDown: (entry: CatalogEntry, e: ReactPointerEvent<HTMLElement>) => void
  /** True once for the click that ends a drag, so that click does not also place the piece. */
  consumeDragClick: () => boolean
  /** Key of the entry being dragged, if any. */
  draggingKey: string | null
  chip: DragChip | null
}

/**
 * Drag from the catalog tray onto the plan. The tray follows the pointer and owns the drag
 * (`startCatalogDrag` past the threshold, `endCatalogDrag` on release); the plan, while the
 * pointer is over it, sets the snapped drop target and draws the ghost. Releasing over the
 * plan places the piece there and selects it. Escape (through the keymap) cancels.
 */
export function useCatalogDrag(): CatalogDragHandlers {
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const [pointer, setPointer] = useState<{ label: string; x: number; y: number } | null>(null)
  const overPlan = useUiStore((s) => s.catalogDrag?.target != null)
  const active = useUiStore((s) => s.catalogDrag !== null)
  const stopRef = useRef<(() => void) | null>(null)
  const draggedRef = useRef(false)

  // Unmounted mid-drag: drop the listeners and the drag.
  useEffect(
    () => () => {
      if (stopRef.current) {
        stopRef.current()
        useUiStore.getState().endCatalogDrag()
      }
    },
    [],
  )

  // The grabbing cursor and no text selection on the whole page while dragging.
  useEffect(() => {
    if (!active) return
    document.body.dataset.catalogDrag = ''
    return () => {
      delete document.body.dataset.catalogDrag
    }
  }, [active])

  const onPointerDown = (entry: CatalogEntry, e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    stopRef.current?.()
    draggedRef.current = false
    const { pointerId, clientX: startX, clientY: startY } = e
    // A touch press captures the pointer to the thumbnail: release it so the plan gets the moves.
    if (e.currentTarget.hasPointerCapture(pointerId)) e.currentTarget.releasePointerCapture(pointerId)
    let started = false

    const stop = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      stopRef.current = null
      setDraggingKey(null)
      setPointer(null)
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const ui = useUiStore.getState()
      if (!started) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < CATALOG_DRAG_THRESHOLD) return
        started = true
        draggedRef.current = true
        // A focused search field would keep Escape for itself.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        ui.startCatalogDrag(entry.source)
        setDraggingKey(entry.key)
      } else if (!ui.catalogDrag) {
        // Cancelled with Escape.
        stop()
        return
      }
      // Over the plan the chip is hidden (the ghost shows instead): no re-render of the tray.
      if (!useUiStore.getState().catalogDrag?.target) setPointer({ label: entry.model.name, x: ev.clientX, y: ev.clientY })
    }

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      stop()
      if (!started) return
      // The click that may follow this release (same task) is swallowed, later ones are not.
      setTimeout(() => {
        draggedRef.current = false
      })
      const ui = useUiStore.getState()
      const target = ui.catalogDrag?.target
      ui.endCatalogDrag()
      if (!target) return
      const id = useLayoutStore.getState().placeFurniture(entry.source, target)
      if (id) ui.select({ kind: 'furniture', id })
    }

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      stop()
      if (started) useUiStore.getState().endCatalogDrag()
    }

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onCancel)
    stopRef.current = stop
    // No native drag of the thumbnail, no text selection, no focus change.
    e.preventDefault()
  }

  const consumeDragClick = () => {
    const dragged = draggedRef.current
    draggedRef.current = false
    return dragged
  }

  return {
    onPointerDown,
    consumeDragClick,
    draggingKey: active ? draggingKey : null,
    chip: pointer && active && !overPlan ? pointer : null,
  }
}
