import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MiniToolbar } from './MiniToolbar'

function renderToolbar() {
  const actions = { onRotate: vi.fn(), onDuplicate: vi.fn(), onEdit: vi.fn(), onRemove: vi.fn() }
  render(<MiniToolbar anchor={{ x: 300, y: 200 }} bounds={{ width: 800, height: 600 }} {...actions} />)
  return actions
}

describe('MiniToolbar', () => {
  it('hangs under its anchor', () => {
    renderToolbar()
    expect(screen.getByRole('toolbar', { name: 'Furniture actions' })).toHaveStyle({ left: '300px', top: '212px' })
  })

  it('rotates the selection by 15° either way', async () => {
    const { onRotate } = renderToolbar()
    await userEvent.click(screen.getByRole('button', { name: 'Rotate left by 15°' }))
    await userEvent.click(screen.getByRole('button', { name: 'Rotate right by 15°' }))
    expect(onRotate.mock.calls).toEqual([[-15], [15]])
  })

  it('duplicates, edits and removes the selection', async () => {
    const { onDuplicate, onEdit, onRemove } = renderToolbar()
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onDuplicate).toHaveBeenCalledOnce()
    expect(onEdit).toHaveBeenCalledOnce()
    expect(onRemove).toHaveBeenCalledOnce()
  })
})
