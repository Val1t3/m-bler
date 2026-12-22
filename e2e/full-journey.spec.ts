import { expect, test, type Page } from '@playwright/test'
import { clickWorld, dragBetween, konvaCount, worldToPage } from './helpers/konva.ts'
import { readLayout } from './helpers/store.ts'

interface Scene {
  room: { name: string; walls: { a: number[]; b: number[] }[]; openings: { host: string; position: number }[] }
  models: { id: string; name: string }[]
  layouts: { instances: { modelId: string; x: number; y: number; rotation: number }[] }[]
}

const scene = (page: Page) => readLayout(page, (s) => s.scene as Scene)

/** Waits until Konva has drawn the nodes, and so knows what the pointer can hit. */
async function drawn(page: Page, selector: string, count: number) {
  await expect.poll(() => konvaCount(page, selector)).toBe(count)
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

test('lays out a new room from start to finish, with both views open', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('view-3d').locator('canvas')).toBeVisible()
  const tools = page.getByRole('group', { name: 'Tools' })
  const status = page.getByRole('contentinfo', { name: 'Status' })

  await test.step('create the room', async () => {
    await page.getByRole('button', { name: 'New room' }).click()
    const dialog = page.getByRole('dialog', { name: 'New room' })
    await dialog.getByRole('button', { name: 'Start from scratch' }).click()
    await dialog.getByLabel('Name').fill('Studio')
    await dialog.getByLabel('Length (cm)').fill('500')
    await dialog.getByLabel('Width (cm)').fill('400')
    await dialog.getByRole('button', { name: 'Create the room' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Studio')
    await drawn(page, '.furniture', 0)
  })

  await test.step('draw a wall and place a window', async () => {
    await tools.getByRole('button', { name: 'Wall', exact: true }).click()
    await dragBetween(page, await worldToPage(page, 300, 100), await worldToPage(page, 300, 300))
    await tools.getByRole('button', { name: 'Window' }).click()
    await clickWorld(page, 150, -4)
    await page.keyboard.press('Escape')
    await expect(tools.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'true')
    const { room } = await scene(page)
    expect(room.walls).toMatchObject([{ a: [300, 100], b: [300, 300] }])
    expect(room.openings).toMatchObject([{ host: 'e0', position: 150 }])
  })

  await test.step('drag an armchair from the catalog, move it and turn it', async () => {
    await page.getByRole('button', { name: 'Templates' }).click()
    const thumbnail = await page.getByRole('list', { name: 'Furniture' }).getByRole('button', { name: 'Armchair' }).boundingBox()
    if (!thumbnail) throw new Error('No armchair in the catalog')
    const from = { x: thumbnail.x + thumbnail.width / 2, y: thumbnail.y + thumbnail.height / 2 }
    await dragBetween(page, from, await worldToPage(page, 100, 200))
    await drawn(page, '.furniture', 1)
    await dragBetween(page, await worldToPage(page, 100, 200), await worldToPage(page, 150, 250))
    await page.getByRole('toolbar', { name: 'Furniture actions' }).getByRole('button', { name: 'Rotate right by 15°' }).click()
    expect((await scene(page)).layouts[0].instances).toMatchObject([{ x: 150, y: 250, rotation: 15 }])
    await expect(status).toContainText('1 piece placed')
    await expect(status).toContainText('0 in conflict')
  })

  await test.step('undo, redo, and find everything back after a reload', async () => {
    await page.getByRole('button', { name: 'Undo' }).click()
    expect((await scene(page)).layouts[0].instances[0].rotation).toBe(0)
    await page.getByRole('button', { name: 'Redo' }).click()
    const before = await scene(page)
    expect(before.layouts[0].instances[0].rotation).toBe(15)
    await page.reload()
    expect(await scene(page)).toEqual(before)
    await expect(status).toContainText('1 interior wall')
    await expect(status).toContainText('1 window')
  })

  expect(errors).toEqual([])
})
