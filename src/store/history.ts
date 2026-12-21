/** Undo steps kept; the oldest is dropped beyond that. */
export const HISTORY_LIMIT = 50

/** Snapshots before (`past`, oldest first) and after (`future`, next redo last) the present state. */
export interface History<T> {
  readonly past: readonly T[]
  readonly future: readonly T[]
}

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [] })

/** Saves `present` as an undo step. A new action makes the undone steps unreachable, so it clears `future`. */
export function record<T>(history: History<T>, present: T): History<T> {
  return { past: [...history.past, present].slice(-HISTORY_LIMIT), future: [] }
}

/** Steps back: the last snapshot becomes the present, and `present` can be redone. Undefined if there is nothing to undo. */
export function undo<T>(history: History<T>, present: T): { history: History<T>; present: T } | undefined {
  const previous = history.past.at(-1)
  if (previous === undefined) return undefined
  return { present: previous, history: { past: history.past.slice(0, -1), future: [...history.future, present] } }
}

/** Steps forward again after an undo. Undefined if there is nothing to redo. */
export function redo<T>(history: History<T>, present: T): { history: History<T>; present: T } | undefined {
  const next = history.future.at(-1)
  if (next === undefined) return undefined
  return { present: next, history: { past: [...history.past, present].slice(-HISTORY_LIMIT), future: history.future.slice(0, -1) } }
}
