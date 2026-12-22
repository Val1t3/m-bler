import { render, screen } from '@testing-library/react'
import { ViewErrorBoundary } from './ViewErrorBoundary'

function Broken(): never {
  throw new Error('chunk unreachable')
}

describe('ViewErrorBoundary', () => {
  it('shows the view while it works', () => {
    render(<ViewErrorBoundary fallback="failed">the view</ViewErrorBoundary>)
    expect(screen.getByText('the view')).toBeInTheDocument()
  })

  it('shows the fallback when the view fails', () => {
    // React reports the caught error on the console.
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ViewErrorBoundary fallback="failed">
        <Broken />
      </ViewErrorBoundary>,
    )
    expect(screen.getByText('failed')).toBeInTheDocument()
    log.mockRestore()
  })
})
