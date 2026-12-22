import { resolveShortcut, type KeyPress } from './keymap'

const press = (key: string, modifiers: Partial<KeyPress> = {}): KeyPress => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...modifiers,
})

const selected = { selected: 'furniture' } as const
const nothing = {}

describe('resolveShortcut', () => {
  it.each([
    [press('z', { ctrlKey: true }), { type: 'undo' }],
    [press('z', { metaKey: true }), { type: 'undo' }],
    [press('Z', { ctrlKey: true, shiftKey: true }), { type: 'redo' }],
    [press('y', { ctrlKey: true }), { type: 'redo' }],
    [press('Escape'), { type: 'escape' }],
  ])('undoes, redoes and escapes with or without a selection (%o)', (key, command) => {
    expect(resolveShortcut(key, nothing)).toEqual(command)
    expect(resolveShortcut(key, selected)).toEqual(command)
  })

  it.each([
    [press('d', { ctrlKey: true }), { type: 'duplicate' }],
    [press('Delete'), { type: 'remove' }],
    [press('Backspace'), { type: 'remove' }],
    [press(','), { type: 'rotate', degrees: -15 }],
    [press(';'), { type: 'rotate', degrees: 15 }],
    [press('r'), { type: 'rotate', degrees: 15 }],
    [press('R', { shiftKey: true }), { type: 'rotate', degrees: 90 }],
    [press('ArrowLeft'), { type: 'nudge', dx: -1, dy: 0, large: false }],
    [press('ArrowDown', { shiftKey: true }), { type: 'nudge', dx: 0, dy: 1, large: true }],
  ])('edits the selected furniture (%o)', (key, command) => {
    expect(resolveShortcut(key, selected)).toEqual(command)
  })

  it('leaves the editing keys to the browser when nothing is selected', () => {
    for (const key of [press('ArrowUp'), press('Delete'), press('r'), press('d', { ctrlKey: true })]) {
      expect(resolveShortcut(key, nothing)).toBeUndefined()
    }
  })

  it('ignores browser shortcuts and unbound keys', () => {
    expect(resolveShortcut(press('r', { ctrlKey: true }), selected)).toBeUndefined()
    expect(resolveShortcut(press('ArrowUp', { metaKey: true }), selected)).toBeUndefined()
    expect(resolveShortcut(press('x'), selected)).toBeUndefined()
  })

  it.each(['wall', 'opening'] as const)('moves, duplicates and removes the selected %s, but does not rotate it', (kind) => {
    const context = { selected: kind }
    expect(resolveShortcut(press('ArrowUp'), context)).toEqual({ type: 'nudge', dx: 0, dy: -1, large: false })
    expect(resolveShortcut(press('d', { metaKey: true }), context)).toEqual({ type: 'duplicate' })
    expect(resolveShortcut(press('Delete'), context)).toEqual({ type: 'remove' })
    expect(resolveShortcut(press('r'), context)).toBeUndefined()
    expect(resolveShortcut(press(','), context)).toBeUndefined()
  })
})
