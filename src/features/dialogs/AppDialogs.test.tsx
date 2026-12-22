import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TEMPLATES } from '@/domain/catalog'
import { roomSize } from '@/domain/room'
import { currentLayoutOf } from '@/domain/scene'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore, type DialogRequest } from '@/store/ui-store'
import { AppDialogs } from './AppDialogs'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()
const layout = () => useLayoutStore.getState()
const ui = () => useUiStore.getState()
const scene = () => layout().scene
const instances = () => currentLayoutOf(scene()).instances

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
})

function open(request: DialogRequest) {
  act(() => ui().openDialog(request))
  return render(<AppDialogs />)
}

async function replace(label: string, value: string) {
  const field = screen.getByLabelText(label)
  await userEvent.clear(field)
  if (value) await userEvent.type(field, value)
}

describe('AppDialogs', () => {
  it('renders nothing without a request', () => {
    render(<AppDialogs />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('gives the focus back to the control that opened the dialog, a cancelled deletion included', async () => {
    render(
      <>
        <button type="button" onClick={() => ui().openDialog({ type: 'edit-furniture', modelId: scene().models[0].id })}>
          Open
        </button>
        <AppDialogs />
      </>,
    )
    const opener = screen.getByRole('button', { name: 'Open' })
    await userEvent.click(opener)
    await userEvent.click(screen.getByRole('button', { name: 'Delete from the catalog' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('dialog')).toContainElement(document.activeElement as HTMLElement | null)
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(opener).toHaveFocus())
  })

  describe('new room', () => {
    it('replaces the room, clears the furniture and fits the view', async () => {
      act(() => ui().select({ kind: 'furniture', id: instances()[0].id }))
      open({ type: 'room' })
      await replace('Name', 'Bedroom')
      await replace('Length (cm)', '380')
      await userEvent.click(screen.getByRole('button', { name: 'Create the room' }))
      expect(scene().room.name).toBe('Bedroom')
      expect(roomSize(scene().room)).toEqual({ length: 380, width: 360 })
      expect(instances()).toHaveLength(0)
      expect(scene().models).toHaveLength(5)
      expect(ui()).toMatchObject({ dialog: null, selection: null, fitRequest: 1 })
    })

    it('reads feet and inches, and keeps the exact centimeters of the lengths left alone', async () => {
      act(() => ui().setUnits('imperial'))
      open({ type: 'room' })
      expect(screen.getByLabelText('Width (ft in)')).toHaveValue('11\' 9 3/4"')
      await replace('Length (ft in)', "12'")
      // Typed, then put back as it was shown.
      await replace('Height (ft in)', '100')
      await replace('Height (ft in)', '8\' 2 1/2"')
      await userEvent.click(screen.getByRole('button', { name: 'Create the room' }))
      expect(roomSize(scene().room)).toEqual({ length: 365.8, width: 360 })
      expect(scene().room.height).toBe(250)
    })

    it('gives the limits in feet and inches, inside the ones in centimeters', async () => {
      act(() => ui().setUnits('imperial'))
      open({ type: 'room' })
      await replace('Width (ft in)', 'wide')
      await userEvent.click(screen.getByRole('button', { name: 'Create the room' }))
      expect(screen.getByRole('alert')).toHaveTextContent('Length and width must be between 1\' 7 3/4" and 98\' 5".')
    })

    it('can keep the furniture', async () => {
      open({ type: 'room' })
      await userEvent.click(screen.getByRole('checkbox', { name: /Remove the placed furniture/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Create the room' }))
      expect(instances()).toHaveLength(5)
    })

    it('explains why a dimension is refused and stays open', async () => {
      open({ type: 'room' })
      await replace('Width (cm)', '')
      await userEvent.click(screen.getByRole('button', { name: 'Create the room' }))
      expect(screen.getByRole('alert')).toHaveTextContent('Length and width must be between 50 and 3000 cm.')
      expect(ui().dialog).toEqual({ type: 'room' })
      expect(layout().history.past).toHaveLength(0)
    })

    it('closes on Cancel without changing anything', async () => {
      open({ type: 'room' })
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(ui().dialog).toBeNull()
      expect(scene().room.name).toBe('Living room')
    })
  })

  describe('furniture form', () => {
    it('creates a piece, places it in the middle of the room and selects it', async () => {
      act(() => ui().setCatalogTab('templates'))
      open({ type: 'new-furniture' })
      expect(screen.getByRole('heading', { name: 'New furniture' })).toBeInTheDocument()
      await userEvent.type(screen.getByLabelText('Name'), 'Bench')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      const bench = scene().models.find((m) => m.name === 'Bench')
      const placed = instances().at(-1)
      expect(bench).toMatchObject({ category: 'other', size: [100, 50, 80] })
      // Middle of the 420 × 360 room, its top-left corner snapped to the 10 cm grid.
      expect(placed).toMatchObject({ modelId: bench?.id, x: 210, y: 185 })
      expect(ui()).toMatchObject({ dialog: null, catalogTab: 'mine', selection: { kind: 'furniture', id: placed?.id } })
    })

    it('adds a piece to the catalog only, when asked not to place it', async () => {
      open({ type: 'new-furniture' })
      await userEvent.type(screen.getByLabelText('Name'), 'Bench')
      await userEvent.click(screen.getByRole('checkbox', { name: 'Place it in the middle of the room' }))
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(scene().models).toHaveLength(6)
      expect(instances()).toHaveLength(5)
    })

    it('warns when the new piece is bigger than the room', async () => {
      open({ type: 'new-furniture' })
      await userEvent.type(screen.getByLabelText('Name'), 'Huge')
      await replace('Width (cm)', '900')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(ui().flash?.message).toBe('This furniture is bigger than the room: it is flagged in red.')
    })

    it('starts from a template, with the corner sofa fields', async () => {
      const corner = TEMPLATES.findIndex((t) => t.shape === 'angle')
      open({ type: 'new-furniture', template: corner })
      expect(screen.getByLabelText('Name')).toHaveValue('Corner sofa')
      expect(screen.getByLabelText('Seat depth (cm)')).toHaveValue(95)
      await userEvent.selectOptions(screen.getByLabelText('Corner return (seen on the plan)'), 'On the left')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(scene().models.at(-1)).toMatchObject({ name: 'Corner sofa', shape: 'angle', seatDepth: 95, returnSide: 'left' })
    })

    it('fits the seat depth when the corner sofa shape is picked, and ignores it for other shapes', async () => {
      open({ type: 'new-furniture' })
      await userEvent.type(screen.getByLabelText('Name'), 'Nook')
      await userEvent.selectOptions(screen.getByLabelText('Shape'), 'Corner sofa (L-shaped)')
      expect(screen.getByLabelText('Seat depth (cm)')).toHaveValue(25)
      await replace('Seat depth (cm)', '')
      await userEvent.selectOptions(screen.getByLabelText('Shape'), 'Box')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(scene().models.at(-1)).toMatchObject({ name: 'Nook', shape: 'box' })
    })

    it('shows the seat depth fitted to the piece in feet and inches', async () => {
      act(() => ui().setUnits('imperial'))
      open({ type: 'new-furniture' })
      await userEvent.type(screen.getByLabelText('Name'), 'Nook')
      await userEvent.selectOptions(screen.getByLabelText('Shape'), 'Corner sofa (L-shaped)')
      expect(screen.getByLabelText('Seat depth (ft in)')).toHaveValue('9 3/4"')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(scene().models.at(-1)).toMatchObject({ size: [100, 50, 80], seatDepth: 25 })
    })

    it('shows the first validation message', async () => {
      open({ type: 'new-furniture' })
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(screen.getByRole('alert')).toHaveTextContent('Give the furniture a name.')
      expect(scene().models).toHaveLength(5)
    })

    it('edits a model', async () => {
      const model = scene().models[0]
      open({ type: 'edit-furniture', modelId: model.id })
      expect(screen.getByRole('heading', { name: `Edit “${model.name}”` })).toBeInTheDocument()
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
      await replace('Depth (cm)', '95')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(scene().models[0]).toMatchObject({ id: model.id, size: [210, 95, 80] })
      expect(ui().dialog).toBeNull()
    })

    it('deletes a model with its copies after confirmation, or goes back to the form', async () => {
      const model = scene().models[0]
      open({ type: 'edit-furniture', modelId: model.id })
      await userEvent.click(screen.getByRole('button', { name: 'Delete from the catalog' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(confirm).toHaveTextContent(`Delete “${model.name}” from the catalog and remove its 1 placed copy?`)
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(scene().models).toHaveLength(5)

      await userEvent.click(screen.getByRole('button', { name: 'Delete from the catalog' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
      expect(scene().models.some((m) => m.id === model.id)).toBe(false)
      expect(instances()).toHaveLength(4)
      expect(ui().dialog).toBeNull()
    })
  })

  describe('export / import', () => {
    it('shows the scene as JSON and imports an edited one', async () => {
      open({ type: 'export' })
      const json = screen.getByRole('textbox', { name: 'Scene JSON' })
      const exported = JSON.parse((json as HTMLTextAreaElement).value)
      expect(exported.room.name).toBe('Living room')
      const edited = JSON.stringify({ ...exported, room: { ...exported.room, name: 'Imported' } })
      await userEvent.clear(json)
      await userEvent.click(json)
      await userEvent.paste(edited)
      await userEvent.click(screen.getByRole('button', { name: 'Import this JSON' }))
      expect(scene().room.name).toBe('Imported')
      expect(ui()).toMatchObject({ dialog: null, fitRequest: 1 })
    })

    it('refuses an invalid JSON with the reason', async () => {
      open({ type: 'export' })
      const json = screen.getByRole('textbox', { name: 'Scene JSON' })
      await userEvent.clear(json)
      await userEvent.type(json, 'nope')
      await userEvent.click(screen.getByRole('button', { name: 'Import this JSON' }))
      expect(screen.getByRole('alert')).toHaveTextContent(/^Invalid JSON/)
      expect(ui().dialog).toEqual({ type: 'export' })
    })

    it('loads a file into the text', async () => {
      open({ type: 'export' })
      const file = new File(['{"hello": 1}'], 'scene.json', { type: 'application/json' })
      await userEvent.upload(screen.getByLabelText('Or load a .json file'), file)
      await waitFor(() => expect(screen.getByRole('textbox', { name: 'Scene JSON' })).toHaveValue('{"hello": 1}'))
    })

    it('copies the text to the clipboard, or explains why it could not', async () => {
      const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      open({ type: 'export' })
      await userEvent.click(screen.getByRole('button', { name: 'Copy' }))
      expect(await screen.findByText('Copied to the clipboard.')).toBeInTheDocument()
      expect(writeText).toHaveBeenCalledWith(serialized())
      await userEvent.click(screen.getByRole('button', { name: 'Copy' }))
      expect(await screen.findByText(/The browser refused to copy/)).toBeInTheDocument()
    })
  })
})

const serialized = () => JSON.stringify(scene(), null, 2)
