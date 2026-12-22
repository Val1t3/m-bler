import { useLayoutStore } from './layout-store'
import { defaultViewMode, GRID_SIZES, UI_STORAGE_KEY, useUiStore } from './ui-store'

const initialUi = useUiStore.getState()
const initialLayout = useLayoutStore.getState()
const ui = () => useUiStore.getState()

beforeEach(() => {
  localStorage.clear()
  useUiStore.setState(initialUi, true)
  useLayoutStore.setState(initialLayout, true)
})

describe('defaultViewMode', () => {
  it.each([
    [375, 'both'],
    [1000, 'both'],
    [1001, '2d'],
    [1299, '2d'],
    [1300, 'both'],
  ])('opens a page %i px wide on the view "%s"', (width, mode) => {
    expect(defaultViewMode(width)).toBe(mode)
  })
})

describe('useUiStore', () => {
  it('starts with nothing selected, the select tool and a 10 cm grid', () => {
    expect(ui()).toMatchObject({ selection: null, tool: 'select', viewMode: defaultViewMode(window.innerWidth), gridSize: 10, catalogTab: 'mine' })
  })

  it('changes the selection, the tool and the view mode', () => {
    ui().select({ kind: 'wall', id: 'w' })
    ui().setTool('curved-wall')
    ui().setViewMode('both')
    expect(ui()).toMatchObject({ selection: { kind: 'wall', id: 'w' }, tool: 'curved-wall', viewMode: 'both' })
  })

  it('keeps the plan visible while a building tool is active', () => {
    ui().setViewMode('3d')
    ui().setTool('wall')
    expect(ui()).toMatchObject({ tool: 'wall', viewMode: 'both' })
    ui().setViewMode('3d')
    expect(ui()).toMatchObject({ tool: 'select', viewMode: '3d' })
    ui().setTool('select')
    expect(ui().viewMode).toBe('3d')
  })

  it('accepts only the offered grid sizes', () => {
    ui().setGridSize(25)
    ui().setGridSize(7)
    expect(ui().gridSize).toBe(25)
  })

  it('takes the closest grid size when the units change, and leaves the scene alone', () => {
    const { scene, history } = useLayoutStore.getState()
    ui().setUnits('imperial')
    expect(ui()).toMatchObject({ units: 'imperial', gridSize: 3 * 2.54 })
    ui().setGridSize(10)
    expect(ui().gridSize).toBe(3 * 2.54)
    ui().setUnits('metric')
    expect(ui()).toMatchObject({ units: 'metric', gridSize: 10 })
    expect(useLayoutStore.getState()).toMatchObject({ scene, history })
  })

  it('counts the requests to recenter the view, without saving them', () => {
    ui().requestFit()
    ui().requestFit()
    expect(ui().fitRequest).toBe(2)
    expect(localStorage.getItem(UI_STORAGE_KEY)).not.toContain('fitRequest')
  })

  it('tracks a catalog drag and its drop target, without saving it', () => {
    ui().setCatalogDropTarget({ x: 1, y: 2 })
    expect(ui().catalogDrag).toBeNull()
    ui().startCatalogDrag({ template: 3 })
    expect(ui().catalogDrag).toEqual({ source: { template: 3 }, target: null })
    ui().setCatalogDropTarget({ x: 120, y: 80 })
    expect(ui().catalogDrag?.target).toEqual({ x: 120, y: 80 })
    const drag = ui().catalogDrag
    ui().setCatalogDropTarget({ x: 120, y: 80 })
    expect(ui().catalogDrag).toBe(drag)
    expect(localStorage.getItem(UI_STORAGE_KEY)).not.toContain('catalogDrag')
    ui().endCatalogDrag()
    expect(ui().catalogDrag).toBeNull()
  })

  it('filters the catalog by tab, text and categories', () => {
    ui().setCatalogTab('templates')
    ui().setCatalogQuery('bed')
    ui().toggleCategory('seating')
    ui().toggleCategory('table')
    ui().toggleCategory('seating')
    expect(ui()).toMatchObject({ catalogTab: 'templates', catalogQuery: 'bed', catalogCategories: ['table'] })
    ui().showAllCategories()
    expect(ui().catalogCategories).toEqual([])
  })

  it('comes back to all categories once every one is selected', () => {
    for (const c of ['seating', 'sleeping', 'storage', 'table', 'decor', 'other'] as const) ui().toggleCategory(c)
    expect(ui().catalogCategories).toEqual([])
  })

  it('folds and unfolds the panels', () => {
    ui().togglePanel('catalog')
    expect(ui().collapsedPanels).toEqual({ inspector: false, catalog: true })
    ui().togglePanel('catalog')
    expect(ui().collapsedPanels.catalog).toBe(false)
  })

  it('drops the selection when the selected furniture disappears, also after an undo', () => {
    const layout = useLayoutStore.getState()
    const id = layout.duplicateInstance(layout.scene.layouts[0].instances[0].id) ?? ''
    ui().select({ kind: 'furniture', id })
    useLayoutStore.getState().rotateInstance(id, 15)
    expect(ui().selection).toEqual({ kind: 'furniture', id })
    useLayoutStore.getState().undo()
    useLayoutStore.getState().undo()
    expect(ui().selection).toBeNull()
  })

  it('opens and closes one dialog at a time, without saving it', () => {
    ui().openDialog({ type: 'room' })
    ui().openDialog({ type: 'new-furniture', template: 2 })
    expect(ui().dialog).toEqual({ type: 'new-furniture', template: 2 })
    expect(localStorage.getItem(UI_STORAGE_KEY)).not.toContain('dialog')
    ui().closeDialog()
    expect(ui().dialog).toBeNull()
  })

  it('closes the furniture form when its model disappears', () => {
    const modelId = useLayoutStore.getState().scene.models[0].id
    ui().openDialog({ type: 'edit-furniture', modelId })
    useLayoutStore.getState().updateModel(modelId, { name: 'Renamed' })
    expect(ui().dialog).not.toBeNull()
    useLayoutStore.getState().deleteModel(modelId)
    expect(ui().dialog).toBeNull()
  })

  it('shows a flash message until it is cleared, unless a newer one replaced it', () => {
    ui().showFlash('First')
    const first = ui().flash?.id ?? -1
    ui().showFlash('First')
    expect(ui().flash?.id).not.toBe(first)
    ui().clearFlash(first)
    expect(ui().flash?.message).toBe('First')
    ui().clearFlash(ui().flash?.id ?? -1)
    expect(ui().flash).toBeNull()
  })

  it('saves only the units, the grid size and the folded panels', () => {
    ui().setGridSize(50)
    ui().togglePanel('inspector')
    ui().setViewMode('3d')
    const saved = JSON.parse(localStorage.getItem(UI_STORAGE_KEY) ?? 'null')
    expect(saved.state).toEqual({ units: 'metric', gridSize: 50, collapsedPanels: { inspector: true, catalog: false } })
  })

  it('reloads valid preferences and ignores invalid ones', async () => {
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ state: { gridSize: 5, collapsedPanels: { inspector: true, catalog: true } }, version: 1 }))
    await useUiStore.persist.rehydrate()
    // Saved before the units could be picked.
    expect(ui()).toMatchObject({ units: 'metric', gridSize: 5, collapsedPanels: { inspector: true, catalog: true } })

    useUiStore.setState(initialUi, true)
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ state: { gridSize: 7, collapsedPanels: {} }, version: 1 }))
    await useUiStore.persist.rehydrate()
    expect(ui()).toMatchObject({ gridSize: 10, collapsedPanels: { inspector: false, catalog: false } })
  })

  it.each(GRID_SIZES.imperial)('reloads imperial units with their grid of %d cm', async (gridSize) => {
    ui().setUnits('imperial')
    ui().setGridSize(gridSize)
    const saved = localStorage.getItem(UI_STORAGE_KEY) ?? ''
    useUiStore.setState(initialUi, true)
    localStorage.setItem(UI_STORAGE_KEY, saved)
    await useUiStore.persist.rehydrate()
    expect(ui()).toMatchObject({ units: 'imperial', gridSize })
  })

  it('ignores a grid size that does not belong to the saved units', async () => {
    localStorage.setItem(
      UI_STORAGE_KEY,
      JSON.stringify({ state: { units: 'imperial', gridSize: 10, collapsedPanels: { inspector: true, catalog: true } }, version: 1 }),
    )
    await useUiStore.persist.rehydrate()
    expect(ui()).toMatchObject({ units: 'metric', gridSize: 10, collapsedPanels: { inspector: false, catalog: false } })
  })
})
