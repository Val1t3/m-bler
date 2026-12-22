import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TEMPLATES } from '@/domain/catalog'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstances } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { CatalogTray } from './CatalogTray'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
})

const list = () => screen.getByRole('list', { name: 'Furniture' })
// The thumbnails' names; the edit buttons next to them have none.
const itemNames = () => within(list()).queryAllByRole('button').flatMap((b) => b.querySelector('span')?.textContent ?? [])
const instances = () => selectInstances(useLayoutStore.getState())

describe('CatalogTray', () => {
  it('shows the furniture of the scene with the number placed', () => {
    render(<CatalogTray />)
    expect(itemNames()).toEqual(['3-seat sofa', 'Table for 6', 'Round coffee table', 'Chest of drawers', 'Corner sofa'])
    const sofa = within(list()).getByRole('button', { name: /3-seat sofa/ })
    expect(sofa).toHaveTextContent('210 × 92 × 80 cm')
    expect(sofa).toHaveTextContent('×1')
  })

  it('updates the count when a piece is placed', () => {
    render(<CatalogTray />)
    const sofaId = useLayoutStore.getState().scene.models[0].id
    act(() => {
      useLayoutStore.getState().placeFurniture({ modelId: sofaId })
    })
    expect(within(list()).getByRole('button', { name: /3-seat sofa/ })).toHaveTextContent('×2')
  })

  it('switches to the templates', async () => {
    render(<CatalogTray />)
    await userEvent.click(screen.getByRole('button', { name: 'Templates' }))
    expect(screen.getByRole('button', { name: 'Templates' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'My furniture' })).toHaveAttribute('aria-pressed', 'false')
    expect(itemNames()).toHaveLength(TEMPLATES.length)
    expect(within(list()).queryAllByTitle('Pieces placed in the room')).toHaveLength(0)
  })

  it('searches and filters by category', async () => {
    useUiStore.getState().setCatalogTab('templates')
    render(<CatalogTray />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search furniture' }), 'ta')
    expect(itemNames()).toEqual(['Table for 4', 'Table for 6', 'Round coffee table'])

    const filter = screen.getByRole('group', { name: 'Filter by category' })
    await userEvent.click(within(filter).getByRole('button', { name: 'Seating' }))
    expect(within(filter).getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false')
    expect(list()).toHaveTextContent('No furniture matches.')

    await userEvent.click(within(filter).getByRole('button', { name: 'Table' }))
    expect(itemNames()).toEqual(['Table for 4', 'Table for 6', 'Round coffee table'])
    await userEvent.click(within(filter).getByRole('button', { name: 'All' }))
    expect(useUiStore.getState().catalogCategories).toEqual([])
  })

  it('invites to start from a template when there is no furniture yet', () => {
    useLayoutStore.setState({ scene: { ...useLayoutStore.getState().scene, models: [], layouts: [{ id: 'current', name: 'Current', instances: [] }] } })
    render(<CatalogTray />)
    expect(list()).toHaveTextContent('No furniture yet: start from a template.')
  })

  it('opens the form for a new piece of furniture', async () => {
    render(<CatalogTray />)
    await userEvent.click(screen.getByRole('button', { name: 'New furniture' }))
    expect(useUiStore.getState().dialog).toEqual({ type: 'new-furniture' })
  })

  it('edits a model of the catalog, or adjusts a template before adding it', async () => {
    render(<CatalogTray />)
    await userEvent.click(within(list()).getAllByRole('button', { name: 'Edit' })[0])
    expect(useUiStore.getState().dialog).toEqual({ type: 'edit-furniture', modelId: useLayoutStore.getState().scene.models[0].id })
    await userEvent.click(screen.getByRole('button', { name: 'Templates' }))
    await userEvent.click(within(list()).getAllByRole('button', { name: 'Adjust before adding' })[2])
    expect(useUiStore.getState().dialog).toEqual({ type: 'new-furniture', template: 2 })
    expect(instances()).toHaveLength(5)
  })

  it('folds the tray away', async () => {
    render(<CatalogTray />)
    await userEvent.click(screen.getByRole('button', { name: 'Hide the catalog' }))
    expect(useUiStore.getState().collapsedPanels.catalog).toBe(true)
    expect(screen.getByRole('button', { name: 'Show the catalog' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('list', { name: 'Furniture' })).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('places a piece in the middle of the room with a click, and selects it', async () => {
    useUiStore.getState().setCatalogTab('templates')
    render(<CatalogTray />)
    const before = useLayoutStore.getState().scene.models.length
    await userEvent.click(within(list()).getByRole('button', { name: /Wardrobe/ }))
    const placed = instances().at(-1)
    // 150 × 60 cm in a 420 × 360 room: centered, then its corner snapped to the 10 cm grid.
    expect(placed).toMatchObject({ x: 215, y: 180, rotation: 0 })
    expect(useLayoutStore.getState().scene.models).toHaveLength(before + 1)
    expect(useUiStore.getState().selection).toEqual({ kind: 'furniture', id: placed?.id })
  })
})

describe('dragging from the catalog', () => {
  const item = () => within(list()).getByRole('button', { name: /Armchair/ })
  const press = () => fireEvent.pointerDown(item(), { pointerId: 1, button: 0, clientX: 100, clientY: 500 })
  const move = (clientX: number, clientY: number) => fireEvent.pointerMove(document, { pointerId: 1, clientX, clientY })

  beforeEach(() => useUiStore.getState().setCatalogTab('templates'))

  it('starts past the threshold, with a chip that follows the pointer', () => {
    render(<CatalogTray />)
    press()
    move(103, 502)
    expect(useUiStore.getState().catalogDrag).toBeNull()
    move(130, 450)
    expect(useUiStore.getState().catalogDrag).toEqual({ source: { template: 4 }, target: null })
    expect(screen.getByText('Armchair', { selector: '[aria-hidden="true"]' })).toHaveStyle({ left: '130px', top: '450px' })
    expect(document.body).toHaveAttribute('data-catalog-drag')
  })

  it('places the piece at the drop target set by the plan, and selects it', () => {
    render(<CatalogTray />)
    const count = instances().length
    press()
    move(300, 200)
    // The plan sets the target while the pointer is over it; the chip then hides.
    act(() => useUiStore.getState().setCatalogDropTarget({ x: 40, y: 300 }))
    expect(screen.queryByText('Armchair', { selector: '[aria-hidden="true"]' })).not.toBeInTheDocument()
    fireEvent.pointerUp(document, { pointerId: 1 })
    expect(instances()).toHaveLength(count + 1)
    expect(instances().at(-1)).toMatchObject({ x: 40, y: 300 })
    expect(useUiStore.getState()).toMatchObject({ catalogDrag: null, selection: { kind: 'furniture', id: instances().at(-1)?.id } })
    expect(document.body).not.toHaveAttribute('data-catalog-drag')
  })

  it('places nothing when released off the plan, nor on the click that follows', () => {
    render(<CatalogTray />)
    const count = instances().length
    press()
    move(300, 200)
    fireEvent.pointerUp(document, { pointerId: 1 })
    fireEvent.click(item())
    expect(instances()).toHaveLength(count)
    expect(useUiStore.getState().catalogDrag).toBeNull()
  })

  it('places nothing once cancelled', () => {
    render(<CatalogTray />)
    const count = instances().length
    press()
    move(300, 200)
    act(() => useUiStore.getState().setCatalogDropTarget({ x: 40, y: 300 }))
    // Escape, through the keymap.
    act(() => useUiStore.getState().endCatalogDrag())
    move(310, 200)
    fireEvent.pointerUp(document, { pointerId: 1 })
    expect(instances()).toHaveLength(count)
  })

  it('ignores other pointers and stops on pointercancel', () => {
    render(<CatalogTray />)
    press()
    fireEvent.pointerMove(document, { pointerId: 2, clientX: 400, clientY: 100 })
    expect(useUiStore.getState().catalogDrag).toBeNull()
    move(300, 200)
    fireEvent.pointerCancel(document, { pointerId: 1 })
    expect(useUiStore.getState().catalogDrag).toBeNull()
  })

  it('ends the drag when the tray unmounts', () => {
    const { unmount } = render(<CatalogTray />)
    press()
    move(300, 200)
    unmount()
    expect(useUiStore.getState().catalogDrag).toBeNull()
  })
})
