import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { InspectorPanel } from './InspectorPanel'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()
const openings = () => useLayoutStore.getState().scene.room.openings

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
  useLayoutStore.getState().createRoom({ name: 'Test', length: 400, width: 300, height: 250 }, { clearFurniture: true })
})

/** Places a 100 × 120 cm window in a wall, selects it and shows the panel. */
function showWindow(host = 'e0') {
  const id = useLayoutStore.getState().addOpening(host, 100) ?? ''
  useUiStore.getState().select({ kind: 'opening', id })
  render(<InspectorPanel />)
}

async function enter(label: string | RegExp, value: string) {
  const field = screen.getByLabelText(label)
  await userEvent.clear(field)
  await userEvent.type(field, value)
  await userEvent.tab()
}

describe('OpeningInspector', () => {
  it('shows where the window is and its dimensions', () => {
    showWindow('e1')
    expect(screen.getByRole('heading', { name: 'Window' })).toBeInTheDocument()
    expect(screen.getByText('In the right wall · 100 × 120 cm')).toBeInTheDocument()
  })

  it('names an interior wall', () => {
    showWindow(useLayoutStore.getState().addWall('full', [100, 100], [300, 100]))
    expect(screen.getByText(/^In an interior wall/)).toBeInTheDocument()
  })

  it('edits the dimensions and the position', async () => {
    showWindow()
    await enter('Width', '80')
    await enter('Height', '210')
    await enter('Sill', '0')
    await enter(/^Center/, '200')
    expect(openings()[0]).toMatchObject({ width: 80, height: 210, sill: 0, position: 200 })
  })

  it('refuses an invalid value with a message and shows the stored one again', async () => {
    showWindow()
    await enter('Width', '500')
    expect(screen.getByRole('alert')).toHaveTextContent('The window cannot be wider than its wall (400 cm).')
    expect(screen.getByLabelText('Width')).toHaveValue(100)
  })

  it('warns about a window that cannot be built', async () => {
    showWindow()
    await enter('Sill', '200')
    expect(screen.getByText(/goes above the ceiling/)).toBeInTheDocument()
    await enter('Sill', '90')
    expect(screen.queryByText(/goes above the ceiling/)).not.toBeInTheDocument()
  })

  it('duplicates and deletes the window', async () => {
    showWindow()
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }))
    expect(useUiStore.getState().selection).toEqual({ kind: 'opening', id: openings()[1].id })
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(openings()).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Room' })).toBeInTheDocument()
  })
})
