import { FurnitureSchema } from './furniture'

describe('FurnitureSchema', () => {
  it('accepts valid furniture and applies the default rotation', () => {
    const f = FurnitureSchema.parse({ id: 'a', name: 'Table', x: 0, y: 0, width: 120, depth: 80, height: 75 })
    expect(f.rotation).toBe(0)
  })

  it('rejects a negative dimension', () => {
    expect(() =>
      FurnitureSchema.parse({ id: 'a', name: 'Table', x: 0, y: 0, width: -1, depth: 80, height: 75 }),
    ).toThrow()
  })
})
