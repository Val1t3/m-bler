import { fireEvent, render, screen } from '@testing-library/react'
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
  it('switches between the 2D plan and the 3D view', async () => {
    render(<App />)
    expect(screen.getByTestId('plan-2d')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '3D View' }))
    expect(await screen.findByTestId('view-3d')).toBeInTheDocument()
  })

  it('asks the plan to fit the room again', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Recenter' }))
    expect(useUiStore.getState().fitRequest).toBe(1)
  })

  it('listens to the keyboard shortcuts', () => {
    render(<App />)
    useLayoutStore.getState().rotateInstance(useLayoutStore.getState().scene.layouts[0].instances[0].id, 15)
    fireEvent.keyDown(document, { key: 'z', ctrlKey: true })
    expect(useLayoutStore.getState().history.past).toHaveLength(0)
  })
})
