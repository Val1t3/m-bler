import { clamp } from '@/domain/geometry/math'

/*
 * The 2D viewport, as pure functions: the only place where the plan converts between
 * world centimeters and screen pixels. The view is the world rectangle to show; it is
 * drawn as large as fits in the canvas and centered (like an SVG viewBox with "meet").
 */

/** World rectangle shown on the plan, in cm. */
export interface View {
  x: number
  y: number
  width: number
  height: number
}

/** Canvas size, in screen pixels. */
export interface Size {
  width: number
  height: number
}

/** World → screen mapping: `screen = world * scale + offset`. */
export interface Transform {
  /** Screen pixels per centimeter. */
  scale: number
  x: number
  y: number
}

/** Zoom limits, as the width of the view in cm. */
export const MIN_VIEW_WIDTH = 60
export const MAX_VIEW_WIDTH = 8000

/** The whole room with a margin around it, for the dimensions and some air. */
export function fitView(room: { length: number; width: number }): View {
  const pad = Math.max(room.length, room.width) * 0.12 + 40
  return { x: -pad, y: -pad, width: room.length + 2 * pad, height: room.width + 2 * pad }
}

export function viewTransform(view: View, size: Size): Transform {
  const scale = Math.min(size.width / view.width, size.height / view.height) || 1
  return {
    scale,
    x: (size.width - view.width * scale) / 2 - view.x * scale,
    y: (size.height - view.height * scale) / 2 - view.y * scale,
  }
}

export function screenToWorld(t: Transform, screen: { x: number; y: number }): { x: number; y: number } {
  return { x: (screen.x - t.x) / t.scale, y: (screen.y - t.y) / t.scale }
}

export function worldToScreen(t: Transform, world: { x: number; y: number }): { x: number; y: number } {
  return { x: world.x * t.scale + t.x, y: world.y * t.scale + t.y }
}

/**
 * Zooms the view around a world point, which stays under the cursor. `deltaY` comes from
 * a wheel event in pixels: positive zooms out. The zoom stops at MIN/MAX_VIEW_WIDTH.
 */
export function zoomView(view: View, at: { x: number; y: number }, deltaY: number): View {
  const width = clamp(view.width * Math.exp(deltaY * 0.0015), MIN_VIEW_WIDTH, MAX_VIEW_WIDTH)
  const factor = width / view.width
  return {
    x: at.x - (at.x - view.x) * factor,
    y: at.y - (at.y - view.y) * factor,
    width,
    height: view.height * factor,
  }
}

/** The view `start` moved so the plan follows a pointer that moved by `dx, dy` screen pixels. */
export function panView(start: View, dx: number, dy: number, scale: number): View {
  return { ...start, x: start.x - dx / scale, y: start.y - dy / scale }
}

/**
 * Position of a toolbar centered under `anchor` (screen pixels), kept inside the canvas:
 * 4 px from its sides, and 44 px above its bottom so the toolbar stays visible.
 */
export function toolbarPosition(anchor: { x: number; y: number }, size: Size, toolbarWidth: number): { left: number; top: number } {
  const half = toolbarWidth / 2
  return {
    left: clamp(anchor.x, half + 4, Math.max(half + 4, size.width - half - 4)),
    top: clamp(anchor.y + 12, 4, Math.max(4, size.height - 44)),
  }
}
