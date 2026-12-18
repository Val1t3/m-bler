import { useLayoutStore } from './layout-store'

describe('useLayoutStore', () => {
  const initial = useLayoutStore.getState()
  beforeEach(() => useLayoutStore.setState(initial, true))

  it('moves a piece of furniture', () => {
    useLayoutStore.getState().moveFurniture('sofa', 10, 20)
    const sofa = useLayoutStore.getState().furniture.find((f) => f.id === 'sofa')
    expect(sofa).toMatchObject({ x: 10, y: 20 })
  })

  it('validates added furniture with zod', () => {
    expect(() => useLayoutStore.getState().addFurniture({ id: 'x' })).toThrow()
  })
})
