import { expect, test, type Page } from '@playwright/test'
import { clickWorld, dragBetween, konvaBodyFill, konvaCenter, konvaCount, worldToPage } from './helpers/konva.ts'
import { callLayout, readLayout, readUi } from './helpers/store.ts'

interface PlacedWall {
  id: string
  type: string
  a: [number, number]
  b: [number, number]
  bulge: number
}

const walls = (page: Page) => readLayout(page, (s) => (s.scene as { room: { walls: PlacedWall[] } }).room.walls)
const pastSteps = (page: Page) => readLayout(page, (s) => (s.history as { past: unknown[] }).past.length)
const selection = (page: Page) => readUi(page, (s) => s.selection)
const pickTool = (page: Page, name: string) => page.getByRole('group', { name: 'Tools' }).getByRole('button', { name, exact: true }).click()

/** Drags on the plan between two world points (cm). */
async function dragWorld(page: Page, from: [number, number], to: [number, number], modifiers: ('Alt' | 'Shift')[] = []) {
  await dragBetween(page, await worldToPage(page, ...from), await worldToPage(page, ...to), modifiers)
}

/** Adds a full wall and waits until the plan draws it: a press before that would miss it. */
async function addFullWall(page: Page, a: [number, number], b: [number, number]): Promise<string> {
  const id = (await callLayout(page, 'addWall', 'full', a, b)) as string
  await expect.poll(() => konvaCount(page, `#wall:${id}`)).toBe(1)
  // Konva draws, and updates what the pointer can hit, on the next frame.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  return id
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
  // An empty room, so that nothing is in the way.
  expect(await callLayout(page, 'createRoom', { name: 'Test', length: 400, width: 400, height: 250 }, { clearFurniture: true })).toBeUndefined()
})

test('draws a wall snapped to the grid, as one undo step, and selects it', async ({ page }) => {
  const steps = await pastSteps(page)
  await pickTool(page, 'Wall')
  await dragWorld(page, [102, 98], [303, 99])
  const [wall] = await walls(page)
  expect(wall).toMatchObject({ type: 'full', a: [100, 100], b: [300, 100] })
  expect(await selection(page)).toEqual({ kind: 'wall', id: wall.id })
  expect(await pastSteps(page)).toBe(steps + 1)
  await expect(page.getByRole('heading', { name: 'Full wall' })).toBeVisible()

  // The tool stays active: the next wall starts from the end of the first one, off the grid included.
  await callLayout(page, 'moveWall', wall.id, 103, 100)
  await dragWorld(page, [305, 102], [302, 251])
  expect((await walls(page))[1]).toMatchObject({ a: [303, 100], b: [300, 250] })
})

test('draws at 45° with Shift, and builds nothing from a click or after Escape', async ({ page }) => {
  await pickTool(page, 'Half wall')
  await clickWorld(page, 200, 200)
  expect(await walls(page)).toHaveLength(0)

  // A click that shakes across the middle of a grid square, where the snapped point jumps.
  await page.getByRole('combobox', { name: 'Size of a grid square' }).selectOption('100')
  const middle = await worldToPage(page, 150, 200)
  await page.mouse.move(middle.x - 1, middle.y)
  await page.mouse.down()
  await page.mouse.move(middle.x + 1, middle.y)
  await page.mouse.up()
  expect(await walls(page)).toHaveLength(0)
  await page.getByRole('combobox', { name: 'Size of a grid square' }).selectOption('10')

  const from = await worldToPage(page, 100, 100)
  const to = await worldToPage(page, 200, 200)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await expect.poll(() => konvaCount(page, '.wall')).toBe(1)
  await page.keyboard.press('Escape')
  await expect.poll(() => konvaCount(page, '.wall')).toBe(0)
  await page.mouse.up()
  expect(await walls(page)).toHaveLength(0)
  expect(await readUi(page, (s) => s.tool)).toBe('select')

  await pickTool(page, 'Half wall')
  await dragWorld(page, [100, 100], [100, 215], ['Shift'])
  expect((await walls(page))[0]).toMatchObject({ type: 'half', a: [100, 100], b: [100, 220] })
})

test('bends a curved wall right after drawing it, then flips and deletes it', async ({ page }) => {
  await pickTool(page, 'Curved')
  await dragWorld(page, [100, 200], [300, 200])
  expect((await walls(page))[0]).toMatchObject({ type: 'curved', bulge: 50 })
  await dragBetween(page, await konvaCenter(page, '.handle:wall-bulge'), await worldToPage(page, 200, 280))
  const [bent] = await walls(page)
  expect(Math.abs(bent.bulge - 80)).toBeLessThan(3)

  const toolbar = page.getByRole('toolbar', { name: 'Wall actions' })
  await toolbar.getByRole('button', { name: 'Flip curve' }).click()
  expect((await walls(page))[0].bulge).toBe(-bent.bulge)
  await toolbar.getByRole('button', { name: 'Delete' }).click()
  expect(await walls(page)).toHaveLength(0)
  expect(await selection(page)).toBeNull()
})

test('moves a wall, then one of its ends, one undo step each', async ({ page }) => {
  const id = await addFullWall(page, [100, 100], [300, 100])
  const steps = await pastSteps(page)
  await dragWorld(page, [200, 100], [222, 151])
  expect((await walls(page))[0]).toMatchObject({ a: [120, 150], b: [320, 150] })
  expect(await selection(page)).toEqual({ kind: 'wall', id })

  await dragBetween(page, await konvaCenter(page, '.handle:wall-b'), await worldToPage(page, 321, 299))
  expect((await walls(page))[0]).toMatchObject({ a: [120, 150], b: [320, 300] })
  expect(await pastSteps(page)).toBe(steps + 2)
})

test('stops the walls at the outer walls, while drawing, moving and bending them', async ({ page }) => {
  // Not a multiple of the grid: a drag past the outer wall still ends exactly on it.
  await callLayout(page, 'updateRoom', { length: 403 })
  await pickTool(page, 'Wall')
  await dragWorld(page, [200, 100], [440, 100])
  expect((await walls(page))[0]).toMatchObject({ a: [200, 100], b: [403, 100] })
  await page.keyboard.press('Escape')
  await dragWorld(page, [300, 100], [300, -40])
  expect((await walls(page))[0]).toMatchObject({ a: [200, 0], b: [403, 0] })

  await pickTool(page, 'Curved')
  await dragWorld(page, [100, 350], [300, 350])
  await dragBetween(page, await konvaCenter(page, '.handle:wall-bulge'), await worldToPage(page, 200, 440))
  expect(Math.abs((await walls(page))[1].bulge - 50)).toBeLessThan(0.5)
})

test('drags the end of a thick wall that stands against an outer wall', async ({ page }) => {
  const id = await addFullWall(page, [100, 0], [300, 0])
  await callLayout(page, 'updateWall', id, { thickness: 30 })
  await clickWorld(page, 200, 5)
  await expect.poll(() => konvaCount(page, '.handle:wall-b')).toBe(1)
  await dragBetween(page, await konvaCenter(page, '.handle:wall-b'), await worldToPage(page, 351, 1))
  expect((await walls(page))[0]).toMatchObject({ a: [100, 3], b: [350, 3] })
})

test('edits the selected wall with the keyboard', async ({ page }) => {
  await addFullWall(page, [100, 100], [300, 100])
  await clickWorld(page, 200, 100)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  expect((await walls(page))[0]).toMatchObject({ a: [101, 110], b: [301, 110] })
  await page.keyboard.press('Control+d')
  expect(await walls(page)).toHaveLength(2)
  await page.keyboard.press('Delete')
  expect(await walls(page)).toHaveLength(1)
})

test('draws the furniture in red while it overlaps a wall', async ({ page }) => {
  const bed = (await callLayout(page, 'placeFurniture', { template: 0 })) as string
  const selector = `#furniture:${bed}`
  await expect.poll(() => konvaCount(page, selector)).toBe(1)
  const color = await konvaBodyFill(page, selector)
  const wall = (await callLayout(page, 'addWall', 'full', [100, 200], [300, 200])) as string
  await expect.poll(() => konvaBodyFill(page, selector)).not.toBe(color)
  await expect(page.getByText('1 in conflict')).toBeVisible()
  await callLayout(page, 'moveWall', wall, 100, 350)
  await expect.poll(() => konvaBodyFill(page, selector)).toBe(color)
})

test('shows the walls in 3D, where a click selects them, and brings the plan back to draw', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  // Through the middle of the room, where the default camera aims.
  const id = (await callLayout(page, 'addWall', 'curved', [100, 200], [300, 200])) as string
  await callLayout(page, 'updateWall', id, { bulge: 4 })
  await page.getByRole('button', { name: '3D View' }).click()
  const view = page.getByTestId('view-3d')
  await expect(view.locator('canvas')).toBeVisible()
  await expect(async () => {
    const box = await view.boundingBox()
    if (!box) throw new Error('The 3D view is not visible')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    expect(await selection(page)).toEqual({ kind: 'wall', id })
  }).toPass()

  await pickTool(page, 'Wall')
  await expect(page.getByTestId('plan-2d')).toBeVisible()
  await expect(view).toBeVisible()
  expect(problems).toEqual([])
})
