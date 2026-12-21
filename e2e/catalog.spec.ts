import { expect, test, type Page } from '@playwright/test'
import { konvaBodyFill, konvaCount, worldToPage } from './helpers/konva.ts'
import { readLayout, readUi } from './helpers/store.ts'

interface PlacedInstance {
  id: string
  modelId: string
  x: number
  y: number
  rotation: number
}

function instances(page: Page): Promise<PlacedInstance[]> {
  return readLayout(page, (s) => (s.scene as { layouts: { instances: PlacedInstance[] }[] }).layouts[0].instances)
}

function modelNames(page: Page): Promise<string[]> {
  return readLayout(page, (s) => (s.scene as { models: { name: string }[] }).models.map((m) => m.name))
}

/** Konva selector of the ghost drawn while a piece is dragged from the catalog. */
const GHOST = '#drop-ghost'

const ghostCount = (page: Page) => konvaCount(page, GHOST)

/** Presses on a thumbnail of the tray and moves the mouse past the drag threshold. */
async function grab(page: Page, name: string): Promise<void> {
  const box = await page.getByRole('list', { name: 'Furniture' }).getByRole('button', { name }).boundingBox()
  if (!box) throw new Error(`No thumbnail named ${name}`)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 20, box.y - 20, { steps: 4 })
}

async function moveToWorld(page: Page, x: number, y: number): Promise<void> {
  const p = await worldToPage(page, x, y)
  await page.mouse.move(p.x, p.y, { steps: 8 })
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
  await page.getByRole('button', { name: 'Templates' }).click()
})

test('drags a template onto the plan: a new model and a snapped instance, selected', async ({ page }) => {
  const before = await instances(page)
  await grab(page, 'Armchair')
  await expect(page.locator('div[aria-hidden="true"]', { hasText: 'Armchair' })).toBeVisible()
  await expect.poll(() => ghostCount(page)).toBe(0)

  await moveToWorld(page, 63, 312)
  // Over the plan, the ghost replaces the chip.
  await expect.poll(() => ghostCount(page)).toBe(1)
  await expect(page.locator('div[aria-hidden="true"]', { hasText: 'Armchair' })).toBeHidden()
  await page.mouse.up()

  const after = await instances(page)
  expect(after).toHaveLength(before.length + 1)
  // 80 × 80 cm: its corner (23, 272) snaps to (20, 270) on the 10 cm grid.
  const placed = after.at(-1)
  expect(placed).toMatchObject({ x: 60, y: 310, rotation: 0 })
  expect((await modelNames(page)).at(-1)).toBe('Armchair')
  expect(await readUi(page, (s) => (s.selection as { id: string } | null)?.id)).toBe(placed?.id)
  await expect.poll(() => ghostCount(page)).toBe(0)

  // The new model shows up in "My furniture", once placed.
  await page.getByRole('button', { name: 'My furniture' }).click()
  await expect(page.getByRole('list', { name: 'Furniture' }).getByRole('button', { name: /Armchair/ })).toContainText('×1')
})

test('shows a red ghost where the piece would overlap something', async ({ page }) => {
  await grab(page, 'Armchair')
  await moveToWorld(page, 63, 312)
  await expect.poll(async () => (await konvaBodyFill(page, GHOST)).toLowerCase()).toBe('#6f97c4')
  // The table of the demo scene stands at 210, 210.
  await moveToWorld(page, 210, 210)
  await expect.poll(async () => (await konvaBodyFill(page, GHOST)).toLowerCase()).not.toBe('#6f97c4')
  await page.keyboard.press('Escape')
  await page.mouse.up()
})

test('cancels the drag with Escape, or when released off the plan', async ({ page }) => {
  const count = (await instances(page)).length
  await grab(page, 'Desk')
  await moveToWorld(page, 63, 312)
  await page.keyboard.press('Escape')
  await expect.poll(() => ghostCount(page)).toBe(0)
  await page.mouse.up()
  expect(await instances(page)).toHaveLength(count)

  await grab(page, 'Desk')
  await page.mouse.up()
  expect(await instances(page)).toHaveLength(count)
  expect(await readUi(page, (s) => s.catalogDrag)).toBeNull()
})

test('places a piece in the middle of the room with a click', async ({ page }) => {
  const count = (await instances(page)).length
  await page.getByRole('list', { name: 'Furniture' }).getByRole('button', { name: /Wardrobe/ }).click()
  const after = await instances(page)
  expect(after).toHaveLength(count + 1)
  expect(after.at(-1)).toMatchObject({ x: 215, y: 180 })
})

test('folds the tray away and remembers it after a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Hide the catalog' }).click()
  await expect(page.getByRole('list', { name: 'Furniture' })).toBeHidden()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Show the catalog' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Furniture' })).toBeHidden()
})
