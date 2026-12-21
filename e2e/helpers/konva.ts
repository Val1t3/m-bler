import type { Page } from '@playwright/test'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Page coordinates of a Konva node, found with a Konva selector (`#id` or `.name`)
 * on the first stage. Konva registers itself on `window.Konva` in the browser.
 */
export async function konvaBox(page: Page, selector: string): Promise<Box> {
  const box = await page.evaluate((sel) => {
    const Konva = (window as unknown as { Konva?: KonvaGlobal }).Konva
    const stage = Konva?.stages[0]
    if (!stage) throw new Error('No Konva stage on the page')
    const node = stage.findOne(sel)
    if (!node) throw new Error(`No Konva node matches ${sel}`)
    const rect = node.getClientRect()
    const origin = stage.container().getBoundingClientRect()
    return { x: origin.left + rect.x, y: origin.top + rect.y, width: rect.width, height: rect.height }
  }, selector)
  return box
}

/** Center of a Konva node in page coordinates. */
export async function konvaCenter(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const b = await konvaBox(page, selector)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

/** Drags a Konva node by an offset in screen pixels, with intermediate moves so drag handlers fire. */
export async function dragKonvaNode(page: Page, selector: string, dx: number, dy: number): Promise<void> {
  const from = await konvaCenter(page, selector)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 5 })
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 })
  await page.mouse.up()
}

// Minimal shape of the Konva global used above; the real types are not loaded in the page context.
interface KonvaGlobal {
  stages: Array<{
    findOne: (selector: string) => { getClientRect: () => Box } | undefined
    container: () => HTMLElement
  }>
}
