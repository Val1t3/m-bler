import '@testing-library/jest-dom/vitest'

// Radix measures some controls (the checkbox) with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
