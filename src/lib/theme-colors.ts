import { useEffect, useState } from 'react'

/** Names given to theme tokens (CSS custom properties of src/index.css), e.g. `{ wall: '--wall' }`. */
type Tokens = Readonly<Record<string, `--${string}`>>

/**
 * Resolves each token to a color a canvas understands. A custom property reads back as
 * written (`light-dark(…)`), so each token is applied to the `color` of a hidden probe,
 * whose computed value is a plain rgb() for the current color scheme.
 */
function readColors<T extends Tokens>(tokens: T): Record<keyof T, string> {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  document.body.append(probe)
  const read = (token: string) => {
    probe.style.color = `var(${token})`
    return getComputedStyle(probe).color
  }
  // Object.fromEntries types its keys as string; they are exactly the keys of `tokens`.
  const colors = Object.fromEntries(Object.entries(tokens).map(([key, token]) => [key, read(token)])) as Record<keyof T, string>
  probe.remove()
  return colors
}

/**
 * Theme colors for Konva and three.js, which cannot read CSS variables; updated when the
 * color scheme changes. `tokens` must be a constant defined outside the component.
 */
export function useThemeColors<T extends Tokens>(tokens: T): Record<keyof T, string> {
  // The app only renders in the browser, where the stylesheet is loaded before React mounts.
  const [colors, setColors] = useState(() => readColors(tokens))
  useEffect(() => {
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => setColors(readColors(tokens))
    scheme.addEventListener('change', update)
    return () => scheme.removeEventListener('change', update)
  }, [tokens])
  return colors
}
