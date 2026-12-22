import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useUiStore } from '@/store/ui-store'
import { GridSizeSelect } from './GridSizeSelect'

const initialUi = useUiStore.getState()

beforeEach(() => {
  localStorage.clear()
  useUiStore.setState(initialUi, true)
})

describe('GridSizeSelect', () => {
  it('offers grid squares from 1 to 100 cm, 10 cm by default', () => {
    render(<GridSizeSelect />)
    const select = screen.getByRole('combobox', { name: 'Size of a grid square' })
    expect(select).toHaveValue('10')
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['1 cm', '2 cm', '5 cm', '10 cm', '20 cm', '25 cm', '50 cm', '100 cm'])
  })

  it('offers grid squares in inches with imperial units', async () => {
    useUiStore.getState().setUnits('imperial')
    render(<GridSizeSelect />)
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['1/2"', '1"', '2"', '3"', '6"', '12"', '24"'])
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Size of a grid square' }), '12"')
    expect(useUiStore.getState().gridSize).toBeCloseTo(30.48)
  })

  it('changes the grid size of the plan', async () => {
    render(<GridSizeSelect />)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Size of a grid square' }), '25 cm')
    expect(useUiStore.getState().gridSize).toBe(25)
  })
})
