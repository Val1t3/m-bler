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

/** Number of Konva nodes matching a selector on the first stage (0 when none). */
export async function konvaCount(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]?.find(sel).length ?? 0, selector)
}

/** Center of a Konva node in page coordinates. */
export async function konvaCenter(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const b = await konvaBox(page, selector)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

/** Page coordinates of a world point (cm) of the plan, through the stage's viewport transform. */
export async function worldToPage(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([wx, wy]) => {
      const stage = (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]
      if (!stage) throw new Error('No Konva stage on the page')
      const p = stage.getAbsoluteTransform().point({ x: wx, y: wy })
      const origin = stage.container().getBoundingClientRect()
      return { x: origin.left + p.x, y: origin.top + p.y }
    },
    [x, y],
  )
}

/** World point (cm) of the plan under a page point, through the inverse of the stage's viewport transform. */
export async function pageToWorld(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([px, py]) => {
      const stage = (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]
      if (!stage) throw new Error('No Konva stage on the page')
      const origin = stage.container().getBoundingClientRect()
      return stage.getAbsoluteTransform().copy().invert().point({ x: px - origin.left, y: py - origin.top })
    },
    [x, y],
  )
}

/** Clicks the plan at a world point (cm). */
export async function clickWorld(page: Page, x: number, y: number): Promise<void> {
  const p = await worldToPage(page, x, y)
  await page.mouse.click(p.x, p.y)
}

/** Screen pixels per centimeter on the plan. */
export async function planScale(page: Page): Promise<number> {
  return page.evaluate(() => {
    const stage = (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]
    if (!stage) throw new Error('No Konva stage on the page')
    return stage.scaleX()
  })
}

/** Fill color of the body (first child) of a Konva group, e.g. `#furniture:<id>`. */
export async function konvaBodyFill(page: Page, selector: string): Promise<string> {
  return page.evaluate((sel) => {
    const node = (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]?.findOne(sel)
    const body = node?.getChildren?.()[0]
    if (!body) throw new Error(`No Konva group with children matches ${sel}`)
    return body.fill()
  }, selector)
}

/** Fill color of a single Konva node. */
export async function konvaFill(page: Page, selector: string): Promise<string> {
  return page.evaluate((sel) => {
    const node = (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]?.findOne(sel)
    if (!node?.fill) throw new Error(`No Konva shape matches ${sel}`)
    return node.fill()
  }, selector)
}

/** Content of a Konva text. */
export async function konvaText(page: Page, selector: string): Promise<string> {
  return page.evaluate((sel) => {
    const node = (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]?.findOne(sel)
    if (!node?.text) throw new Error(`No Konva text matches ${sel}`)
    return node.text()
  }, selector)
}

/** Width of a Konva text as it was laid out, and as the font loaded now draws it. */
export async function konvaTextWidths(page: Page, selector: string): Promise<{ laidOut: number; drawn: number }> {
  return page.evaluate((sel) => {
    const node = (window as unknown as { Konva?: KonvaGlobal }).Konva?.stages[0]?.findOne(sel)
    if (!node?.text || !node.getTextWidth || !node.measureSize) throw new Error(`No Konva text matches ${sel}`)
    return { laidOut: node.getTextWidth(), drawn: node.measureSize(node.text()).width }
  }, selector)
}

/** Drags with the mouse between two page points, with intermediate moves so the plan sees a drag. */
export async function dragBetween(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  modifiers: ('Alt' | 'Shift')[] = [],
): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (const key of modifiers) await page.keyboard.down(key)
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 })
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
  for (const key of modifiers) await page.keyboard.up(key)
}

// Minimal shape of the Konva global used above; the real types are not loaded in the page context.
interface KonvaGlobal {
  stages: Array<{
    findOne: (selector: string) => KonvaNode | undefined
    find: (selector: string) => KonvaNode[]
    container: () => HTMLElement
    scaleX: () => number
    getAbsoluteTransform: () => KonvaTransform
  }>
}

interface KonvaTransform {
  point: (p: { x: number; y: number }) => { x: number; y: number }
  copy: () => KonvaTransform
  invert: () => KonvaTransform
}

interface KonvaNode {
  getClientRect: () => Box
  getChildren?: () => { fill: () => string }[]
  /** Shapes only. */
  fill?: () => string
  /** Texts only. */
  text?: () => string
  getTextWidth?: () => number
  measureSize?: (text: string) => { width: number }
}
