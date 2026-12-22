import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useUiStore } from '@/store/ui-store'
import { ViewModeSwitch } from './ViewModeSwitch'

const initial = useUiStore.getState()
beforeEach(() => useUiStore.setState(initial, true))

describe('ViewModeSwitch', () => {
  it.each([
    ['2D Plan', '2d'],
    ['2D + 3D', 'both'],
    ['3D View', '3d'],
  ])('shows the view chosen with "%s"', async (name, mode) => {
    useUiStore.setState({ viewMode: mode === '2d' ? '3d' : '2d' })
    render(<ViewModeSwitch />)
    const button = screen.getByRole('button', { name })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    expect(useUiStore.getState().viewMode).toBe(mode)
    expect(screen.getAllByRole('button', { pressed: true })).toEqual([button])
  })
})
