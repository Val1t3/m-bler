import { useEffect, useState } from 'react'

/** Theme tokens of src/index.css that the plan draws with. */
const TOKENS = {
  wall: '--wall',
  floor: '--floor',
  grid: '--grid',
  gridMajor: '--grid-major',
  primary: '--primary',
  destructive: '--destructive',
  warn: '--warn',
  muted: '--muted-foreground',
  foreground: '--foreground',
  background: '--background',
  furnitureOutline: '--furniture-outline',
  furnitureFront: '--furniture-front',
  furnitureLabel: '--furniture-label',
  furnitureLabelHalo: '--furniture-label-halo',
  conflictOutline: '--conflict-outline',
} as const

export type PlanColors = Record<keyof typeof TOKENS, string>

/**
 * Resolves each token to a color the canvas understands. A custom property reads back as
 * written (`light-dark(…)`), so each token is applied to the `color` of a hidden probe,
 * whose computed value is a plain rgb() for the current color scheme.
 */
function readColors(): PlanColors {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  document.body.append(probe)
  const read = (token: string) => {
    probe.style.color = `var(${token})`
    return getComputedStyle(probe).color
  }
  // Object.fromEntries types its keys as string; they are exactly the keys of TOKENS.
  const colors = Object.fromEntries(Object.entries(TOKENS).map(([key, token]) => [key, read(token)])) as PlanColors
  probe.remove()
  return colors
}

/** Theme colors for Konva, which cannot read CSS variables; updated when the color scheme changes. */
export function usePlanColors(): PlanColors {
  // The app only renders in the browser, where the stylesheet is loaded before React mounts.
  const [colors, setColors] = useState(readColors)
  useEffect(() => {
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => setColors(readColors())
    scheme.addEventListener('change', update)
    return () => scheme.removeEventListener('change', update)
  }, [])
  return colors
}
