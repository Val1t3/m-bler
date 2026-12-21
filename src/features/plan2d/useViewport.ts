import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import { fitView, screenToWorld, viewTransform, worldToScreen, zoomView, type Size, type Transform, type View } from './viewport'

export interface Viewport {
  /** The element the canvas fills: its size is the canvas size, and it receives the wheel. */
  containerRef: RefObject<HTMLDivElement | null>
  size: Size
  view: View
  transform: Transform
  setView: (view: View) => void
  /** World point (cm) under a pointer event's client coordinates. */
  clientToWorld: (clientX: number, clientY: number) => { x: number; y: number }
  /** Screen point (pixels from the container's top-left corner) of a world point. */
  toScreen: (world: { x: number; y: number }) => { x: number; y: number }
}

/** Normalizes a wheel delta to pixels: some browsers report lines or pages. */
function wheelPixels(e: WheelEvent): number {
  if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) return e.deltaY * 16
  if (e.deltaMode === WheelEvent.DOM_DELTA_PAGE) return e.deltaY * 400
  return e.deltaY
}

/**
 * Pan and zoom of the plan: view state local to the plan, not part of the scene. The room
 * is fitted again when its size changes or when `fitRequest` changes (the Recenter button).
 */
export function useViewport(room: { length: number; width: number }, fitRequest: number): Viewport {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  // The view the user panned or zoomed to, tagged with the fit it started from: once the
  // room or the fit request changes, the tag no longer matches and the fitted view shows.
  const fitKey = `${room.length}x${room.width}#${fitRequest}`
  const [moved, setMoved] = useState<{ key: string; view: View } | null>(null)
  const view = moved?.key === fitKey ? moved.view : fitView(room)
  const transform = viewTransform(view, size)

  const setView = (next: View) => setMoved({ key: fitKey, view: next })

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    return screenToWorld(transform, { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) })
  }

  const onWheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault()
    setView(zoomView(view, clientToWorld(e.clientX, e.clientY), wheelPixels(e)))
  })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(el)
    // React registers wheel listeners as passive, which forbids preventDefault: the page would scroll.
    const listener = (e: WheelEvent) => onWheel(e)
    el.addEventListener('wheel', listener, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('wheel', listener)
    }
  }, [])

  return { containerRef, size, view, transform, setView, clientToWorld, toScreen: (world) => worldToScreen(transform, world) }
}
