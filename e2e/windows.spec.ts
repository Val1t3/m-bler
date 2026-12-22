import { expect, test, type Page } from '@playwright/test'
import { clickWorld, dragBetween, konvaBodyFill, konvaCenter, konvaCount, worldToPage } from './helpers/konva.ts'
import { callLayout, readLayout, readUi } from './helpers/store.ts'

interface PlacedWindow {
  id: string
  host: string
  position: number
  width: number
}

const windows = (page: Page) => readLayout(page, (s) => (s.scene as { room: { openings: PlacedWindow[] } }).room.openings)
const pastSteps = (page: Page) => readLayout(page, (s) => (s.history as { past: unknown[] }).past.length)
const selection = (page: Page) => readUi(page, (s) => s.selection)
const pickTool = (page: Page, name: string) => page.getByRole('group', { name: 'Tools' }).getByRole('button', { name, exact: true }).click()

/** Waits until Konva has drawn the scene, and so knows what the pointer can hit. */
async function drawn(page: Page, selector: string) {
  await expect.poll(() => konvaCount(page, selector)).toBe(1)
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

async function hoverWorld(page: Page, x: number, y: number) {
  const p = await worldToPage(page, x, y)
  await page.mouse.move(p.x, p.y)
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
  // An empty room, so that nothing is in the way.
  expect(await callLayout(page, 'createRoom', { name: 'Test', length: 400, width: 400, height: 250 }, { clearFurniture: true })).toBeUndefined()
})

test('previews a window under the pointer, then places it in the wall with a click', async ({ page }) => {
  await pickTool(page, 'Window')
  await hoverWorld(page, 200, 200)
  expect(await konvaCount(page, '#opening-ghost')).toBe(0)
  await hoverWorld(page, 203, 4)
  await expect.poll(() => konvaCount(page, '#opening-ghost')).toBe(1)
  expect(await windows(page)).toHaveLength(0)

  await clickWorld(page, 203, 4)
  const [placed] = await windows(page)
  expect(placed).toMatchObject({ host: 'e0', position: 200, width: 100 })
  expect(await selection(page)).toEqual({ kind: 'opening', id: placed.id })
  await expect(page.getByRole('heading', { name: 'Window', exact: true })).toBeVisible()
  await expect.poll(() => konvaCount(page, '#opening-ghost')).toBe(0)

  // The tool stays active, but a press on a window takes it instead of stacking another one.
  await clickWorld(page, 200, -6)
  expect(await windows(page)).toHaveLength(1)
  await clickWorld(page, 404, 300)
  expect((await windows(page))[1]).toMatchObject({ host: 'e1', position: 300 })

  // Away from the walls, a click only explains what to do.
  await clickWorld(page, 200, 200)
  expect(await windows(page)).toHaveLength(2)
  await expect(page.getByRole('status')).toContainText('to place a window')
})

test('places a window in a full interior wall, but not in a half wall', async ({ page }) => {
  const full = (await callLayout(page, 'addWall', 'full', [100, 100], [300, 100])) as string
  await callLayout(page, 'addWall', 'half', [100, 300], [300, 300])
  await pickTool(page, 'Window')
  await clickWorld(page, 200, 300)
  expect(await windows(page)).toHaveLength(0)
  await clickWorld(page, 200, 100)
  expect((await windows(page))[0]).toMatchObject({ host: full, position: 100 })
})

test('slides a window along its wall, then pulls one of its ends, one undo step each', async ({ page }) => {
  const id = (await callLayout(page, 'addOpening', 'e2', 200)) as string
  await drawn(page, `#opening:${id}`)
  const steps = await pastSteps(page)
  // The bottom wall runs from right to left; the pointer may leave it during the drag.
  await dragBetween(page, await worldToPage(page, 200, 406), await worldToPage(page, 142, 350))
  expect((await windows(page))[0]).toMatchObject({ position: 260, width: 100 })
  expect(await selection(page)).toEqual({ kind: 'opening', id })

  await drawn(page, '.handle:opening-start')
  await dragBetween(page, await konvaCenter(page, '.handle:opening-start'), await worldToPage(page, 241, 406))
  expect((await windows(page))[0]).toMatchObject({ position: 235, width: 150 })
  expect(await pastSteps(page)).toBe(steps + 2)
})

test('shows a two-way arrow along the wall over the handles of a window, and while pulling them', async ({ page }) => {
  const plan = page.getByRole('img', { name: 'Plan of the room seen from above' })
  for (const [host, x, y, cursor] of [['e0', 200, -6, 'ew-resize'], ['e1', 406, 200, 'ns-resize']] as const) {
    const id = (await callLayout(page, 'addOpening', host, 200)) as string
    await drawn(page, `#opening:${id}`)
    await clickWorld(page, x, y)
    await drawn(page, '.handle:opening-end')
    const handle = await konvaCenter(page, '.handle:opening-end')
    await page.mouse.move(handle.x, handle.y)
    await expect(plan).toHaveCSS('cursor', cursor)
    await page.mouse.down()
    await page.mouse.move(handle.x + 20, handle.y + 20, { steps: 4 })
    await expect(plan).toHaveCSS('cursor', cursor)
    await page.mouse.up()
  }
})

test('draws overlapping windows in red, and duplicates and deletes from the toolbar', async ({ page }) => {
  const id = (await callLayout(page, 'addOpening', 'e0', 100)) as string
  await drawn(page, `#opening:${id}`)
  const color = await konvaBodyFill(page, `#opening:${id}`)
  await clickWorld(page, 100, -6)
  const toolbar = page.getByRole('toolbar', { name: 'Window actions' })
  await toolbar.getByRole('button', { name: 'Duplicate' }).click()
  const [, copy] = await windows(page)
  expect(copy).toMatchObject({ host: 'e0', position: 220 })
  await callLayout(page, 'moveOpening', copy.id, 150)
  await expect.poll(() => konvaBodyFill(page, `#opening:${id}`)).not.toBe(color)
  await expect(page.getByText('This window overlaps another window or door of the same wall.')).toBeVisible()
  await toolbar.getByRole('button', { name: 'Delete' }).click()
  await expect.poll(() => konvaBodyFill(page, `#opening:${id}`)).toBe(color)
  expect(await windows(page)).toHaveLength(1)
})

test('cuts the windows out of the walls in 3D, where a click selects them', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  // A window at floor level through the middle of the room, where the default camera aims.
  const wall = (await callLayout(page, 'addWall', 'full', [100, 200], [300, 200])) as string
  const id = (await callLayout(page, 'addOpening', wall, 100)) as string
  await callLayout(page, 'updateOpening', id, { sill: 0, height: 200 })
  await callLayout(page, 'addOpening', 'e0', 200)
  // The camera aims through this one, but its wall is cut down: it must let the click through.
  const near = (await callLayout(page, 'addOpening', 'e2', 57)) as string
  await callLayout(page, 'updateOpening', near, { height: 160 })
  await page.getByRole('button', { name: '3D View' }).click()
  const view = page.getByTestId('view-3d')
  await expect(view.locator('canvas')).toBeVisible()
  await expect(async () => {
    const box = await view.boundingBox()
    if (!box) throw new Error('The 3D view is not visible')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    expect(await selection(page)).toEqual({ kind: 'opening', id })
  }).toPass()
  expect(problems).toEqual([])
})
