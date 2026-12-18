import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

// Konva and WebGL do not run in jsdom: test the UI logic here, not the canvas rendering.
vi.mock('@/features/plan2d/Plan2D', () => ({ Plan2D: () => <div data-testid="plan-2d" /> }))
vi.mock('@/features/view3d/View3D', () => ({ View3D: () => <div data-testid="view-3d" /> }))

describe('App', () => {
  it('switches between the 2D plan and the 3D view', async () => {
    render(<App />)
    expect(screen.getByTestId('plan-2d')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '3D View' }))
    expect(await screen.findByTestId('view-3d')).toBeInTheDocument()
  })
})
