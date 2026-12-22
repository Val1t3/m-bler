import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { GeneratedRoom, PhotoAnalysis } from '@/domain/photo-room'
import { roomSize } from '@/domain/room'
import { currentLayoutOf } from '@/domain/scene'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { AppDialogs } from './AppDialogs'
import type * as PhotoFiles from './photo-files'

/** Ends the reading of `slow.jpg`, which waits for it. */
let finishSlowPhoto = () => {}

// jsdom decodes no image.
vi.mock('./photo-files', async (original) => ({
  ...(await original<typeof PhotoFiles>()),
  preparePhoto: async (file: File) => {
    if (file.name.endsWith('.heic')) throw new Error(`This browser cannot read “${file.name}”.`)
    if (file.name === 'slow.jpg') await new Promise<void>((done) => (finishSlowPhoto = done))
    return { id: file.name, name: file.name, url: 'data:image/jpeg;base64,AAAA' }
  },
}))

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()
const layout = () => useLayoutStore.getState()
const ui = () => useUiStore.getState()

const analysis: PhotoAnalysis = {
  orientation: 'The window is on the top wall.',
  items: [{ key: 'the desk', kind: 'furniture', name: 'Desk', description: 'Wooden', location: 'Top wall' }],
  measurements: [
    { itemKey: 'the desk', dimension: 'width', hint: 'Along the wall.' },
    { itemKey: 'the desk', dimension: 'depth', hint: 'From the wall to the front.' },
  ],
}
const generated: GeneratedRoom = {
  furniture: [
    { key: 'the desk', name: 'Desk', category: 'table', shape: 'box', width: 120, depth: 60, height: 75, color: '#aa8855', placements: [{ x: 200, y: 30, rotation: 0 }] },
  ],
  windows: [],
  doors: [],
  walls: [],
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const fetchMock = vi.fn<typeof fetch>()
const sentBody = (call: number) => JSON.parse(String(fetchMock.mock.calls[call][1]?.body))
/** A call that lasts until it is aborted. */
const pending: typeof fetch = (_, init) =>
  new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => void vi.unstubAllGlobals())

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

/** Opens "From photos" with one photo. */
async function openPhotos() {
  act(() => ui().openDialog({ type: 'room' }))
  const view = render(<AppDialogs />)
  await click('From photos')
  await userEvent.upload(screen.getByLabelText('Photos'), photo('one.jpg'))
  await screen.findByRole('img', { name: 'one.jpg' })
  return view
}

describe('a room from photos', () => {
  it('asks for the measurements, then opens the generated room in one undo step', async () => {
    const before = layout().scene
    fetchMock.mockResolvedValueOnce(json(analysis)).mockResolvedValueOnce(json(generated))
    await openPhotos()
    await click('Analyze the photos')
    await userEvent.type(await screen.findByLabelText('Desk — width (cm)'), '143.5')
    expect(screen.getByLabelText('Desk — width (cm)')).toHaveAccessibleDescription('Along the wall.')
    await click('Generate the room')
    await waitFor(() => expect(ui().dialog).toBeNull())

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/room-from-photos/analyze', '/api/room-from-photos/generate'])
    const base = { room: { length: 420, width: 360, height: 250 }, photos: [{ mediaType: 'image/jpeg', data: 'AAAA' }] }
    expect(sentBody(0)).toEqual(base)
    // The depth was left empty: Claude estimates it.
    expect(sentBody(1)).toEqual({ ...base, analysis, measurements: [{ itemKey: 'the desk', dimension: 'width', value: 143.5 }] })

    const { scene, history } = layout()
    expect(scene.models).toMatchObject([{ name: 'Desk', size: [143.5, 60, 75] }])
    expect(currentLayoutOf(scene).instances).toMatchObject([{ x: 200, y: 30 }])
    expect(ui()).toMatchObject({ selection: null, fitRequest: 1 })
    expect(ui().flash?.message).toBe('1 piece placed from your photos: check the positions and the sizes.')
    expect(history.past).toHaveLength(1)
    layout().undo()
    expect(layout().scene).toBe(before)
  })

  it('reads the measurements in feet and inches, and refuses a text that is not a length', async () => {
    act(() => ui().setUnits('imperial'))
    fetchMock.mockResolvedValueOnce(json(analysis)).mockResolvedValueOnce(json(generated))
    await openPhotos()
    await click('Analyze the photos')
    const width = await screen.findByLabelText('Desk — width (ft in)')
    await userEvent.type(width, 'wide')
    await click('Generate the room')
    expect(screen.getByRole('alert')).toHaveTextContent('Desk: the width must be between 1/2" and 32\' 9 1/2".')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await userEvent.clear(width)
    await userEvent.type(width, "4' 2\"")
    await click('Generate the room')
    await waitFor(() => expect(ui().dialog).toBeNull())
    expect(sentBody(1).measurements).toEqual([{ itemKey: 'the desk', dimension: 'width', value: 127 }])
  })

  it('generates the room at once when there is nothing to measure', async () => {
    fetchMock.mockResolvedValueOnce(json({ ...analysis, measurements: [] })).mockResolvedValueOnce(json(generated))
    await openPhotos()
    await click('Analyze the photos')
    await waitFor(() => expect(ui().dialog).toBeNull())
    expect(layout().scene.models).toHaveLength(1)
  })

  it('stops Claude on Cancel and on Escape, and keeps what was typed', async () => {
    fetchMock.mockImplementationOnce(pending).mockResolvedValueOnce(json(analysis)).mockImplementationOnce(pending)
    await openPhotos()
    await click('Analyze the photos')
    expect(screen.getByRole('status')).toHaveTextContent('Claude is looking at your photos…')
    await click('Cancel')
    expect(await screen.findByRole('img', { name: 'one.jpg' })).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true)
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()

    await click('Analyze the photos')
    await userEvent.type(await screen.findByLabelText('Desk — width (cm)'), '140')
    await click('Generate the room')
    expect(screen.getByRole('status')).toHaveTextContent('Claude is placing your furniture…')
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByLabelText('Desk — width (cm)')).toHaveValue(140)
    expect(ui().dialog).toEqual({ type: 'room' })
    expect(layout().history.past).toHaveLength(0)
  })

  it('stops Claude when the dialog goes away', async () => {
    fetchMock.mockImplementationOnce(pending)
    const { unmount } = await openPhotos()
    await click('Analyze the photos')
    unmount()
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true)
  })

  it('shows why Claude failed, and keeps the form', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ error: 'Claude is not signed in on this computer.' }, 502))
      .mockResolvedValueOnce(json(analysis))
      .mockResolvedValueOnce(json({ error: 'Your Claude plan has reached its usage limit.' }, 502))
    await openPhotos()
    await userEvent.clear(screen.getByLabelText('Name'))
    await userEvent.type(screen.getByLabelText('Name'), 'Office')
    await click('Analyze the photos')
    expect(await screen.findByText('Claude is not signed in on this computer.')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Office')
    await click('Analyze the photos')
    await screen.findByLabelText('Desk — width (cm)')
    await click('Generate the room')
    expect(await screen.findByText('Your Claude plan has reached its usage limit.')).toBeInTheDocument()
    await click('Back')
    expect(screen.getByRole('img', { name: 'one.jpg' })).toBeInTheDocument()
  })

  it('explains that the local server is missing', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html></html>', { status: 200 })).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await openPhotos()
    await click('Analyze the photos')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/start it with `bun run dev`/))
    await click('Analyze the photos')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/start it with `bun run dev`/))
  })

  it('checks the form before it calls Claude', async () => {
    await openPhotos()
    await userEvent.clear(screen.getByLabelText('Width (cm)'))
    await click('Analyze the photos')
    expect(screen.getByRole('alert')).toHaveTextContent('Length and width must be between 50 and 3000 cm.')
    await click('Remove one.jpg')
    await click('Analyze the photos')
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one photo of the room.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('takes dropped photos, 8 at most, and names the one it cannot read', async () => {
    await openPhotos()
    const zone = screen.getByRole('group', { name: 'Photos of the room' })
    fireEvent.drop(zone, { dataTransfer: { files: [photo('two.jpg'), photo('three.heic')] } })
    expect(await screen.findByRole('img', { name: 'two.jpg' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('This browser cannot read “three.heic”.')
    fireEvent.drop(zone, { dataTransfer: { files: Array.from({ length: 7 }, (_, k) => photo(`more-${k}.jpg`)) } })
    await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(8))
    expect(screen.getByRole('alert')).toHaveTextContent('Only 8 photos can be used: the last ones were left out.')
    expect(screen.getByRole('button', { name: 'Browse photos' })).toBeDisabled()
  })
})

describe('photos still being read', () => {
  it('keeps 8 photos at most when others were added in the meantime', async () => {
    await openPhotos()
    await userEvent.upload(screen.getByLabelText('Photos'), photo('slow.jpg'))
    await click('Back')
    await click('From photos')
    await userEvent.upload(screen.getByLabelText('Photos'), Array.from({ length: 7 }, (_, k) => photo(`more-${k}.jpg`)))
    await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(8))
    await act(async () => finishSlowPhoto())
    expect(screen.getAllByRole('img')).toHaveLength(8)
    expect(screen.queryByRole('img', { name: 'slow.jpg' })).not.toBeInTheDocument()
  })
})

describe('the start of a new room', () => {
  it('goes back to the choice, and keeps the dimensions from one way to the other', async () => {
    act(() => ui().openDialog({ type: 'room' }))
    render(<AppDialogs />)
    await click('Start from scratch')
    await userEvent.clear(screen.getByLabelText('Length (cm)'))
    await userEvent.type(screen.getByLabelText('Length (cm)'), '500')
    await click('Back')
    await click('From photos')
    expect(screen.getByLabelText('Length (cm)')).toHaveValue(500)
    await click('Back')
    await click('Start from scratch')
    await click('Create the room')
    expect(roomSize(layout().scene.room)).toEqual({ length: 500, width: 360 })
  })
})
