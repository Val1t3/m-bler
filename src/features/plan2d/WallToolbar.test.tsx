import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WallToolbar } from './WallToolbar'

const placement = { anchor: { x: 300, y: 200 }, bounds: { width: 800, height: 600 } }

describe('WallToolbar', () => {
  it('flips, duplicates and deletes the wall', async () => {
    const actions = { onFlip: vi.fn(), onDuplicate: vi.fn(), onDelete: vi.fn() }
    render(<WallToolbar {...placement} {...actions} />)
    for (const name of ['Flip curve', 'Duplicate', 'Delete']) await userEvent.click(screen.getByRole('button', { name }))
    for (const action of Object.values(actions)) expect(action).toHaveBeenCalledOnce()
  })

  it('does not flip a straight wall', () => {
    render(<WallToolbar {...placement} onDuplicate={vi.fn()} onDelete={vi.fn()} />)
    expect(screen.getByRole('toolbar', { name: 'Wall actions' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Flip curve' })).not.toBeInTheDocument()
  })
})
