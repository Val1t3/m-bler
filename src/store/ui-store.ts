import { z } from 'zod'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { CATEGORY_IDS, type Category } from '@/domain/furniture-model'
import type { OpeningType } from '@/domain/opening'
import type { WallType } from '@/domain/wall'
import { CM_PER_INCH, UNITS, type Units } from '@/lib/units'
import { useLayoutStore, type PlacementSource } from './layout-store'
import { selectionExists } from './selectors'

/** localStorage key of the saved interface preferences (units, grid size, collapsed panels). */
export const UI_STORAGE_KEY = 'mobler-ui-v1'

/** Plan tools: select and move, draw a full / half / curved wall, place a window or a door. */
export const TOOLS = ['select', 'wall', 'half-wall', 'curved-wall', 'window', 'door'] as const
export type Tool = (typeof TOOLS)[number]

/** The type of wall each drawing tool builds; the other tools draw no wall. */
export const WALL_TOOL_TYPES: Readonly<Partial<Record<Tool, WallType>>> = {
  wall: 'full',
  'half-wall': 'half',
  'curved-wall': 'curved',
}

/** What each placement tool sets in a wall; the other tools place nothing. */
export const OPENING_TOOL_TYPES: Readonly<Partial<Record<Tool, OpeningType>>> = { window: 'window', door: 'door' }

/** The 2D plan alone, the plan and the 3D view side by side, or the 3D view alone. */
export const VIEW_MODES = ['2d', 'both', '3d'] as const
export type ViewMode = (typeof VIEW_MODES)[number]

/**
 * The view shown when the app opens, for a page width in pixels: the plan and the 3D view, except
 * when the properties panel leaves too little room for two views side by side. At 1000 px and
 * below, the page is one column (see `.app-shell` in index.css) and the views are stacked.
 */
export function defaultViewMode(pageWidth: number): ViewMode {
  return pageWidth > 1000 && pageWidth < 1300 ? '2d' : 'both'
}

/** Grid sizes offered on the plan, in cm: round numbers of centimeters, or of inches (1/2 to 24). */
export const GRID_SIZES: Readonly<Record<Units, readonly number[]>> = {
  metric: [1, 2, 5, 10, 20, 25, 50, 100],
  imperial: [0.5, 1, 2, 3, 6, 12, 24].map((inches) => inches * CM_PER_INCH),
}

/** The grid size offered with `units` that is closest to `size`, in cm. */
const closestGridSize = (size: number, units: Units): number =>
  GRID_SIZES[units].reduce((best, s) => (Math.abs(s - size) < Math.abs(best - size) ? s : best))

/** Catalog tabs: the user's furniture, or the ready-made templates. */
export const CATALOG_TABS = ['mine', 'templates'] as const
export type CatalogTab = (typeof CATALOG_TABS)[number]

export const PANELS = ['inspector', 'catalog'] as const
export type Panel = (typeof PANELS)[number]

/** What is selected on the plan: a piece of furniture (instance id), an interior wall, or a window or door (`opening`). */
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

/**
 * The dialog to show, if any. Several features open the same dialog (the furniture form from
 * the catalog, the plan and the inspector), and features never import each other, so the
 * request lives here and the dialogs feature renders it.
 */
export type DialogRequest =
  | { type: 'room' }
  | { type: 'export' }
  /** A new piece of furniture, blank or prefilled from TEMPLATES[template]. */
  | { type: 'new-furniture'; template?: number }
  /** Edit a model of the catalog. */
  | { type: 'edit-furniture'; modelId: string }

/** A short message shown in the status bar, e.g. a warning after an action. */
export interface Flash {
  message: string
  /** Changes with every message, so that showing the same text again restarts its timer. */
  id: number
}

/** The saved preferences, validated on load like any data from localStorage. */
const UiPrefsSchema = z
  .object({
    // Absent from the preferences saved before the units could be picked.
    units: z.enum(UNITS).default('metric'),
    gridSize: z.number(),
    collapsedPanels: z.object({ inspector: z.boolean(), catalog: z.boolean() }),
  })
  .refine((prefs) => GRID_SIZES[prefs.units].includes(prefs.gridSize))

interface UiState {
  selection: Selection | null
  tool: Tool
  /** Starts from `defaultViewMode`; not persisted, since it depends on the screen. */
  viewMode: ViewMode
  /** Units lengths are shown and typed in; the scene stays in cm. Persisted. */
  units: Units
  /** Grid size of the plan, in cm, one of GRID_SIZES for the units; also the snapping step. Persisted. */
  gridSize: number
  catalogTab: CatalogTab
  catalogQuery: string
  /** Categories shown in the catalog; empty means all. */
  catalogCategories: readonly Category[]
  /** Panels the user folded away. Persisted. */
  collapsedPanels: Readonly<Record<Panel, boolean>>
  /** The catalog drag in progress, if any. */
  catalogDrag: CatalogDrag | null
  /** Bumped by "Recenter": the plan and the 3D view fit the room again when it changes. */
  fitRequest: number
  dialog: DialogRequest | null
  flash: Flash | null

  select: (selection: Selection | null) => void
  /** The building tools work on the plan: picking one shows it next to the 3D view if it was hidden. */
  setTool: (tool: Tool) => void
  /** Hiding the plan goes back to the select tool. */
  setViewMode: (mode: ViewMode) => void
  /** The grid takes the closest size offered with the new units. */
  setUnits: (units: Units) => void
  /** Ignores a size that is not one of GRID_SIZES for the current units. */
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
  openDialog: (dialog: DialogRequest) => void
  closeDialog: () => void
  showFlash: (message: string) => void
  /** Hides the flash message, unless another one replaced it in the meantime. */
  clearFlash: (id: number) => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      selection: null,
      tool: 'select',
      viewMode: defaultViewMode(window.innerWidth),
      units: 'metric',
      gridSize: 10,
      catalogTab: 'mine',
      catalogQuery: '',
      catalogCategories: [],
      collapsedPanels: { inspector: false, catalog: false },
      catalogDrag: null,
      fitRequest: 0,
      dialog: null,
      flash: null,

      select: (selection) => set({ selection }),
      setTool: (tool) => set((s) => ({ tool, viewMode: tool !== 'select' && s.viewMode === '3d' ? 'both' : s.viewMode })),
      setViewMode: (viewMode) => set((s) => ({ viewMode, tool: viewMode === '3d' ? 'select' : s.tool })),
      setUnits: (units) => set((s) => (units === s.units ? s : { units, gridSize: closestGridSize(s.gridSize, units) })),
      setGridSize: (gridSize) => set((s) => (GRID_SIZES[s.units].includes(gridSize) ? { gridSize } : s)),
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
      openDialog: (dialog) => set({ dialog }),
      closeDialog: () => set({ dialog: null }),
      showFlash: (message) => set((s) => ({ flash: { message, id: (s.flash?.id ?? 0) + 1 } })),
      clearFlash: (id) => set((s) => (s.flash?.id === id ? { flash: null } : s)),
    }),
    {
      name: UI_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ units: s.units, gridSize: s.gridSize, collapsedPanels: s.collapsedPanels }),
      merge: (persisted, current) => {
        const prefs = UiPrefsSchema.safeParse(persisted)
        return prefs.success ? { ...current, ...prefs.data } : current
      },
    },
  ),
)

// An undo, a removal or an import can delete the selected item, or the model being edited:
// drop the selection, or close the dialog, then.
useLayoutStore.subscribe(({ scene }) => {
  const { selection, dialog } = useUiStore.getState()
  if (selection && !selectionExists(scene, selection)) useUiStore.setState({ selection: null })
  if (dialog?.type === 'edit-furniture' && !scene.models.some((m) => m.id === dialog.modelId)) useUiStore.setState({ dialog: null })
})
