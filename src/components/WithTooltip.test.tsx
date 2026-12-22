import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WithTooltip } from './WithTooltip'

const onClick = vi.fn()

function renderButton() {
  render(
    <WithTooltip tooltip="Undo (Ctrl+Z)">
      <button type="button" aria-label="Undo" onClick={onClick} />
    </WithTooltip>,
  )
  return screen.getByRole('button', { name: 'Undo' })
}

describe('WithTooltip', () => {
  it('describes the button on keyboard focus, without renaming it', async () => {
    const button = renderButton()
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    await userEvent.tab()
    expect(button).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Undo (Ctrl+Z)')
    expect(button).toHaveAccessibleName('Undo')
    expect(button).toHaveAccessibleDescription('Undo (Ctrl+Z)')
  })

  it('shows after the pointer has rested on the button', async () => {
    await userEvent.hover(renderButton())
    expect(await screen.findByRole('tooltip')).toBeInTheDocument()
  })

  it('stays closed on a click, which still reaches the button', async () => {
    await userEvent.click(renderButton())
    expect(onClick).toHaveBeenCalledOnce()
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })
})
