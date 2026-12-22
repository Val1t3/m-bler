import { expect, test, type Page } from '@playwright/test'
import { clickWorld, konvaCount, konvaFill, konvaTextWidths } from './helpers/konva.ts'
import { readUi } from './helpers/store.ts'

/** Opens the app on a page of this size and waits for the plan. */
async function open(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
}

async function box(page: Page, testId: string) {
  const found = await page.getByTestId(testId).boundingBox()
  if (!found) throw new Error(`${testId} is not on the page`)
  return found
}

test.describe('default view', () => {
  test('shows the plan and the 3D view side by side on a wide page', async ({ page }) => {
    await open(page, 1400, 900)
    await expect(page.getByTestId('view-3d')).toBeVisible()
    const [plan, view3d] = [await box(page, 'plan-2d'), await box(page, 'view-3d')]
    expect(view3d.x).toBeGreaterThanOrEqual(plan.x + plan.width)
  })

  test('shows the plan alone when the properties panel leaves little room', async ({ page }) => {
    await open(page, 1150, 800)
    expect(await readUi(page, (s) => s.viewMode)).toBe('2d')
    await expect(page.getByTestId('view-3d')).toHaveCount(0)
  })

  test('stacks both views on a phone, without scrolling sideways', async ({ page }) => {
    await open(page, 375, 812)
    await expect(page.getByTestId('view-3d')).toBeVisible()
    const [plan, view3d] = [await box(page, 'plan-2d'), await box(page, 'view-3d')]
    expect(view3d.y).toBeGreaterThanOrEqual(plan.y + plan.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  })
})

test('keeps the toolbar of the selection inside a narrow plan', async ({ page }) => {
  await open(page, 320, 700)
  await expect.poll(() => konvaCount(page, '.furniture')).toBeGreaterThan(0)
  await page.getByTestId('plan-2d').scrollIntoViewIfNeeded()
  // The table of the demo scene.
  await clickWorld(page, 210, 210)
  const toolbar = page.getByRole('toolbar', { name: 'Furniture actions' })
  await expect(toolbar).toBeVisible()
  const plan = await box(page, 'plan-2d')
  for (const button of await toolbar.getByRole('button').all()) {
    const b = await button.boundingBox()
    expect(b && b.x >= plan.x && b.x + b.width <= plan.x + plan.width && b.y + b.height <= plan.y + plan.height).toBe(true)
  }
})

test('follows the system color scheme, on the page and on the plan', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page, 1150, 800)
  const colors = async () => ({
    text: await page.evaluate(() => getComputedStyle(document.body).color),
    floor: await konvaFill(page, '#room-floor'),
  })
  expect(await colors()).toEqual({ text: 'rgb(62, 47, 41)', floor: 'rgb(251, 235, 214)' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(colors).toEqual({ text: 'rgb(245, 235, 227)', floor: 'rgb(58, 47, 42)' })
})

test('centers the text of the plan again once its font is loaded', async ({ page }) => {
  // The plan is drawn before the font arrives, as on a slow connection.
  let release = () => {}
  const held = new Promise<void>((done) => {
    release = done
  })
  await page.route('**/*.woff2', async (route) => {
    await held
    await route.continue()
  })
  await page.setViewportSize({ width: 1150, height: 800 })
  await page.goto('/', { waitUntil: 'commit' })
  await expect.poll(() => konvaCount(page, '.furniture')).toBeGreaterThan(0)
  const widths = () => konvaTextWidths(page, '.room-dimension')
  const fallback = (await widths()).laidOut
  release()
  await expect.poll(async () => (await widths()).laidOut).not.toBe(fallback)
  const { laidOut, drawn } = await widths()
  expect(laidOut).toBeCloseTo(drawn, 3)
})

test('plays no transition or animation when the system asks for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 1150, 800)
  await page.getByRole('button', { name: 'New room' }).click()
  await expect(page.getByRole('dialog', { name: 'New room' })).toBeVisible()
  const moving = await page.evaluate(
    () =>
      [...document.querySelectorAll('*')].filter((el) => {
        const { animationName, transitionProperty } = getComputedStyle(el)
        return animationName !== 'none' || transitionProperty !== 'none'
      }).length,
  )
  expect(moving).toBe(0)
})

test('outlines the focused control and explains it to keyboard users', async ({ page }) => {
  await open(page, 1150, 800)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'New room' })).toBeFocused()
  // Undo and redo are disabled: the export button comes right after the two units.
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'cm', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  const button = page.getByRole('button', { name: 'Export / import' })
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS('outline-style', 'solid')
  await expect(button).toHaveCSS('outline-width', '3px')
  // By name: the tooltips of the controls before it may still be fading out.
  await expect(page.getByRole('tooltip', { name: 'Export or import the scene as JSON' })).toBeVisible()

  // Closed with the mouse, the dialog gives the focus back without reopening the tooltip.
  await button.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(button).toBeFocused()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
})
