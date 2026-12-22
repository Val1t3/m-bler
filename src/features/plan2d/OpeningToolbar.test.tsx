import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OpeningToolbar } from './OpeningToolbar'

describe('OpeningToolbar', () => {
  it('duplicates and deletes the window', async () => {
    const actions = { onDuplicate: vi.fn(), onDelete: vi.fn() }
    render(<OpeningToolbar type="window" anchor={{ x: 300, y: 200 }} bounds={{ width: 800, height: 600 }} {...actions} />)
    expect(screen.getByRole('toolbar', { name: 'Window actions' })).toBeInTheDocument()
    for (const name of ['Duplicate', 'Delete']) await userEvent.click(screen.getByRole('button', { name }))
    for (const action of Object.values(actions)) expect(action).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: /^Flip/ })).not.toBeInTheDocument()
  })

  it('flips the hinges and the side of a door', async () => {
    const actions = { onFlip: vi.fn(), onReverse: vi.fn() }
    render(<OpeningToolbar type="door" anchor={{ x: 300, y: 200 }} bounds={{ width: 800, height: 600 }} {...actions} onDuplicate={vi.fn()} onDelete={vi.fn()} />)
    expect(screen.getByRole('toolbar', { name: 'Door actions' })).toBeInTheDocument()
    for (const name of ['Flip hinges', 'Flip side']) await userEvent.click(screen.getByRole('button', { name }))
    for (const action of Object.values(actions)) expect(action).toHaveBeenCalledOnce()
  })
})
