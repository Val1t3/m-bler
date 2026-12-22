const SHORTCUTS: readonly [keys: string, action: string][] = [
  ['Arrows', 'move by 1 cm (Shift: one grid square)'],
  [', and ;', 'rotate the furniture by 15° (R too, Shift+R: 90°)'],
  ['Ctrl+D', 'duplicate'],
  ['Delete', 'remove from the room'],
  ['Ctrl+Z', 'undo (Ctrl+Shift+Z: redo)'],
  ['Escape', 'back to the select tool, then deselect'],
  ['Alt', 'move or draw without snapping'],
  ['Shift', 'draw a wall at 45° angles'],
]

/** The keyboard shortcuts of the plan, as listed in the room inspector. */
export function ShortcutList() {
  return (
    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1.5 text-[13px]">
      {SHORTCUTS.map(([keys, action]) => (
        <div key={keys} className="contents">
          <dt className="self-start justify-self-start rounded-lg bg-secondary px-2 font-extrabold">{keys}</dt>
          <dd className="m-0 text-muted-foreground">{action}</dd>
        </div>
      ))}
    </dl>
  )
}
