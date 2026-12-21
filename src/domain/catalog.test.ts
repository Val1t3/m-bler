import { CATEGORIES, NEW_FURNITURE_DRAFT, TEMPLATES, TEMPLATE_PREVIEWS, createModel, demoScene, templateDraft } from './catalog'
import { CATEGORY_IDS } from './furniture-model'
import { SceneSchema } from './scene'

describe('catalog', () => {
  it('has a label and a color for every category', () => {
    expect(Object.keys(CATEGORIES)).toEqual([...CATEGORY_IDS])
    for (const c of Object.values(CATEGORIES)) expect(c.color).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('turns every template into a valid model', () => {
    expect(TEMPLATES).toHaveLength(13)
    for (const t of TEMPLATES) expect(() => createModel(t)).not.toThrow()
  })

  it('creates a model with a fresh id and the category color by default', () => {
    const a = createModel(TEMPLATES[0])
    const b = createModel(TEMPLATES[0])
    expect(a.id).not.toBe(b.id)
    expect(a).toMatchObject({ name: 'Bed 140', shape: 'box', color: CATEGORIES.sleeping.color, link: '' })
  })

  it('keeps the corner sofa settings of its template', () => {
    expect(createModel(TEMPLATES[3])).toMatchObject({ shape: 'angle', seatDepth: 95, returnSide: 'right' })
  })

  it('replaces an invalid color with the neutral fallback', () => {
    expect(createModel({ ...NEW_FURNITURE_DRAFT, name: 'Box', color: 'blue' }).color).toBe('#8a8f96')
  })

  it('rejects a model without a name', () => {
    expect(() => createModel(NEW_FURNITURE_DRAFT)).toThrow()
  })

  it('gives the full draft of a template', () => {
    expect(templateDraft(8)).toMatchObject({ name: 'Round coffee table', shape: 'cylinder', color: CATEGORIES.table.color })
    expect(templateDraft(99)).toBeUndefined()
  })

  it('previews every template with its defaults filled in', () => {
    expect(TEMPLATE_PREVIEWS).toHaveLength(TEMPLATES.length)
    expect(TEMPLATE_PREVIEWS[0]).toEqual({
      name: 'Bed 140',
      category: 'sleeping',
      shape: 'box',
      size: [140, 200, 45],
      seatDepth: 90,
      returnSide: 'right',
      color: CATEGORIES.sleeping.color,
      link: '',
    })
    expect(TEMPLATE_PREVIEWS[3]).toMatchObject({ shape: 'angle', seatDepth: 95, returnSide: 'right' })
  })
})

describe('demoScene', () => {
  it('is a valid scene whose instances all point to a model', () => {
    const scene = SceneSchema.parse(demoScene())
    const ids = new Set(scene.models.map((m) => m.id))
    expect(scene.room).toMatchObject({ name: 'Living room', height: 250 })
    expect(scene.layouts[0].instances).toHaveLength(5)
    for (const i of scene.layouts[0].instances) expect(ids.has(i.modelId)).toBe(true)
  })
})
