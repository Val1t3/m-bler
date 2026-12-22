import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import App from './App'

// Konva and WebGL do not run in jsdom: test the UI logic here, not the canvas rendering.
vi.mock('@/features/plan2d/Plan2D', () => ({ Plan2D: () => <div data-testid="plan-2d" /> }))
vi.mock('@/features/view3d/View3D', () => ({ View3D: () => <div data-testid="view-3d" /> }))

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
})

describe('App', () => {
  it('shows the 2D plan, the 3D view, or both', async () => {
    render(<App />)
    expect(screen.getByTestId('plan-2d')).toBeInTheDocument()
    expect(screen.queryByTestId('view-3d')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '2D + 3D' }))
    expect(await screen.findByTestId('view-3d')).toBeInTheDocument()
    expect(screen.getByTestId('plan-2d')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '3D View' }))
    expect(screen.getByTestId('view-3d')).toBeInTheDocument()
    expect(screen.queryByTestId('plan-2d')).not.toBeInTheDocument()
    // The gestures of the plan do not apply to the 3D view.
    expect(screen.queryByText(/drag the background/)).not.toBeInTheDocument()
  })

  it('asks the plan to fit the room again', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Recenter' }))
    expect(useUiStore.getState().fitRequest).toBe(1)
  })

  it('opens the dialogs requested from the header and leaves the shortcuts to them', async () => {
    render(<App />)
    const first = useLayoutStore.getState().scene.layouts[0].instances[0]
    act(() => useLayoutStore.getState().rotateInstance(first.id, 15))
    await userEvent.click(screen.getByRole('button', { name: 'New room' }))
    expect(screen.getByRole('dialog', { name: 'New room' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'z', ctrlKey: true })
    // The undo shortcut is the dialog's business: the rotation stays.
    expect(useLayoutStore.getState().history.past).toHaveLength(1)
    expect(useLayoutStore.getState().scene.layouts[0].instances[0].rotation).toBe(first.rotation + 15)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the properties of the selection and the counters', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Room' })).toBeInTheDocument()
    expect(screen.getByText(/pieces placed/)).toBeInTheDocument()
  })

  it('listens to the keyboard shortcuts', () => {
    render(<App />)
    useLayoutStore.getState().rotateInstance(useLayoutStore.getState().scene.layouts[0].instances[0].id, 15)
    fireEvent.keyDown(document, { key: 'z', ctrlKey: true })
    expect(useLayoutStore.getState().history.past).toHaveLength(0)
  })
})
