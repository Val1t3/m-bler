import { expect, test, type Page } from '@playwright/test'
import { dragBetween } from './helpers/konva.ts'
import { callLayout, readUi } from './helpers/store.ts'

const canvas3d = (page: Page) => page.getByTestId('view-3d').locator('canvas')
const show = (page: Page, mode: '2D Plan' | '2D + 3D' | '3D View') => page.getByRole('button', { name: mode }).click()
const selection = (page: Page) => readUi(page, (s) => s.selection)

/** A point of the 3D view, as fractions of its width and height. */
async function pointIn3d(page: Page, fx: number, fy: number): Promise<{ x: number; y: number }> {
  // The canvas takes the size of its container a moment after it mounts: measure the container.
  const box = await page.getByTestId('view-3d').boundingBox()
  if (!box) throw new Error('The 3D view is not visible')
  return { x: box.x + box.width * fx, y: box.y + box.height * fy }
}

/**
 * Leaves a single bed in the middle of an empty room: the default camera aims at the middle
 * of the room, so the bed is at the center of the 3D view.
 */
async function placeBedInCenter(page: Page): Promise<string> {
  expect(await callLayout(page, 'createRoom', { name: 'Test', length: 400, width: 400, height: 250 }, { clearFurniture: true })).toBeUndefined()
  // Placed in the middle of the room by default.
  return (await callLayout(page, 'placeFurniture', { template: 0 })) as string
}

let problems: string[]

test.beforeEach(async ({ page }) => {
  problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
})

test.afterEach(() => {
  expect(problems).toEqual([])
})

test('shows the plan, the 3D view, or both side by side', async ({ page }) => {
  const plan = page.getByTestId('plan-2d')
  await expect(plan).toBeVisible()
  await expect(canvas3d(page)).toHaveCount(0)

  await show(page, '2D + 3D')
  await expect(canvas3d(page)).toBeVisible()
  const left = await plan.boundingBox()
  const right = await page.getByTestId('view-3d').boundingBox()
  expect(left && right && left.width > 100 && right.x >= left.x + left.width).toBe(true)

  await show(page, '3D View')
  await expect(canvas3d(page)).toBeVisible()
  await expect(plan).toHaveCount(0)

  await show(page, '2D Plan')
  await expect(plan).toBeVisible()
  await expect(canvas3d(page)).toHaveCount(0)
})

test('selects a piece of furniture with a click, and clears the selection beside it', async ({ page }) => {
  const id = await placeBedInCenter(page)
  await show(page, '3D View')
  await expect(canvas3d(page)).toBeVisible()
  const center = await pointIn3d(page, 0.5, 0.5)
  const corner = await pointIn3d(page, 0.03, 0.05)

  // The scene mounts just after the canvas: click until it answers.
  await expect(async () => {
    await page.mouse.click(center.x, center.y)
    expect(await selection(page)).toEqual({ kind: 'furniture', id })
  }).toPass()

  // Turning the camera is not a click: the selection stays.
  await dragBetween(page, corner, { x: corner.x + 60, y: corner.y + 20 })
  expect(await selection(page)).toEqual({ kind: 'furniture', id })

  await page.mouse.click(corner.x, corner.y)
  expect(await selection(page)).toBeNull()

  // Nor is a drag that starts on the furniture.
  await dragBetween(page, center, { x: center.x + 60, y: center.y })
  expect(await selection(page)).toBeNull()
})

test('pans with Shift, and Recenter brings the room back', async ({ page }) => {
  const id = await placeBedInCenter(page)
  await show(page, '3D View')
  await expect(canvas3d(page)).toBeVisible()
  const center = await pointIn3d(page, 0.5, 0.5)
  const clickCenter = async () => {
    await page.mouse.click(center.x, center.y)
    return selection(page)
  }
  await expect(async () => expect(await clickCenter()).toEqual({ kind: 'furniture', id })).toPass()

  await page.keyboard.down('Shift')
  await dragBetween(page, center, { x: center.x + 350, y: center.y })
  await page.keyboard.up('Shift')
  expect(await clickCenter()).toBeNull()

  await page.getByRole('button', { name: 'Recenter' }).click()
  expect(await clickCenter()).toEqual({ kind: 'furniture', id })
})

test('says so when WebGL is not available', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(getContext, this, [type, ...rest])
    } as typeof getContext
  })
  await page.reload()
  await show(page, '3D View')
  await expect(page.getByText('The 3D view needs WebGL')).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Catalog' })).toBeVisible()
})
