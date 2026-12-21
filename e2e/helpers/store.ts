import type { Page } from '@playwright/test'

/**
 * Store state as seen from the tests. The app's types are not shared with the
 * e2e project (different tsconfig), so the state is read as plain data.
 */
type StoreState = Record<string, unknown>

/**
 * Runs `pick` in the page against the layout store exposed on `window.__MBLER__`
 * (dev server only). `pick` is serialized: it must not use outer variables.
 */
export async function readLayout<T>(page: Page, pick: (state: StoreState) => T): Promise<T> {
  return readStore(page, 'layout', pick)
}

/** Same as readLayout, against the UI store (selection, tool, view mode, grid size…). */
export async function readUi<T>(page: Page, pick: (state: StoreState) => T): Promise<T> {
  return readStore(page, 'ui', pick)
}

/** main.tsx installs the hooks after an async import: wait for them, e.g. right after a reload. */
function hooksReady(page: Page): Promise<unknown> {
  return page.waitForFunction('window.__MBLER__ !== undefined')
}

async function readStore<T>(page: Page, store: 'layout' | 'ui', pick: (state: StoreState) => T): Promise<T> {
  await hooksReady(page)
  return page.evaluate(`(${pick.toString()})(window.__MBLER__.${store}.getState())`) as Promise<T>
}

/** Calls a layout store action by name, with JSON-serializable arguments, and returns its result. */
export async function callLayout(page: Page, action: string, ...args: unknown[]): Promise<unknown> {
  await hooksReady(page)
  return page.evaluate(`window.__MBLER__.layout.getState()[${JSON.stringify(action)}](...${JSON.stringify(args)})`)
}
