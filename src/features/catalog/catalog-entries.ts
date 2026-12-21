import { TEMPLATE_PREVIEWS, type ModelPreview } from '@/domain/catalog'
import type { Category, FurnitureModel } from '@/domain/furniture-model'
import type { PlacementSource } from '@/store/layout-store'
import type { CatalogTab } from '@/store/ui-store'

/** One thumbnail of the catalog tray. */
export interface CatalogEntry {
  /** Stable React key: `model:<id>` or `template:<index>`. */
  key: string
  source: PlacementSource
  model: ModelPreview
  /** Pieces of this model placed in the current layout (always 0 for a template). */
  count: number
}

/** The entries of a tab: the user's models with their counts, or the templates. */
export function catalogEntries(
  tab: CatalogTab,
  models: readonly FurnitureModel[],
  counts: ReadonlyMap<string, number>,
): CatalogEntry[] {
  if (tab === 'templates') {
    return TEMPLATE_PREVIEWS.map((model, index) => ({ key: `template:${index}`, source: { template: index }, model, count: 0 }))
  }
  return models.map((model) => ({ key: `model:${model.id}`, source: { modelId: model.id }, model, count: counts.get(model.id) ?? 0 }))
}

/** Entries whose name contains the query (case ignored) and whose category is shown (none selected: all). */
export function filterEntries(entries: readonly CatalogEntry[], query: string, categories: readonly Category[]): CatalogEntry[] {
  const q = query.trim().toLowerCase()
  return entries.filter(
    (e) => e.model.name.toLowerCase().includes(q) && (categories.length === 0 || categories.includes(e.model.category)),
  )
}
