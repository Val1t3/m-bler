import { expect, test } from '@playwright/test'
import { konvaBox } from './helpers/konva.ts'
import { readLayout } from './helpers/store.ts'

test('renders the app shell, the 2D plan (Konva) then the 3D view (three.js)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'mobler' })).toBeVisible()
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

  expect(await readLayout(page, (s) => s.viewMode)).toBe('2d')
  const box = await konvaBox(page, 'Rect')
  expect(box.width).toBeGreaterThan(0)
  expect(box.height).toBeGreaterThan(0)
})

test('stacks the panels in one column on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto('/')
  const stage = await page.getByRole('region', { name: 'Workspace' }).boundingBox()
  const inspector = await page.getByRole('complementary', { name: 'Properties' }).boundingBox()
  expect(stage && inspector && inspector.y > stage.y + stage.height).toBe(true)
})
