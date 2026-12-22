import {
  MAX_VIEW_WIDTH,
  MIN_VIEW_WIDTH,
  fitView,
  panView,
  screenToWorld,
  toolbarPosition,
  viewTransform,
  worldToScreen,
  zoomView,
} from './viewport'

describe('viewport', () => {
  const room = { length: 420, width: 360 }

  it('fits the room with a margin proportional to its size', () => {
    // 420 * 0.12 + 40 = 90.4 cm on each side.
    expect(fitView(room)).toEqual({ x: -90.4, y: -90.4, width: 600.8, height: 540.8 })
  })

  it('draws the view as large as fits, centered in the canvas', () => {
    const view = { x: 0, y: 0, width: 400, height: 200 }
    // The width limits the scale to 2 px/cm; the height is centered (600 - 400) / 2.
    expect(viewTransform(view, { width: 800, height: 600 })).toEqual({ scale: 2, x: 0, y: 100 })
    expect(viewTransform({ ...view, x: -10 }, { width: 800, height: 600 })).toEqual({ scale: 2, x: 20, y: 100 })
  })

  it('falls back to a scale of 1 before the canvas has a size', () => {
    expect(viewTransform(fitView(room), { width: 0, height: 0 }).scale).toBe(1)
  })

  it('converts between screen pixels and world centimeters both ways', () => {
    const t = viewTransform(fitView(room), { width: 913, height: 577 })
    const world = { x: 123.4, y: 56.7 }
    const back = screenToWorld(t, worldToScreen(t, world))
    expect(back.x).toBeCloseTo(world.x)
    expect(back.y).toBeCloseTo(world.y)
  })

  it('zooms around the point under the cursor', () => {
    const size = { width: 800, height: 600 }
    const view = fitView(room)
    const cursor = { x: 300, y: 200 }
    const at = screenToWorld(viewTransform(view, size), cursor)
    const zoomed = zoomView(view, at, -200)
    expect(zoomed.width).toBeLessThan(view.width)
    const stays = worldToScreen(viewTransform(zoomed, size), at)
    expect(stays.x).toBeCloseTo(cursor.x)
    expect(stays.y).toBeCloseTo(cursor.y)
  })

  it('keeps the aspect ratio and the zoom limits', () => {
    const view = { x: 0, y: 0, width: 100, height: 50 }
    const tight = zoomView(view, { x: 0, y: 0 }, -10_000)
    expect(tight).toMatchObject({ width: MIN_VIEW_WIDTH, height: MIN_VIEW_WIDTH / 2 })
    expect(zoomView(view, { x: 0, y: 0 }, 10_000).width).toBe(MAX_VIEW_WIDTH)
  })

  it('pans the view against the pointer', () => {
    expect(panView({ x: 10, y: 20, width: 100, height: 100 }, 40, -20, 2)).toEqual({ x: -10, y: 30, width: 100, height: 100 })
  })

  it('keeps the toolbar under its anchor and inside the canvas', () => {
    const size = { width: 600, height: 400 }
    expect(toolbarPosition({ x: 300, y: 200 }, size, { width: 200, height: 44 })).toEqual({ left: 300, top: 212 })
    expect(toolbarPosition({ x: 20, y: -50 }, size, { width: 200, height: 44 })).toEqual({ left: 104, top: 4 })
    expect(toolbarPosition({ x: 590, y: 390 }, size, { width: 200, height: 44 })).toEqual({ left: 496, top: 356 })
    // On two rows, on a narrow plan.
    expect(toolbarPosition({ x: 590, y: 390 }, size, { width: 200, height: 82 })).toEqual({ left: 496, top: 318 })
  })
})
