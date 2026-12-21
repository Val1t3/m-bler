/** What a key press asks for. Rotations are in degrees, nudges in steps (1 cm, or a grid square when `large`). */
export type Command =
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'escape' }
  | { type: 'duplicate' }
  | { type: 'remove' }
  | { type: 'rotate'; degrees: number }
  | { type: 'nudge'; dx: number; dy: number; large: boolean }

/** The parts of a KeyboardEvent the keymap reads. */
export interface KeyPress {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export interface KeyContext {
  /** True when a piece of furniture is selected: the editing keys act on it. */
  furnitureSelected: boolean
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** Small rotation steps, in degrees: `,` and `;` sit side by side on most layouts. */
const ROTATIONS: Record<string, number> = { ',': -15, ';': 15 }

/**
 * The shortcuts of the plan, as a pure function: Ctrl (or ⌘) + Z / Shift + Z / Y to undo and
 * redo, Escape, and for the selected furniture: arrows to nudge (a grid square with Shift),
 * `,` `;` R to rotate by 15° (Shift + R: 90°), Ctrl + D to duplicate, Delete to remove.
 * Undefined when the key does nothing, so the browser keeps its default behavior.
 */
export function resolveShortcut(press: KeyPress, { furnitureSelected }: KeyContext): Command | undefined {
  const { key, shiftKey } = press
  const command = press.ctrlKey || press.metaKey
  const letter = key.toLowerCase()
  if (command && letter === 'z') return shiftKey ? { type: 'redo' } : { type: 'undo' }
  if (command && letter === 'y') return { type: 'redo' }
  if (key === 'Escape') return { type: 'escape' }
  if (!furnitureSelected) return undefined
  if (command && letter === 'd') return { type: 'duplicate' }
  if (command) return undefined
  if (key === 'Delete' || key === 'Backspace') return { type: 'remove' }
  if (key in ROTATIONS) return { type: 'rotate', degrees: ROTATIONS[key] }
  if (letter === 'r') return { type: 'rotate', degrees: shiftKey ? 90 : 15 }
  const arrow = ARROWS[key]
  if (arrow) return { type: 'nudge', dx: arrow[0], dy: arrow[1], large: shiftKey }
  return undefined
}
