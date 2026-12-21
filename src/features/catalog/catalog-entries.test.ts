import { TEMPLATES, TEMPLATE_PREVIEWS, createModel } from '@/domain/catalog'
import { catalogEntries, filterEntries } from './catalog-entries'

const sofa = createModel(TEMPLATES[2])
const bed = createModel(TEMPLATES[0])

describe('catalogEntries', () => {
  it('lists the models with their placed counts', () => {
    const entries = catalogEntries('mine', [sofa, bed], new Map([[sofa.id, 2]]))
    expect(entries).toEqual([
      { key: `model:${sofa.id}`, source: { modelId: sofa.id }, model: sofa, count: 2 },
      { key: `model:${bed.id}`, source: { modelId: bed.id }, model: bed, count: 0 },
    ])
  })

  it('lists the templates without counts', () => {
    const entries = catalogEntries('templates', [sofa], new Map([[sofa.id, 2]]))
    expect(entries).toHaveLength(TEMPLATES.length)
    expect(entries[3]).toEqual({ key: 'template:3', source: { template: 3 }, model: TEMPLATE_PREVIEWS[3], count: 0 })
  })
})

describe('filterEntries', () => {
  const entries = catalogEntries('templates', [], new Map())
  const names = (list: { model: { name: string } }[]) => list.map((e) => e.model.name)

  it('keeps every entry without query or category', () => {
    expect(filterEntries(entries, '  ', [])).toHaveLength(entries.length)
  })

  it('matches the name, case ignored', () => {
    expect(names(filterEntries(entries, ' BED ', []))).toEqual(['Bed 140', 'Bed 160'])
  })

  it('keeps the selected categories only', () => {
    expect(names(filterEntries(entries, '', ['sleeping', 'storage']))).toEqual(['Bed 140', 'Bed 160', 'Wardrobe', 'Chest of drawers', 'Shelf'])
    expect(names(filterEntries(entries, 'table', ['seating']))).toEqual([])
  })
})
