import { expect, test } from '@playwright/test'
import { dragKonvaNode, konvaBox } from './helpers/konva.ts'
import { callLayout, readLayout, readUi } from './helpers/store.ts'

test('renders the app shell, the 2D plan (Konva) then the 3D view (three.js)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'm-bler' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Workspace' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Properties' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Catalog' })).toBeVisible()
  await expect(page.getByTestId('plan-2d').locator('canvas')).toBeVisible()

  await page.getByRole('button', { name: '3D View' }).click()
  await expect(page.getByTestId('view-3d').locator('canvas')).toBeVisible()

  expect(errors).toEqual([])
})

test('exposes the store and the Konva stage to end-to-end tests', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas')).toBeVisible()

  expect(await readUi(page, (s) => s.viewMode)).toBe('2d')
  const box = await konvaBox(page, '.furniture')
  expect(box.width).toBeGreaterThan(0)
  expect(box.height).toBeGreaterThan(0)
})

test('moves a piece of furniture, snapped to the grid, and undoes the drag', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas')).toBeVisible()
  // The table of the demo scene: 180 × 90 cm, centered at 210, 210.
  const id = await readLayout(page, (s) => {
    const scene = s.scene as { layouts: { instances: { id: string; x: number; y: number }[] }[] }
    return scene.layouts[0].instances.find((i) => i.x === 210 && i.y === 210)?.id
  })
  expect(id).toBeDefined()

  await dragKonvaNode(page, `#furniture:${id}`, 33, 0)
  const moved = await readLayout(page, (s) => {
    const scene = s.scene as { layouts: { instances: { x: number; y: number }[] }[] }
    return scene.layouts[0].instances.map((i) => [i.x, i.y])
  })
  // The plan draws 1 cm per pixel here. The left edge (120 + 33) snaps to 150 and the top edge (165) to 170.
  expect(moved).toContainEqual([240, 215])

  await callLayout(page, 'undo')
  const restored = await readLayout(page, (s) => {
    const scene = s.scene as { layouts: { instances: { x: number; y: number }[] }[] }
    return scene.layouts[0].instances.map((i) => [i.x, i.y])
  })
  expect(restored).toContainEqual([210, 210])
  expect(restored).not.toContainEqual([240, 215])
})

test('keeps the scene after a reload', async ({ page }) => {
  await page.goto('/')
  expect(await callLayout(page, 'createRoom', { name: 'Studio', length: 500, width: 400, height: 260 })).toBeUndefined()
  await page.reload()
  expect(await readLayout(page, (s) => (s.scene as { room: { name: string } }).room.name)).toBe('Studio')
})

test('stacks the panels in one column on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto('/')
  const stage = await page.getByRole('region', { name: 'Workspace' }).boundingBox()
  const inspector = await page.getByRole('complementary', { name: 'Properties' }).boundingBox()
  expect(stage && inspector && inspector.y > stage.y + stage.height).toBe(true)
})
