import { useEffect } from 'react'

/** Frees the GPU memory of a geometry or texture built with `useMemo`, once it is replaced or unmounted. */
export function useDisposable(resource: { dispose: () => void }): void {
  useEffect(() => () => resource.dispose(), [resource])
}
