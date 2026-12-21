import type { KonvaEventObject, Node } from 'konva/lib/Node'
import { useEffect, useRef, useState } from 'react'
import { round1 } from '@/domain/geometry/math'
import { rotationStep, rotationTowards, snapInstance } from '@/domain/geometry/snapping'
import { roomSize } from '@/domain/room'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstance, selectPlacementPreview } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { FURNITURE_ID_PREFIX, ROTATE_HANDLE } from './FurnitureShape'
import type { Viewport } from './useViewport'
import { panView, type View } from './viewport'

/** Where the gesture started: the pointer that drives it, and its client coordinates. */
interface Origin {
  pointerId: number
  clientX: number
  clientY: number
}

/** A gesture in progress on the plan: view state, local to the plan. */
type Gesture = Origin &
  (
    | { kind: 'pan'; start: View }
    /** `dx, dy`: from the furniture's center to the grab point, in cm, so the piece does not jump. */
    | { kind: 'move'; id: string; dx: number; dy: number; moved: boolean }
    | { kind: 'rotate'; id: string; moved: boolean }
  )

/** A press that moves less than this, in screen pixels, is a click: it selects without moving or snapping. */
const DRAG_THRESHOLD = 3

export type GestureKind = Gesture['kind']

type PointerHandler = (e: KonvaEventObject<PointerEvent>) => void

export interface PlanInteractions {
  handlers: { onPointerDown: PointerHandler; onPointerMove: PointerHandler; onPointerUp: PointerHandler; onPointerCancel: PointerHandler }
  /** For the canvas container: a pointer that lost its capture without a pointerup ends its gesture. */
  onLostPointerCapture: (e: { pointerId: number }) => void
  /** For the canvas container: a piece dragged from the catalog no longer lands on the plan. */
  onPointerLeave: () => void
  /** The gesture in progress, if any. */
  gesture: GestureKind | null
  cursor: string
}

type Hover = 'furniture' | 'handle' | null

/** What the pointer is over: the rotation handle, a piece of furniture (its instance id), or the background. */
function hitOf(target: Node): { handle: boolean; instanceId?: string } {
  if (target.hasName(ROTATE_HANDLE)) return { handle: true }
  const group = target.findAncestor('.furniture', true)
  const id = group?.id()
  return { handle: false, instanceId: id?.startsWith(FURNITURE_ID_PREFIX) ? id.slice(FURNITURE_ID_PREFIX.length) : undefined }
}

function hoverOf(target: Node): Hover {
  const hit = hitOf(target)
  if (hit.handle) return 'handle'
  return hit.instanceId ? 'furniture' : null
}

const CURSORS: Record<GestureKind, string> = { pan: 'grabbing', move: 'grabbing', rotate: 'alias' }
const HOVER_CURSORS: Record<NonNullable<Hover>, string> = { furniture: 'grab', handle: 'alias' }

/** Aims a piece dragged from the catalog at the pointer (snapped unless Alt is held). False when no catalog drag is in progress. */
function aimCatalogDrop(evt: PointerEvent, viewport: Viewport): boolean {
  const ui = useUiStore.getState()
  if (!ui.catalogDrag) return false
  const layout = useLayoutStore.getState()
  const model = selectPlacementPreview(ui.catalogDrag.source)(layout)
  if (!model) return true
  const p = viewport.clientToWorld(evt.clientX, evt.clientY)
  const at = { x: round1(p.x), y: round1(p.y), rotation: 0 }
  ui.setCatalogDropTarget(evt.altKey ? { x: at.x, y: at.y } : snapInstance(at, model, roomSize(layout.scene.room), ui.gridSize))
  return true
}

const clearCatalogDrop = () => useUiStore.getState().setCatalogDropTarget(null)

/**
 * Turns pointer gestures on the plan into store actions: click to select, drag a piece of
 * furniture to move it (snapped to the grid and the walls, Alt to place it freely), drag the
 * rotation handle to turn it (15° steps, 90° with Shift, 1° with Alt), drag the background
 * to pan. A drag is one undo step (beginGesture on the first move, endGesture on release).
 * While a piece is dragged from the catalog, the pointer over the plan sets its drop target.
 */
export function usePlanInteractions(viewport: Viewport): PlanInteractions {
  const gestureRef = useRef<Gesture | null>(null)
  const [gesture, setGesture] = useState<GestureKind | null>(null)
  const [hover, setHover] = useState<Hover>(null)

  const start = (next: Gesture, e: KonvaEventObject<PointerEvent>) => {
    gestureRef.current = next
    setGesture(next.kind)
    // Keeps the pointer events coming to the canvas when the pointer leaves it mid-drag.
    if (e.evt.target instanceof Element) e.evt.target.setPointerCapture(e.evt.pointerId)
  }

  /** Ends the gesture driven by `pointerId`, closing its undo step if it moved something. */
  const finish = (pointerId: number) => {
    const g = gestureRef.current
    if (!g || pointerId !== g.pointerId) return
    gestureRef.current = null
    setGesture(null)
    if (g.kind !== 'pan' && g.moved) useLayoutStore.getState().endGesture()
  }

  // Unmounted mid-drag (e.g. switching to the 3D view with another finger): close the undo step,
  // or the store would ignore undo and stop saving.
  // A catalog drag must not drop onto a plan that is gone.
  useEffect(
    () => () => {
      finish(gestureRef.current?.pointerId ?? -1)
      clearCatalogDrop()
    },
    [],
  )

  const onPointerDown: PointerHandler = (e) => {
    const { evt } = e
    // The same pointer pressing again means its pointerup was lost: end that gesture first.
    finish(evt.pointerId)
    // One gesture at a time: a second finger must not take over a drag that began its undo step.
    if (gestureRef.current) return
    const origin = { pointerId: evt.pointerId, clientX: evt.clientX, clientY: evt.clientY }
    const ui = useUiStore.getState()
    const hit = hitOf(e.target)
    const selected = ui.selection?.kind === 'furniture' ? ui.selection.id : undefined
    if (evt.button === 0 && hit.handle && selected) {
      start({ ...origin, kind: 'rotate', id: selected, moved: false }, e)
    } else if (evt.button === 0 && hit.instanceId) {
      const instance = selectInstance(hit.instanceId)(useLayoutStore.getState())
      if (!instance) return
      ui.select({ kind: 'furniture', id: instance.id })
      const p = viewport.clientToWorld(evt.clientX, evt.clientY)
      start({ ...origin, kind: 'move', id: instance.id, dx: p.x - instance.x, dy: p.y - instance.y, moved: false }, e)
    } else {
      if (evt.button === 0 && ui.selection) ui.select(null)
      start({ ...origin, kind: 'pan', start: viewport.view }, e)
    }
    evt.preventDefault()
  }

  const onPointerMove: PointerHandler = (e) => {
    const { evt } = e
    const g = gestureRef.current
    if (!g) {
      if (!aimCatalogDrop(evt, viewport)) setHover(hoverOf(e.target))
      return
    }
    if (evt.pointerId !== g.pointerId) return
    if (g.kind === 'pan') {
      viewport.setView(panView(g.start, evt.clientX - g.clientX, evt.clientY - g.clientY, viewport.transform.scale))
      return
    }
    const layout = useLayoutStore.getState()
    const instance = selectInstance(g.id)(layout)
    if (!instance) return
    if (!g.moved) {
      if (Math.hypot(evt.clientX - g.clientX, evt.clientY - g.clientY) < DRAG_THRESHOLD) return
      layout.beginGesture()
      g.moved = true
    }
    const p = viewport.clientToWorld(evt.clientX, evt.clientY)
    if (g.kind === 'move') {
      layout.moveInstance(g.id, p.x - g.dx, p.y - g.dy, evt.altKey ? {} : { grid: useUiStore.getState().gridSize })
    } else {
      const target = rotationTowards(instance, [p.x, p.y], rotationStep({ shift: evt.shiftKey, alt: evt.altKey }))
      layout.rotateInstance(g.id, target - instance.rotation)
    }
  }

  const onPointerUp: PointerHandler = (e) => finish(e.evt.pointerId)

  const cursor = gesture ? CURSORS[gesture] : hover ? HOVER_CURSORS[hover] : 'default'
  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
    onLostPointerCapture: (e) => finish(e.pointerId),
    onPointerLeave: clearCatalogDrop,
    gesture,
    cursor,
  }
}
