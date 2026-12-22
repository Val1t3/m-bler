import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void): () => void {
  // jsdom has no font loading API.
  const fonts: FontFaceSet | undefined = document.fonts
  fonts?.addEventListener('loadingdone', onChange)
  return () => fonts?.removeEventListener('loadingdone', onChange)
}

/** Whether a font (CSS shorthand, e.g. `600 12px Nunito`) is loaded: a canvas does not redraw by itself once it is. */
export function useFontLoaded(font: string): boolean {
  return useSyncExternalStore(subscribe, () => document.fonts?.check(font) ?? true)
}
