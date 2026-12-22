import { expect, test, type Page } from '@playwright/test'
import { clickWorld, dragBetween, konvaBodyFill, konvaCenter, konvaCount, worldToPage } from './helpers/konva.ts'
import { callLayout, readLayout, readUi } from './helpers/store.ts'

interface PlacedDoor {
  id: string
  type: string
  host: string
  position: number
  width: number
  hinge: string
  swing: string
}

const openings = (page: Page) => readLayout(page, (s) => (s.scene as { room: { openings: PlacedDoor[] } }).room.openings)
const pastSteps = (page: Page) => readLayout(page, (s) => (s.history as { past: unknown[] }).past.length)
const selection = (page: Page) => readUi(page, (s) => s.selection)
const pickTool = (page: Page, name: string) => page.getByRole('group', { name: 'Tools' }).getByRole('button', { name, exact: true }).click()

/** Waits until Konva has drawn the scene, and so knows what the pointer can hit. */
async function drawn(page: Page, selector: string) {
  await expect.poll(() => konvaCount(page, selector)).toBe(1)
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
  // An empty room, so that nothing is in the way.
  expect(await callLayout(page, 'createRoom', { name: 'Test', length: 400, width: 400, height: 250 }, { clearFurniture: true })).toBeUndefined()
})

test('previews a door, places it in a wall, then flips its hinges and its side', async ({ page }) => {
  await pickTool(page, 'Door')
  const wall = await worldToPage(page, 200, 4)
  await page.mouse.move(wall.x, wall.y)
  await expect.poll(() => konvaCount(page, '#opening-ghost')).toBe(1)
  await clickWorld(page, 200, 4)
  const [door] = await openings(page)
  expect(door).toMatchObject({ type: 'door', host: 'e0', width: 83, hinge: 'start', swing: 'right' })
  expect(await selection(page)).toEqual({ kind: 'opening', id: door.id })
  await expect(page.getByRole('heading', { name: 'Door', exact: true })).toBeVisible()

  const toolbar = page.getByRole('toolbar', { name: 'Door actions' })
  await toolbar.getByRole('button', { name: 'Flip hinges' }).click()
  await toolbar.getByRole('button', { name: 'Flip side' }).click()
  expect((await openings(page))[0]).toMatchObject({ hinge: 'end', swing: 'left' })

  // Away from the walls, a click only explains what to do.
  await clickWorld(page, 200, 300)
  expect(await openings(page)).toHaveLength(1)
  await expect(page.getByRole('status')).toContainText('to place a door')
})

test('slides a door by its open leaf, then pulls one of its ends, one undo step each', async ({ page }) => {
  const id = (await callLayout(page, 'addOpening', 'e0', 200, { type: 'door' })) as string
  await drawn(page, `#opening:${id}`)
  const steps = await pastSteps(page)
  // The leaf stands at the start of the door, 158.5 cm from the start of the wall.
  await dragBetween(page, await worldToPage(page, 158.5, 50), await worldToPage(page, 100, 60))
  expect((await openings(page))[0]).toMatchObject({ position: 141.5, width: 83 })
  expect(await selection(page)).toEqual({ kind: 'opening', id })

  await drawn(page, '.handle:opening-end')
  await dragBetween(page, await konvaCenter(page, '.handle:opening-end'), await worldToPage(page, 201, -6))
  expect((await openings(page))[0]).toMatchObject({ position: 150, width: 100 })
  expect(await pastSteps(page)).toBe(steps + 2)
})

test('draws the furniture that blocks a door in red, but leaves it there', async ({ page }) => {
  const id = (await callLayout(page, 'placeFurniture', { template: 5 }, { x: 200, y: 40 })) as string
  await drawn(page, `#furniture:${id}`)
  const color = await konvaBodyFill(page, `#furniture:${id}`)
  const door = (await callLayout(page, 'addOpening', 'e0', 200, { type: 'door' })) as string
  await expect.poll(() => konvaBodyFill(page, `#furniture:${id}`)).not.toBe(color)
  await clickWorld(page, 200, 40)
  await expect(page.getByText('Blocks a door: it cannot open fully.')).toBeVisible()
  await callLayout(page, 'updateOpening', door, { swing: 'left' })
  await expect.poll(() => konvaBodyFill(page, `#furniture:${id}`)).toBe(color)
})

test('stands a door in its wall in 3D, where a click selects it', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  // Through the middle of the room, where the default camera aims.
  const wall = (await callLayout(page, 'addWall', 'full', [100, 200], [300, 200])) as string
  const id = (await callLayout(page, 'addOpening', wall, 100, { type: 'door' })) as string
  // This one is in the way of the camera, but its wall is cut down: it must let the click through.
  await callLayout(page, 'addOpening', 'e2', 57, { type: 'door' })
  await page.getByRole('button', { name: '3D View' }).click()
  const view = page.getByTestId('view-3d')
  await expect(view.locator('canvas')).toBeVisible()
  await expect(async () => {
    const box = await view.boundingBox()
    if (!box) throw new Error('The 3D view is not visible')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    expect(await selection(page)).toEqual({ kind: 'opening', id })
  }).toPass()
  expect(problems).toEqual([])
})
