import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { InspectorPanel } from './InspectorPanel'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()
const walls = () => useLayoutStore.getState().scene.room.walls

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
  useLayoutStore.getState().createRoom({ name: 'Test', length: 400, width: 300, height: 250 }, { clearFurniture: true })
})

/** Builds a wall from 100,100 to 300,100, selects it and shows the panel. */
function showWall(type: 'full' | 'half' | 'curved') {
  const id = useLayoutStore.getState().addWall(type, [100, 100], [300, 100]) ?? ''
  useUiStore.getState().select({ kind: 'wall', id })
  render(<InspectorPanel />)
}

async function enter(label: string, value: string) {
  const field = screen.getByLabelText(label)
  await userEvent.clear(field)
  await userEvent.type(field, value)
  await userEvent.tab()
}

describe('WallInspector', () => {
  it('shows a full wall, whose height comes from the room', () => {
    showWall('full')
    expect(screen.getByRole('heading', { name: 'Full wall' })).toBeInTheDocument()
    expect(screen.getByText('200 cm long · 250 cm high')).toBeInTheDocument()
    expect(screen.queryByLabelText('Height (cm)')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Flip curve' })).not.toBeInTheDocument()
  })

  it('edits the dimensions and the ends', async () => {
    showWall('half')
    await enter('Length (cm)', '150')
    await enter('Thickness (cm)', '20')
    await enter('Height (cm)', '90')
    await enter('Start Y', '120')
    await enter('End Y', '120')
    expect(walls()[0]).toMatchObject({ a: [100, 120], b: [250, 120], thickness: 20, height: 90 })
  })

  it('changes the type, then bends and flips the wall', async () => {
    showWall('full')
    await userEvent.selectOptions(screen.getByLabelText('Wall type'), 'Curved wall')
    expect(screen.getByLabelText('Bulge (cm)')).toHaveValue(50)
    await enter('Bulge (cm)', '30')
    await userEvent.click(screen.getByRole('button', { name: 'Flip curve' }))
    expect(walls()[0]).toMatchObject({ type: 'curved', bulge: -30 })
  })

  it('refuses an invalid value with a message and shows the stored one again', async () => {
    showWall('curved')
    await enter('Bulge (cm)', '500')
    expect(screen.getByRole('alert')).toHaveTextContent('The bulge must be between -200 and 200 cm.')
    expect(screen.getByLabelText('Bulge (cm)')).toHaveValue(50)
  })

  it('rounds the bulge of a diagonal wall bent as far as it goes', () => {
    useLayoutStore.getState().updateRoom({ length: 2000, width: 2000 })
    const id = useLayoutStore.getState().addWall('curved', [800, 800], [1000, 1100]) ?? ''
    useLayoutStore.getState().updateWall(id, { bulge: 360.6 })
    useUiStore.getState().select({ kind: 'wall', id })
    render(<InspectorPanel />)
    expect(screen.getByLabelText('Bulge (cm)')).toHaveValue(360.6)
  })

  it('counts the furniture that overlaps the wall', () => {
    showWall('full')
    expect(screen.queryByText(/this wall\./)).not.toBeInTheDocument()
    act(() => void useLayoutStore.getState().placeFurniture({ template: 0 }, { x: 200, y: 120 }))
    expect(screen.getByText('1 piece of furniture overlaps this wall.')).toBeInTheDocument()
    act(() => void useLayoutStore.getState().placeFurniture({ template: 0 }, { x: 250, y: 120 }))
    expect(screen.getByText('2 pieces of furniture overlap this wall.')).toBeInTheDocument()
  })

  it('duplicates and deletes the wall', async () => {
    showWall('full')
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }))
    expect(useUiStore.getState().selection).toEqual({ kind: 'wall', id: walls()[1].id })
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(walls()).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Room' })).toBeInTheDocument()
  })
})
