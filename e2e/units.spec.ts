import { expect, test, type Page } from '@playwright/test'
import { konvaText } from './helpers/konva.ts'
import { readLayout, readUi } from './helpers/store.ts'

const roomOutline = (page: Page): Promise<number[][]> =>
  readLayout(page, (s) => (s.scene as { room: { outline: number[][] } }).room.outline)

test('shows and edits the room in feet and inches, and stores centimeters', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
  const before = await roomOutline(page)

  await page.getByRole('group', { name: 'Units' }).getByRole('button', { name: 'ft in' }).click()
  const length = page.getByRole('complementary', { name: 'Properties' }).getByLabel('Length', { exact: true })
  await expect(length).toHaveValue('13\' 9 1/4"')
  await expect(page.getByRole('contentinfo', { name: 'Status' })).toContainText('sq ft')
  await expect(page.getByRole('combobox', { name: 'Size of a grid square' }).locator('option:checked')).toHaveText('3"')
  // Going through the field without changing it saves nothing.
  await length.focus()
  await length.press('Enter')
  await length.blur()
  expect(await roomOutline(page)).toEqual(before)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()

  await length.fill('15\' 6"')
  await length.press('Enter')
  await expect(length).toHaveValue('15\' 6"')
  expect((await roomOutline(page))[2]).toEqual([472.4, before[2][1]])
  await expect.poll(() => konvaText(page, '.room-dimension')).toBe('15\' 6"')

  await page.reload()
  await expect(length).toHaveValue('15\' 6"')
  expect(await readUi(page, (s) => s.units)).toBe('imperial')
  await page.getByRole('group', { name: 'Units' }).getByRole('button', { name: 'cm', exact: true }).click()
  await expect(length).toHaveValue('472.4')
})
