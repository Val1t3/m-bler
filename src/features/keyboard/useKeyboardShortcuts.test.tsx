import { fireEvent, render, renderHook } from '@testing-library/react'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstances } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()

/** The table of the demo scene, 180 × 90 cm, centered at 210, 210. */
const table = () => {
  const found = selectInstances(useLayoutStore.getState()).find((i) => i.x === 210 && i.y === 210)
  if (!found) throw new Error('The demo scene has no table at 210, 210')
  return found
}
const instance = (id: string) => selectInstances(useLayoutStore.getState()).find((i) => i.id === id)
const key = (k: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document, { key: k, ...init })

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
  renderHook(() => useKeyboardShortcuts())
})

describe('useKeyboardShortcuts', () => {
  it('nudges the selection by 1 cm, or by a grid square with Shift', () => {
    const { id } = table()
    useUiStore.getState().select({ kind: 'furniture', id })
    key('ArrowRight')
    key('ArrowUp', { shiftKey: true })
    expect(instance(id)).toMatchObject({ x: 211, y: 200 })
  })

  it('nudges by half an inch with imperial units, without drifting', () => {
    const { id } = table()
    useUiStore.getState().setUnits('imperial')
    useUiStore.getState().select({ kind: 'furniture', id })
    // 210 cm is shown as 82 3/4 inches; twenty half inches further is 92 3/4.
    for (let k = 0; k < 20; k++) key('ArrowRight')
    expect(instance(id)).toMatchObject({ x: 235.6, y: 210 })
    // One grid square of 3 inches: 89 3/4.
    key('ArrowLeft', { shiftKey: true })
    expect(instance(id)?.x).toBe(228)
  })

  it('rotates, duplicates and removes the selection', () => {
    const { id } = table()
    useUiStore.getState().select({ kind: 'furniture', id })
    key('R', { shiftKey: true })
    key(',')
    expect(instance(id)?.rotation).toBe(75)
    key('d', { ctrlKey: true })
    const copy = useUiStore.getState().selection
    expect(copy).toMatchObject({ kind: 'furniture' })
    expect(copy?.id).not.toBe(id)
    key('Delete')
    expect(instance(copy?.id ?? '')).toBeUndefined()
    expect(useUiStore.getState().selection).toBeNull()
  })

  it('undoes and redoes, one key press at a time', () => {
    const { id } = table()
    useUiStore.getState().select({ kind: 'furniture', id })
    key('ArrowRight')
    key('ArrowRight')
    key('z', { ctrlKey: true })
    expect(instance(id)?.x).toBe(211)
    key('z', { ctrlKey: true, shiftKey: true })
    expect(instance(id)?.x).toBe(212)
  })

  it('cancels a catalog drag, goes back to the select tool, then clears the selection, with Escape', () => {
    const { id } = table()
    useUiStore.setState({ tool: 'wall', selection: { kind: 'furniture', id } })
    useUiStore.getState().startCatalogDrag({ template: 0 })
    key('Escape')
    expect(useUiStore.getState()).toMatchObject({ catalogDrag: null, tool: 'wall', selection: { id } })
    key('Escape')
    expect(useUiStore.getState()).toMatchObject({ tool: 'select', selection: { id } })
    key('Escape')
    expect(useUiStore.getState().selection).toBeNull()
  })

  it('leaves the keys typed in a form field alone', () => {
    const { id } = table()
    useUiStore.getState().select({ kind: 'furniture', id })
    const { getByRole } = render(<input aria-label="Name" />)
    fireEvent.keyDown(getByRole('textbox'), { key: 'Delete' })
    expect(instance(id)).toBeDefined()
  })

  it('moves, duplicates and deletes the selected wall', () => {
    const id = useLayoutStore.getState().addWall('full', [100, 100], [200, 100]) ?? ''
    const walls = () => useLayoutStore.getState().scene.room.walls
    useUiStore.getState().select({ kind: 'wall', id })
    key('ArrowRight')
    key('ArrowDown', { shiftKey: true })
    expect(walls()[0]).toMatchObject({ a: [101, 110], b: [201, 110] })
    key('d', { ctrlKey: true })
    expect(walls()).toHaveLength(2)
    expect(useUiStore.getState().selection).toEqual({ kind: 'wall', id: walls()[1].id })
    key('Delete')
    expect(walls().map((w) => w.id)).toEqual([id])
    expect(useUiStore.getState().selection).toBeNull()
  })

  it('slides the selected window the way the arrow points, duplicates and deletes it', () => {
    // The bottom wall of the demo room runs from right to left.
    const id = useLayoutStore.getState().addOpening('e2', 200) ?? ''
    const openings = () => useLayoutStore.getState().scene.room.openings
    useUiStore.getState().select({ kind: 'opening', id })
    key('ArrowRight')
    key('ArrowLeft', { shiftKey: true })
    key('ArrowUp')
    expect(openings()[0].position).toBe(209)
    key('d', { ctrlKey: true })
    expect(openings()).toHaveLength(2)
    expect(useUiStore.getState().selection).toEqual({ kind: 'opening', id: openings()[1].id })
    key('Delete')
    expect(openings().map((o) => o.id)).toEqual([id])
    expect(useUiStore.getState().selection).toBeNull()
  })

  it('says that a wall is full when the window cannot be duplicated', () => {
    const id = useLayoutStore.getState().addOpening('e0', 200) ?? ''
    useLayoutStore.getState().updateOpening(id, { width: 400 })
    useUiStore.getState().select({ kind: 'opening', id })
    key('d', { ctrlKey: true })
    expect(useLayoutStore.getState().scene.room.openings).toHaveLength(1)
    expect(useUiStore.getState().flash?.message).toMatch(/no free space on this wall/)
  })
})
