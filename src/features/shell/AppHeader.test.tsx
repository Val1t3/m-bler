import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { AppHeader } from './AppHeader'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()
const layout = () => useLayoutStore.getState()

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState(initialLayout, true)
  useUiStore.setState(initialUi, true)
})

describe('AppHeader', () => {
  it('shows the app and the room name', () => {
    render(<AppHeader />)
    expect(screen.getByRole('heading', { name: /^mobler\s?· Living room$/ })).toBeInTheDocument()
    act(() => {
      layout().updateRoom({ name: 'Kitchen' })
    })
    expect(screen.getByRole('heading', { name: /^mobler\s?· Kitchen$/ })).toBeInTheDocument()
  })

  it('enables undo and redo only when there is a step to take', async () => {
    render(<AppHeader />)
    const undo = screen.getByRole('button', { name: 'Undo' })
    const redo = screen.getByRole('button', { name: 'Redo' })
    expect(undo).toBeDisabled()
    expect(redo).toBeDisabled()
    act(() => {
      layout().updateRoom({ name: 'Kitchen' })
    })
    await userEvent.click(undo)
    expect(layout().scene.room.name).toBe('Living room')
    expect(undo).toBeDisabled()
    await userEvent.click(redo)
    expect(layout().scene.room.name).toBe('Kitchen')
  })

  it('switches the units, without an undo step', async () => {
    render(<AppHeader />)
    const units = within(screen.getByRole('group', { name: 'Units' }))
    expect(units.getByRole('button', { name: 'cm' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(units.getByRole('button', { name: 'ft in' }))
    expect(units.getByRole('button', { name: 'ft in' })).toHaveAttribute('aria-pressed', 'true')
    expect(useUiStore.getState().units).toBe('imperial')
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })

  it('opens the new room and the export / import dialogs', async () => {
    render(<AppHeader />)
    await userEvent.click(screen.getByRole('button', { name: 'New room' }))
    expect(useUiStore.getState().dialog).toEqual({ type: 'room' })
    await userEvent.click(screen.getByRole('button', { name: 'Export / import' }))
    expect(useUiStore.getState().dialog).toEqual({ type: 'export' })
  })
})
