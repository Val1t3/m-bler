import { z } from 'zod'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { CATEGORY_IDS, type Category } from '@/domain/furniture-model'
import { useLayoutStore, type PlacementSource } from './layout-store'
import { selectionExists } from './selectors'

/** localStorage key of the saved interface preferences (grid size, collapsed panels). */
export const UI_STORAGE_KEY = 'mobler-ui-v1'

/** Plan tools: select and move, draw a full / half / curved wall, place a window. */
export const TOOLS = ['select', 'wall', 'half-wall', 'curved-wall', 'window'] as const
export type Tool = (typeof TOOLS)[number]

/** The 2D plan alone, the plan and the 3D view side by side, or the 3D view alone. */
export const VIEW_MODES = ['2d', 'both', '3d'] as const
export type ViewMode = (typeof VIEW_MODES)[number]

/** Grid sizes offered on the plan, in cm. */
export const GRID_SIZES = [1, 2, 5, 10, 20, 25, 50, 100] as const
export type GridSize = (typeof GRID_SIZES)[number]

/** Catalog tabs: the user's furniture, or the ready-made templates. */
export const CATALOG_TABS = ['mine', 'templates'] as const
export type CatalogTab = (typeof CATALOG_TABS)[number]

export const PANELS = ['inspector', 'catalog'] as const
export type Panel = (typeof PANELS)[number]

/** What is selected on the plan: a piece of furniture (instance id), an interior wall or a window. */
export interface Selection {
  kind: 'furniture' | 'wall' | 'opening'
  id: string
}

/**
 * A piece of furniture dragged from the catalog tray onto the plan. It crosses two features,
 * so it lives here: the tray starts and ends the drag, the plan sets the drop target.
 */
export interface CatalogDrag {
  source: PlacementSource
  /** Center of the piece if dropped now, in cm, already snapped; null while the pointer is off the plan. */
  target: { x: number; y: number } | null
}

const isGridSize = (size: number): size is GridSize => (GRID_SIZES as readonly number[]).includes(size)

/** The saved preferences, validated on load like any data from localStorage. */
const UiPrefsSchema = z.object({
  gridSize: z.literal(GRID_SIZES),
  collapsedPanels: z.object({ inspector: z.boolean(), catalog: z.boolean() }),
})

interface UiState {
  selection: Selection | null
  tool: Tool
  viewMode: ViewMode
  /** Grid size of the plan, in cm; also the snapping step. Persisted. */
  gridSize: GridSize
  catalogTab: CatalogTab
  catalogQuery: string
  /** Categories shown in the catalog; empty means all. */
  catalogCategories: readonly Category[]
  /** Panels the user folded away. Persisted. */
  collapsedPanels: Readonly<Record<Panel, boolean>>
  /** The catalog drag in progress, if any. */
  catalogDrag: CatalogDrag | null
  /** Bumped by "Recenter": the plan (and later the 3D view) fit the room again when it changes. */
  fitRequest: number

  select: (selection: Selection | null) => void
  setTool: (tool: Tool) => void
  setViewMode: (mode: ViewMode) => void
  /** Ignores a size that is not one of GRID_SIZES. */
  setGridSize: (size: number) => void
  setCatalogTab: (tab: CatalogTab) => void
  setCatalogQuery: (query: string) => void
  /** Shows or hides a category; selecting every category comes back to "all". */
  toggleCategory: (category: Category) => void
  showAllCategories: () => void
  togglePanel: (panel: Panel) => void
  requestFit: () => void
  startCatalogDrag: (source: PlacementSource) => void
  /** Ignored when no catalog drag is in progress. */
  setCatalogDropTarget: (target: { x: number; y: number } | null) => void
  /** Ends (or cancels) the catalog drag; the caller places the piece first if it was dropped. */
  endCatalogDrag: () => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      selection: null,
      tool: 'select',
      viewMode: '2d',
      gridSize: 10,
      catalogTab: 'mine',
      catalogQuery: '',
      catalogCategories: [],
      collapsedPanels: { inspector: false, catalog: false },
      catalogDrag: null,
      fitRequest: 0,

      select: (selection) => set({ selection }),
      setTool: (tool) => set({ tool }),
      setViewMode: (viewMode) => set({ viewMode }),
      setGridSize: (size) => {
        if (isGridSize(size)) set({ gridSize: size })
      },
      setCatalogTab: (catalogTab) => set({ catalogTab }),
      setCatalogQuery: (catalogQuery) => set({ catalogQuery }),
      toggleCategory: (category) =>
        set((s) => {
          const shown = s.catalogCategories.includes(category)
            ? s.catalogCategories.filter((c) => c !== category)
            : [...s.catalogCategories, category]
          return { catalogCategories: shown.length === CATEGORY_IDS.length ? [] : shown }
        }),
      showAllCategories: () => set({ catalogCategories: [] }),
      togglePanel: (panel) => set((s) => ({ collapsedPanels: { ...s.collapsedPanels, [panel]: !s.collapsedPanels[panel] } })),
      requestFit: () => set((s) => ({ fitRequest: s.fitRequest + 1 })),
      startCatalogDrag: (source) => set({ catalogDrag: { source, target: null } }),
      setCatalogDropTarget: (target) =>
        set((s) => {
          const current = s.catalogDrag?.target ?? null
          // Same snapped point: keep the state, so the plan does not re-render on every pointer move.
          if (!s.catalogDrag || (current?.x === target?.x && current?.y === target?.y)) return s
          return { catalogDrag: { ...s.catalogDrag, target } }
        }),
      endCatalogDrag: () => set({ catalogDrag: null }),
    }),
    {
      name: UI_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ gridSize: s.gridSize, collapsedPanels: s.collapsedPanels }),
      merge: (persisted, current) => {
        const prefs = UiPrefsSchema.safeParse(persisted)
        return prefs.success ? { ...current, ...prefs.data } : current
      },
    },
  ),
)

// An undo, a removal or an import can delete the selected item: drop the selection then.
useLayoutStore.subscribe(({ scene }) => {
  const { selection } = useUiStore.getState()
  if (selection && !selectionExists(scene, selection)) useUiStore.setState({ selection: null })
})
