import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useUiStore } from '@/store/ui-store'
import { PlanHint } from './PlanHint'
import { ToolBar } from './ToolBar'

const initial = useUiStore.getState()
beforeEach(() => useUiStore.setState(initial, true))

describe('ToolBar', () => {
  it.each([
    ['Wall', 'wall', /draw a wall/],
    ['Half wall', 'half-wall', /draw a half wall/],
    ['Curved', 'curved-wall', /bend the wall/],
    ['Window', 'window', /place a window/],
    ['Door', 'door', /place a door/],
    ['Select', 'select', /drag the background/],
  ])('picks the tool "%s" and explains it', async (name, tool, hint) => {
    useUiStore.setState({ tool: tool === 'select' ? 'wall' : 'select' })
    render(
      <>
        <ToolBar />
        <PlanHint />
      </>,
    )
    const button = screen.getByRole('button', { name })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    expect(useUiStore.getState().tool).toBe(tool)
    expect(screen.getAllByRole('button', { pressed: true })).toEqual([button])
    expect(screen.getByText(hint)).toBeInTheDocument()
  })
})
