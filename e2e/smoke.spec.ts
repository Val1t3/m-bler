import { expect, test } from '@playwright/test'

test('renders the 2D plan (Konva) then the 3D view (three.js)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'm-bler' })).toBeVisible()
  await expect(page.getByTestId('plan-2d').locator('canvas')).toBeVisible()

  await page.getByRole('button', { name: '3D View' }).click()
  await expect(page.getByTestId('view-3d').locator('canvas')).toBeVisible()

  expect(errors).toEqual([])
})
