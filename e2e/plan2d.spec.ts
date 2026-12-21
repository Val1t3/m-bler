import { expect, test, type Page } from '@playwright/test'
import { clickWorld, dragBetween, konvaBodyFill, pageToWorld, planScale, worldToPage } from './helpers/konva.ts'
import { callLayout, readLayout, readUi } from './helpers/store.ts'

interface PlacedInstance {
  id: string
  modelId: string
  x: number
  y: number
  rotation: number
}

/** The instances of the current layout, read from the store. */
function instances(page: Page): Promise<PlacedInstance[]> {
  return readLayout(page, (s) => (s.scene as { layouts: { instances: PlacedInstance[] }[] }).layouts[0].instances)
}

async function instance(page: Page, id: string): Promise<PlacedInstance | undefined> {
  return (await instances(page)).find((i) => i.id === id)
}

/** The table of the demo scene: 180 × 90 cm, centered at 210, 210. */
async function demoTable(page: Page): Promise<string> {
  const table = (await instances(page)).find((i) => i.x === 210 && i.y === 210)
  if (!table) throw new Error('The demo scene has no table at 210, 210')
  return table.id
}

function selectionId(page: Page): Promise<string | undefined> {
  return readUi(page, (s) => (s.selection as { id: string } | null)?.id)
}

function pastSteps(page: Page): Promise<number> {
  return readLayout(page, (s) => (s.history as { past: unknown[] }).past.length)
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
})

test('selects a piece of furniture with a click, and clears the selection on the background', async ({ page }) => {
  const id = await demoTable(page)
  await clickWorld(page, 210, 210)
  expect(await selectionId(page)).toBe(id)
  await expect(page.getByRole('toolbar', { name: 'Furniture actions' })).toBeVisible()

  // Outside the room, on the empty background.
  await clickWorld(page, -60, 180)
  expect(await selectionId(page)).toBeUndefined()
  await expect(page.getByRole('toolbar', { name: 'Furniture actions' })).toBeHidden()
})

test('moves a piece of furniture snapped to the grid, as one undo step', async ({ page }) => {
  const id = await demoTable(page)
  const steps = await pastSteps(page)
  await dragBetween(page, await worldToPage(page, 210, 210), await worldToPage(page, 243, 210))
  // The left edge (120 + 33) snaps to 150, and the top edge (165) to 170.
  expect(await instance(page, id)).toMatchObject({ x: 240, y: 215 })
  expect(await pastSteps(page)).toBe(steps + 1)
  await callLayout(page, 'undo')
  expect(await instance(page, id)).toMatchObject({ x: 210, y: 210 })
})

test('places the furniture freely with Alt held', async ({ page }) => {
  const id = await demoTable(page)
  await dragBetween(page, await worldToPage(page, 210, 210), await worldToPage(page, 243, 207), ['Alt'])
  const moved = await instance(page, id)
  // One screen pixel is about 1.2 cm here: the drop lands within that of the pointer.
  expect(Math.abs((moved?.x ?? 0) - 243)).toBeLessThan(2)
  expect(Math.abs((moved?.y ?? 0) - 207)).toBeLessThan(2)
  expect(moved?.x).not.toBe(240)
})

test('snaps to the grid size picked under the plan', async ({ page }) => {
  const id = await demoTable(page)
  await page.getByRole('combobox', { name: 'Size of a grid square' }).selectOption('25')
  await dragBetween(page, await worldToPage(page, 210, 210), await worldToPage(page, 243, 210))
  // The left edge (153) snaps to 150, the top edge (165) to 175.
  expect(await instance(page, id)).toMatchObject({ x: 240, y: 220 })
})

test('turns a piece of furniture with its rotation handle, in 15° steps', async ({ page }) => {
  const id = await demoTable(page)
  await clickWorld(page, 210, 210)
  const scale = await planScale(page)
  // The handle sits 26 px above the back of the table (its top edge at y = 165).
  const handle = await worldToPage(page, 210, 165 - 26 / scale)
  await dragBetween(page, handle, await worldToPage(page, 400, 200))
  // atan2(-10, 190) + 90° ≈ 87°, rounded to a 15° step.
  expect((await instance(page, id))?.rotation).toBe(90)
})

test('edits the selection with the keyboard', async ({ page }) => {
  const id = await demoTable(page)
  await clickWorld(page, 210, 210)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('r')
  expect(await instance(page, id)).toMatchObject({ x: 211, y: 220, rotation: 15 })

  await page.keyboard.press('Control+z')
  expect((await instance(page, id))?.rotation).toBe(0)

  const count = (await instances(page)).length
  await page.keyboard.press('Control+d')
  expect(await instances(page)).toHaveLength(count + 1)
  expect(await selectionId(page)).not.toBe(id)
  await page.keyboard.press('Delete')
  expect(await instances(page)).toHaveLength(count)
  await page.keyboard.press('Escape')
  expect(await selectionId(page)).toBeUndefined()
})

test('rotates and duplicates from the toolbar under the selection', async ({ page }) => {
  const id = await demoTable(page)
  await clickWorld(page, 210, 210)
  const toolbar = page.getByRole('toolbar', { name: 'Furniture actions' })
  await toolbar.getByRole('button', { name: 'Rotate right by 15°' }).click()
  expect((await instance(page, id))?.rotation).toBe(15)
  const count = (await instances(page)).length
  await toolbar.getByRole('button', { name: 'Duplicate' }).click()
  expect(await instances(page)).toHaveLength(count + 1)
  await toolbar.getByRole('button', { name: 'Remove' }).click()
  expect(await instances(page)).toHaveLength(count)
})

test('draws a piece of furniture in red while it overlaps another one', async ({ page }) => {
  // The round coffee table of the demo starts out half outside the room.
  const coffee = (await instances(page)).find((i) => i.x === 80 && i.y === 30)
  if (!coffee) throw new Error('The demo scene has no coffee table at 80, 30')
  const selector = `#furniture:${coffee.id}`
  const red = await konvaBodyFill(page, selector)

  await callLayout(page, 'moveInstance', coffee.id, 80, 70)
  await expect.poll(() => konvaBodyFill(page, selector)).not.toBe(red)

  await callLayout(page, 'moveInstance', coffee.id, 210, 210)
  await expect.poll(() => konvaBodyFill(page, selector)).toBe(red)
})

test('zooms with the wheel around the cursor, and recenters', async ({ page }) => {
  const fitted = await planScale(page)
  // A whole pixel near the room corner: the browser reports whole client coordinates for the wheel.
  const corner = await worldToPage(page, 420, 360)
  const cursor = { x: Math.round(corner.x), y: Math.round(corner.y) }
  const underCursor = await pageToWorld(page, cursor.x, cursor.y)
  await page.mouse.move(cursor.x, cursor.y)
  await page.mouse.wheel(0, -400)
  await expect.poll(() => planScale(page)).toBeGreaterThan(fitted)
  // The point under the cursor stays there.
  const after = await worldToPage(page, underCursor.x, underCursor.y)
  expect(after.x).toBeCloseTo(cursor.x, 0)
  expect(after.y).toBeCloseTo(cursor.y, 0)

  await page.getByRole('button', { name: 'Recenter' }).click()
  await expect.poll(() => planScale(page)).toBeCloseTo(fitted)
})

test('pans the plan by dragging the background', async ({ page }) => {
  const before = await worldToPage(page, 0, 0)
  await dragBetween(page, await worldToPage(page, -60, 180), await worldToPage(page, 0, 180))
  const after = await worldToPage(page, 0, 0)
  expect(after.x).toBeGreaterThan(before.x + 20)
  expect(after.y).toBeCloseTo(before.y, 0)
})

test('selects with a click without snapping a piece placed off the grid', async ({ page }) => {
  const id = await demoTable(page)
  await callLayout(page, 'moveInstance', id, 213, 207)
  const at = await worldToPage(page, 213, 207)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + 1, at.y)
  await page.mouse.up()
  expect(await selectionId(page)).toBe(id)
  expect(await instance(page, id)).toMatchObject({ x: 213, y: 207 })
})
