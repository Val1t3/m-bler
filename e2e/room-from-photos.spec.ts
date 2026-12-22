import { expect, test, type Page } from '@playwright/test'
import { konvaCount } from './helpers/konva.ts'
import { readLayout } from './helpers/store.ts'

/*
 * The relay is replaced by fixed answers, except in the last test, whose requests are refused before
 * they reach Claude: these tests never call it. The photo is a real
 * image, since the browser decodes it and converts it to JPEG.
 */

interface Scene {
  room: { name: string; outline: number[][]; openings: { type: string; host: string; position: number; width: number }[] }
  models: { name: string; size: number[] }[]
  layouts: { instances: { x: number; y: number; rotation: number }[] }[]
}

const scene = (page: Page) => readLayout(page, (s) => s.scene as Scene)

const analysis = {
  orientation: 'The window is on the top wall.',
  items: [
    { key: 'desk', kind: 'furniture', name: 'Desk', description: 'Wooden desk', location: 'Against the top wall' },
    { key: 'door', kind: 'door', name: 'Door', description: 'White door', location: 'Left wall' },
  ],
  measurements: [{ itemKey: 'desk', dimension: 'width', hint: 'Along the wall, from edge to edge.' }],
}
const generated = {
  furniture: [
    { key: 'desk', name: 'Desk', category: 'table', shape: 'box', width: 120, depth: 60, height: 75, color: '#aa8855', placements: [{ x: 250, y: 30, rotation: 0 }] },
    {
      key: 'chair',
      name: 'Chair',
      category: 'seating',
      shape: 'box',
      width: 45,
      depth: 50,
      height: 90,
      color: '#333333',
      placements: [
        { x: 250, y: 90, rotation: 180 },
        { x: 400, y: 200, rotation: 90 },
      ],
    },
  ],
  windows: [],
  doors: [{ key: 'door', wall: 'left', offset: 100, width: 83, height: 204, hinge: 'near', opensInward: true }],
  walls: [],
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('plan-2d').locator('canvas').first()).toBeVisible()
})

/** Opens "From photos" and adds a screenshot of the page as a photo. */
async function openWithPhoto(page: Page) {
  const buffer = await page.screenshot()
  await page.getByRole('button', { name: 'New room' }).click()
  const dialog = page.getByRole('dialog', { name: 'New room' })
  await dialog.getByRole('button', { name: 'From photos' }).click()
  await dialog.getByLabel('Photos', { exact: true }).setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer })
  await expect(dialog.getByRole('img', { name: 'room.png' })).toBeVisible()
  return dialog
}

test('builds a room from photos and measurements, in one undo step', async ({ page }) => {
  const bodies: { photos: { mediaType: string; data: string }[]; measurements?: unknown }[] = []
  await page.route('**/api/room-from-photos/*', (route) => {
    bodies.push(route.request().postDataJSON())
    return route.fulfill({ json: route.request().url().endsWith('/analyze') ? analysis : generated })
  })
  const dialog = await openWithPhoto(page)
  await dialog.getByLabel('Name').fill('Office')
  await dialog.getByLabel('Length (cm)').fill('500')
  await dialog.getByRole('button', { name: 'Analyze the photos' }).click()
  await dialog.getByLabel('Desk — width (cm)').fill('140')
  await dialog.getByRole('button', { name: 'Generate the room' }).click()
  await expect(dialog).toBeHidden()

  // A JPEG in base64 starts with these characters.
  expect(bodies[0].photos).toMatchObject([{ mediaType: 'image/jpeg', data: expect.stringMatching(/^\/9j\//) }])
  expect(bodies[1].measurements).toEqual([{ itemKey: 'desk', dimension: 'width', value: 140 }])

  const { room, models, layouts } = await scene(page)
  expect(room.name).toBe('Office')
  expect(room.outline[2]).toEqual([500, 360])
  // 100 cm from the top end of the left wall, which starts from the bottom.
  expect(room.openings).toMatchObject([{ type: 'door', host: 'e3', position: 260, width: 83 }])
  expect(models).toMatchObject([{ name: 'Desk', size: [140, 60, 75] }, { name: 'Chair' }])
  expect(layouts[0].instances).toMatchObject([{ x: 250, y: 30 }, { x: 250, y: 90, rotation: 180 }, { x: 400, y: 200, rotation: 90 }])
  await expect.poll(() => konvaCount(page, '.furniture')).toBe(3)
  await expect(page.getByRole('contentinfo', { name: 'Status' })).toContainText('3 pieces placed from your photos')

  await page.getByRole('button', { name: 'Undo' }).click()
  expect((await scene(page)).room.name).toBe('Living room')
})

test('shows a failure, and stops a call without losing the photos', async ({ page }) => {
  let calls = 0
  await page.route('**/api/room-from-photos/*', (route) => {
    calls += 1
    // The second call is left without an answer.
    return calls === 1 ? route.fulfill({ status: 502, json: { error: 'Claude is not signed in on this computer.' } }) : undefined
  })
  const dialog = await openWithPhoto(page)
  await dialog.getByRole('button', { name: 'Analyze the photos' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Claude is not signed in on this computer.')

  const aborted = page.waitForEvent('requestfailed')
  await dialog.getByRole('button', { name: 'Analyze the photos' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Claude is looking at your photos…')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await aborted
  await expect(dialog.getByRole('img', { name: 'room.png' })).toBeVisible()
  // A click beside the dialog keeps it, Escape closes it.
  await page.mouse.click(5, 5)
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'New room' })).toBeFocused()
  expect((await scene(page)).room.name).toBe('Living room')
})

test('mounts the relay on the local server, for its own page only', async ({ request, baseURL }) => {
  const analyze = (headers: Record<string, string>) => request.post('/api/room-from-photos/analyze', { headers, data: {} })
  expect((await analyze({ Origin: baseURL ?? '' })).status()).toBe(400)
  expect((await analyze({ Origin: 'https://example.com' })).status()).toBe(403)
})
