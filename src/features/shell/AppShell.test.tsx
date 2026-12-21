import { render, screen, within } from '@testing-library/react'
import { AppHeader } from './AppHeader'
import { AppShell } from './AppShell'

function renderShell(inspectorCollapsed?: boolean) {
  return render(
    <AppShell
      header={<AppHeader roomName="Living room" />}
      stage={<p>stage content</p>}
      inspector={<p>inspector content</p>}
      status={<span>status content</span>}
      catalog={<p>catalog content</p>}
      inspectorCollapsed={inspectorCollapsed}
    />,
  )
}

describe('AppShell', () => {
  it('places each slot in its own landmark', () => {
    renderShell()
    expect(within(screen.getByRole('banner')).getByRole('heading', { name: /^m-bler\s?· Living room$/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Workspace' })).getByText('stage content')).toBeInTheDocument()
    expect(within(screen.getByRole('complementary', { name: 'Properties' })).getByText('inspector content')).toBeInTheDocument()
    expect(within(screen.getByRole('contentinfo', { name: 'Status' })).getByText('status content')).toBeInTheDocument()
    expect(within(screen.getByRole('complementary', { name: 'Catalog' })).getByText('catalog content')).toBeInTheDocument()
  })

  it('exposes the collapsed state of the properties panel for the grid', () => {
    const { container, rerender } = renderShell()
    expect(container.firstChild).toHaveAttribute('data-inspector', 'expanded')
    rerender(
      <AppShell header={null} stage={null} inspector={null} status={null} catalog={null} inspectorCollapsed />,
    )
    expect(container.firstChild).toHaveAttribute('data-inspector', 'collapsed')
  })
})

describe('AppHeader', () => {
  it('shows only the app name when there is no room', () => {
    render(<AppHeader />)
    expect(screen.getByRole('heading', { name: 'm-bler' })).toBeInTheDocument()
  })

  it('renders the action slots', () => {
    render(<AppHeader primaryActions={<button>New room</button>} secondaryActions={<button>Undo</button>} />)
    expect(screen.getByRole('button', { name: 'New room' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })
})
