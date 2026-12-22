import { expect, test, type Page } from '@playwright/test'
import { clickWorld, konvaBox } from './helpers/konva.ts'
import { readLayout, readUi } from './helpers/store.ts'

interface PlacedInstance {
  id: string
  modelId: string
  x: number
  y: number
  rotation: number
}

interface CatalogModel {
  id: string
  name: string
  size: number[]
}

function instances(page: Page): Promise<PlacedInstance[]> {
  return readLayout(page, (s) => (s.scene as { layouts: { instances: PlacedInstance[] }[] }).layouts[0].instances)
}

function models(page: Page): Promise<CatalogModel[]> {
  return readLayout(page, (s) => (s.scene as { models: CatalogModel[] }).models)
}

function roomName(page: Page): Promise<string> {
  return readLayout(page, (s) => (s.scene as { room: { name: string } }).room.name)
}

const properties = (page: Page) => page.getByRole('complementary', { name: 'Properties' })

/** Types a value in an inspector field and commits it with Enter. */
async function commit(page: Page, label: string, value: string): Promise<void> {
  const field = properties(page).getByLabel(label, { exact: true })
  await field.fill(value)
  await field.press('Enter')
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
})

test('creates a new empty room from the header', async ({ page }) => {
  await page.getByRole('button', { name: 'New room' }).click()
  const dialog = page.getByRole('dialog', { name: 'New room' })
  await dialog.getByRole('button', { name: 'Start from scratch' }).click()
  await dialog.getByLabel('Name').fill('Bedroom')
  await dialog.getByLabel('Length (cm)').fill('300')
  await dialog.getByRole('button', { name: 'Create the room' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bedroom')
  expect(await instances(page)).toHaveLength(0)
  await expect(page.getByRole('contentinfo', { name: 'Status' })).toContainText('0 pieces placed')
  await expect(properties(page).getByLabel('Length', { exact: true })).toHaveValue('300')

  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await roomName(page)).toBe('Living room')
})

test('creates a piece of furniture and places it in the middle of the room', async ({ page }) => {
  await page.getByRole('button', { name: 'New furniture' }).click()
  const dialog = page.getByRole('dialog', { name: 'New furniture' })
  await dialog.getByLabel('Name').fill('Bench')
  await dialog.getByLabel('Width (cm)').fill('120')
  await dialog.getByLabel('Depth (cm)').fill('40')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()

  const bench = (await models(page)).find((m) => m.name === 'Bench')
  expect(bench?.size).toEqual([120, 40, 80])
  const placed = (await instances(page)).find((i) => i.modelId === bench?.id)
  expect(placed).toBeDefined()
  expect(await readUi(page, (s) => (s.selection as { id: string } | null)?.id)).toBe(placed?.id)
  // Drawn on the plan, and shown in the inspector.
  expect((await konvaBox(page, `#furniture:${placed?.id}`)).width).toBeGreaterThan(0)
  await expect(properties(page).getByRole('heading', { name: 'Bench' })).toBeVisible()
})

test('edits the selected piece from the inspector and from the mini toolbar', async ({ page }) => {
  // The table of the demo scene, 180 × 90 cm at 210, 210.
  await clickWorld(page, 210, 210)
  await expect(properties(page).getByRole('heading', { name: 'Table for 6' })).toBeVisible()
  const table = (await instances(page)).find((i) => i.x === 210 && i.y === 210)
  const before = await konvaBox(page, `#furniture:${table?.id}`)

  await commit(page, 'X (cm)', '150')
  expect((await instances(page)).find((i) => i.id === table?.id)).toMatchObject({ x: 150, y: 210 })
  const after = await konvaBox(page, `#furniture:${table?.id}`)
  expect(after.x).toBeLessThan(before.x)

  await commit(page, 'Width', '5000')
  await expect(properties(page).getByRole('alert')).toHaveText('Each dimension must be between 1 and 1000 cm.')
  await expect(properties(page).getByLabel('Width', { exact: true })).toHaveValue('180')

  await page.getByRole('toolbar', { name: 'Furniture actions' }).getByRole('button', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit “Table for 6”' })
  await dialog.getByLabel('Name').fill('Dining table')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(properties(page).getByRole('heading', { name: 'Dining table' })).toBeVisible()
})

test('keeps a value typed in the inspector when another piece is clicked on the plan', async ({ page }) => {
  await clickWorld(page, 210, 210)
  const table = (await instances(page)).find((i) => i.x === 210 && i.y === 210)
  await properties(page).getByLabel('Y (cm)', { exact: true }).fill('190')
  // The chest of drawers, against the left wall: selecting it unmounts the field before its blur.
  await clickWorld(page, 15, 200)
  await expect(properties(page).getByRole('heading', { name: 'Chest of drawers' })).toBeVisible()
  expect((await instances(page)).find((i) => i.id === table?.id)).toMatchObject({ x: 210, y: 190 })
})

test('deletes a model from the catalog after confirmation', async ({ page }) => {
  const catalog = page.getByRole('list', { name: 'Furniture' })
  await catalog.getByRole('listitem').filter({ hasText: 'Table for 6' }).getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Delete from the catalog' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('remove its 1 placed copy?')
  await confirm.getByRole('button', { name: 'Delete' }).click()

  await expect(confirm).toBeHidden()
  expect((await models(page)).map((m) => m.name)).not.toContain('Table for 6')
  expect(await instances(page)).toHaveLength(4)
})

test('exports the scene and imports it back, then keeps it after a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Export / import' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export / import JSON' })
  const json = dialog.getByRole('textbox', { name: 'Scene JSON' })
  const exported = JSON.parse(await json.inputValue())
  exported.room.name = 'Round trip'
  await json.fill(JSON.stringify(exported))
  await dialog.getByRole('button', { name: 'Import this JSON' }).click()
  await expect(dialog).toBeHidden()
  expect(await roomName(page)).toBe('Round trip')

  await page.getByRole('button', { name: 'Export / import' }).click()
  await json.fill('{ "room": 1 }')
  await dialog.getByRole('button', { name: 'Import this JSON' }).click()
  await expect(dialog.getByRole('alert')).not.toBeEmpty()
  await dialog.getByRole('button', { name: 'Close' }).click()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Round trip')
  expect(await instances(page)).toHaveLength(5)
})

test('folds the properties panel, and remembers it after a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Hide the properties' }).click()
  await expect(properties(page).getByLabel('Name', { exact: true })).toBeHidden()
  const width = (await properties(page).boundingBox())?.width ?? 0
  expect(width).toBeLessThan(80)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Show the properties' })).toBeVisible()
})
