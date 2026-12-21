import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'

/**
 * Stores exposed on `window.__MBLER__` in development only, so Playwright can
 * read and set the state behind the Konva and WebGL canvases (see e2e/helpers).
 */
const testHooks = { layout: useLayoutStore, ui: useUiStore }

export type TestHooks = typeof testHooks

declare global {
  interface Window {
    __MBLER__?: TestHooks
  }
}

export function installTestHooks(): void {
  window.__MBLER__ = testHooks
}
