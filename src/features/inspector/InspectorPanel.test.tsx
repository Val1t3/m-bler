import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { roomSize } from '@/domain/room'
import { currentLayoutOf, type Scene } from '@/domain/scene'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { InspectorPanel } from './InspectorPanel'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()
const layout = () => useLayoutStore.getState()
const scene = () => layout().scene
const instances = () => currentLayoutOf(scene()).instances

/** A 400 × 300 room with two copies of one box model, the first one against the left wall. */
const testScene = (): Scene => ({
  version: 1,
  room: { id: 'r', name: 'Studio', outline: [[0, 0], [400, 0], [400, 300], [0, 300]], height: 250, walls: [], openings: [] },
  models: [
    { id: 'box', name: 'Desk', category: 'table', shape: 'box', size: [100, 50, 75], seatDepth: 90, returnSide: 'right', color: '#123456', link: '' },
  ],
  layouts: [
    {
      id: 'l',
      name: 'Current',
      instances: [
        { id: 'a', modelId: 'box', x: 50, y: 100, rotation: 0 },
        { id: 'b', modelId: 'box', x: 300, y: 200, rotation: 0 },
      ],
    },
  ],
  currentLayout: 'l',
})

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState({ ...initialLayout, scene: testScene() }, true)
  useUiStore.setState(initialUi, true)
})

/** Types into a field and leaves it, which commits the value. */
async function enter(label: string, value: string) {
  const field = screen.getByLabelText(label)
  await userEvent.clear(field)
  if (value) await userEvent.type(field, value)
  await userEvent.tab()
}

const selectFurniture = (id: string) => act(() => useUiStore.getState().select({ kind: 'furniture', id }))

describe('InspectorPanel', () => {
  it('shows the room when nothing is selected, with its area, volume and the shortcuts', () => {
    render(<InspectorPanel />)
    expect(screen.getByRole('heading', { name: 'Room' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Studio')
    expect(screen.getByLabelText('Length')).toHaveValue(400)
    expect(screen.getByText(/Area:/)).toHaveTextContent('Area: 12 m² · volume: 30 m³')
    expect(screen.getByText('Ctrl+D')).toBeInTheDocument()
  })

  it('changes the room on commit, in one undo step', async () => {
    render(<InspectorPanel />)
    await enter('Length', '500')
    expect(roomSize(scene().room).length).toBe(500)
    expect(layout().history.past).toHaveLength(1)
    await enter('Name', 'Office')
    expect(scene().room.name).toBe('Office')
  })

  it('refuses an invalid room dimension with a message and shows the stored value again', async () => {
    render(<InspectorPanel />)
    await enter('Height', '20')
    expect(screen.getByRole('alert')).toHaveTextContent('The ceiling height must be between 150 and 600 cm.')
    expect(screen.getByLabelText('Height')).toHaveValue(250)
    expect(scene().room.height).toBe(250)
  })

  it('commits a draft when the selection changes before the field loses focus', async () => {
    selectFurniture('a')
    render(<InspectorPanel />)
    await userEvent.clear(screen.getByLabelText('X (cm)'))
    await userEvent.type(screen.getByLabelText('X (cm)'), '77')
    selectFurniture('b')
    expect(instances()[0].x).toBe(77)
    expect(instances()[1].x).toBe(300)
  })

  it('drops a draft with Escape', async () => {
    render(<InspectorPanel />)
    const field = screen.getByLabelText('Name')
    await userEvent.type(field, ' 2{Escape}')
    expect(field).toHaveValue('Studio')
    selectFurniture('a')
    expect(scene().room.name).toBe('Studio')
  })

  it('shows the selected furniture, its distances to the walls and the copies it shares its model with', () => {
    selectFurniture('a')
    render(<InspectorPanel />)
    expect(screen.getByRole('heading', { name: 'Desk' })).toBeInTheDocument()
    expect(screen.getByText('Table · 100 × 50 × 75 cm')).toBeInTheDocument()
    expect(screen.getByText(/Distance to the walls/)).toHaveTextContent('left 0 · right 300 · top 75 · bottom 175')
    expect(screen.getByText('These fields change the 2 placed copies of this furniture.')).toBeInTheDocument()
    expect(screen.getByLabelText('X (cm)')).toHaveValue(50)
  })

  it('moves and turns the selected piece from its fields', async () => {
    selectFurniture('a')
    render(<InspectorPanel />)
    await enter('X (cm)', '120.25')
    await enter('Rotation (°)', '-90')
    expect(instances()[0]).toMatchObject({ x: 120.3, y: 100, rotation: 270 })
    await enter('Y (cm)', '')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a number.')
  })

  it('edits the model, which changes every copy', async () => {
    selectFurniture('a')
    render(<InspectorPanel />)
    await enter('Width', '140')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Storage')
    expect(scene().models[0]).toMatchObject({ size: [140, 50, 75], category: 'storage' })
    await enter('Width', '5000')
    expect(screen.getByRole('alert')).toHaveTextContent('Each dimension must be between 1 and 1000 cm.')
  })

  it('shows the corner sofa fields only for that shape', async () => {
    selectFurniture('a')
    render(<InspectorPanel />)
    expect(screen.queryByLabelText('Seat depth')).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Shape'), 'Corner sofa')
    expect(screen.getByLabelText('Seat depth')).toHaveValue(25)
    await userEvent.selectOptions(screen.getByLabelText('Corner return'), 'On the left')
    expect(scene().models[0]).toMatchObject({ shape: 'angle', returnSide: 'left' })
  })

  it('warns about conflicts', () => {
    useLayoutStore.setState({ scene: { ...testScene(), layouts: [{ id: 'l', name: 'Current', instances: [{ id: 'a', modelId: 'box', x: 10, y: 100, rotation: 0 }, { id: 'b', modelId: 'box', x: 30, y: 100, rotation: 0 }] }] } })
    selectFurniture('a')
    render(<InspectorPanel />)
    expect(screen.getByText('Goes past the walls of the room.')).toBeInTheDocument()
    expect(screen.getByText('Overlaps another piece of furniture.')).toBeInTheDocument()
  })

  it('rotates, duplicates and removes the selected piece', async () => {
    selectFurniture('a')
    render(<InspectorPanel />)
    const actions = screen.getByRole('group', { name: 'Furniture actions' })
    await userEvent.click(within(actions).getByRole('button', { name: 'Rotate right by 15°' }))
    expect(instances()[0].rotation).toBe(15)
    await userEvent.click(within(actions).getByRole('button', { name: 'Duplicate' }))
    const copy = instances()[2]
    expect(useUiStore.getState().selection).toEqual({ kind: 'furniture', id: copy.id })
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(instances()).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Room' })).toBeInTheDocument()
  })

  it('detaches a copy from a shared model', async () => {
    selectFurniture('a')
    render(<InspectorPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Detach this copy' }))
    expect(scene().models).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Desk (copy)' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Detach this copy' })).not.toBeInTheDocument()
  })

  it('folds the panel away', async () => {
    render(<InspectorPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Hide the properties' }))
    expect(useUiStore.getState().collapsedPanels.inspector).toBe(true)
    expect(screen.getByRole('button', { name: 'Show the properties' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument()
  })
})
