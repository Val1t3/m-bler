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
  return page.evaluate(`(${pick.toString()})(window.__MBLER__.layout.getState())`) as Promise<T>
}
