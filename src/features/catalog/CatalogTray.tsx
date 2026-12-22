import { ChevronDown, Pencil, Plus } from 'lucide-react'
import { useMemo, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { WithTooltip } from '@/components/WithTooltip'
import { formatCompactSize } from '@/lib/units'
import { cn } from '@/lib/utils'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstanceCounts, selectModels } from '@/store/selectors'
import { useUiStore, type CatalogTab } from '@/store/ui-store'
import { useUnits } from '@/store/use-units'
import { catalogEntries, filterEntries, type CatalogEntry } from './catalog-entries'
import { CategoryFilter } from './CategoryFilter'
import { FurnitureThumbnail } from './FurnitureThumbnail'
import { useCatalogDrag } from './useCatalogDrag'

const TABS: { id: CatalogTab; label: string }[] = [
  { id: 'mine', label: 'My furniture' },
  { id: 'templates', label: 'Templates' },
]

const BODY_ID = 'catalog-body'

interface CatalogItemProps {
  entry: CatalogEntry
  dragging: boolean
  onPointerDown: (e: PointerEvent<HTMLElement>) => void
  onClick: () => void
  onEdit: () => void
}

function CatalogItem({ entry, dragging, onPointerDown, onClick, onEdit }: CatalogItemProps) {
  const { model, count } = entry
  const units = useUnits()
  const editLabel = 'template' in entry.source ? 'Adjust before adding' : 'Edit'
  return (
    <li className="group relative snap-start">
      <WithTooltip tooltip="Drag onto the plan, or click to place in the middle of the room">
        <button
          type="button"
          className={cn(
            'relative grid size-full cursor-grab content-center justify-items-center gap-0.5 rounded-[20px] bg-secondary px-2 pt-2 pb-1.5 text-center transition-[transform,box-shadow,background-color] hover:-translate-y-0.5 hover:bg-card hover:shadow-panel',
            dragging && 'opacity-45',
          )}
          onPointerDown={onPointerDown}
          onClick={onClick}
        >
          <FurnitureThumbnail model={model} />
          <span className="block max-w-full truncate text-[13px] leading-tight font-extrabold">{model.name}</span>
          <small className="block text-xs whitespace-nowrap text-muted-foreground">{formatCompactSize(model.size, units)}</small>
          {count > 0 && (
            <em
              className="absolute top-1.5 left-1.5 rounded-full bg-warm px-[7px] py-px text-xs font-extrabold text-warm-foreground not-italic"
            >
              <span aria-hidden="true">×{count}</span>
              <span className="sr-only">, {count} placed</span>
            </em>
          )}
        </button>
      </WithTooltip>
      <WithTooltip tooltip={editLabel}>
        <Button
          variant="secondary"
          size="icon"
          aria-label={editLabel}
          className="absolute top-1 right-1 size-[30px] rounded-full bg-card opacity-0 shadow-none group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          onClick={onEdit}
        >
          <Pencil aria-hidden="true" className="size-[15px]" />
        </Button>
      </WithTooltip>
    </li>
  )
}

/**
 * The catalog tray at the bottom of the page, as in build mode: the user's furniture or the
 * templates, searched and filtered by category, on two scrolling rows. Drag a thumbnail
 * onto the plan to place it there, or click it to place it in the middle of the room.
 */
export function CatalogTray() {
  const tab = useUiStore((s) => s.catalogTab)
  const query = useUiStore((s) => s.catalogQuery)
  const categories = useUiStore((s) => s.catalogCategories)
  const collapsed = useUiStore((s) => s.collapsedPanels.catalog)
  const setCatalogTab = useUiStore((s) => s.setCatalogTab)
  const setCatalogQuery = useUiStore((s) => s.setCatalogQuery)
  const togglePanel = useUiStore((s) => s.togglePanel)
  const models = useLayoutStore(selectModels)
  const counts = useLayoutStore(selectInstanceCounts)
  const drag = useCatalogDrag()

  const entries = useMemo(
    () => filterEntries(catalogEntries(tab, models, counts), query, categories),
    [tab, models, counts, query, categories],
  )
  const filtered = query.trim() !== '' || categories.length > 0

  const placeInMiddle = (entry: CatalogEntry) => {
    if (drag.consumeDragClick()) return
    const { gridSize, select } = useUiStore.getState()
    const id = useLayoutStore.getState().placeFurniture(entry.source, { grid: gridSize })
    if (id) select({ kind: 'furniture', id })
  }

  const openDialog = useUiStore((s) => s.openDialog)
  const edit = ({ source }: CatalogEntry) =>
    openDialog('template' in source ? { type: 'new-furniture', template: source.template } : { type: 'edit-furniture', modelId: source.modelId })

  const toggleLabel = collapsed ? 'Show the catalog' : 'Hide the catalog'

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="mr-1 ml-2 text-[21px]">Catalog</h2>
        {!collapsed && (
          <>
            <div role="group" aria-label="Catalog tabs" className="flex gap-0.5 rounded-full bg-secondary p-1">
              {TABS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setCatalogTab(id)}
                  className={cn(
                    'min-h-[34px] rounded-full px-4 text-sm transition-colors',
                    tab === id ? 'bg-card text-primary shadow-sm' : 'hover:text-primary',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <Input
              type="search"
              value={query}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="Search furniture"
              aria-label="Search furniture"
              className="w-auto max-w-60 flex-[1_1_120px] rounded-full bg-card max-sm:max-w-none max-sm:basis-full"
            />
            <p className="m-0 text-[13px] text-muted-foreground max-[1000px]:hidden">
              Drag a thumbnail onto the plan to place the furniture.
            </p>
          </>
        )}
        <span className="flex-1" />
        <Button className="rounded-full" onClick={() => openDialog({ type: 'new-furniture' })}>
          <Plus aria-hidden="true" />
          New furniture
        </Button>
        <WithTooltip tooltip={toggleLabel}>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full bg-card shadow-sm dark:bg-secondary"
            aria-expanded={!collapsed}
            aria-controls={BODY_ID}
            aria-label={toggleLabel}
            onClick={() => togglePanel('catalog')}
          >
            <ChevronDown aria-hidden="true" className={cn('transition-transform', collapsed && 'rotate-180')} />
          </Button>
        </WithTooltip>
      </div>
      <div id={BODY_ID} hidden={collapsed} className="grid h-[220px] grid-cols-[auto_minmax(0,1fr)] gap-3">
        <CategoryFilter />
        <ul
          aria-label="Furniture"
          className="m-0 grid list-none [--focus-offset:-3px] snap-x snap-proximity auto-cols-[134px] grid-flow-col grid-rows-2 gap-2 overflow-x-auto overflow-y-hidden px-0.5 pt-1 pb-2"
        >
          {entries.map((entry) => (
            <CatalogItem
              key={entry.key}
              entry={entry}
              dragging={drag.draggingKey === entry.key}
              onPointerDown={(e) => drag.onPointerDown(entry, e)}
              onClick={() => placeInMiddle(entry)}
              onEdit={() => edit(entry)}
            />
          ))}
          {entries.length === 0 && (
            <li className="col-span-4 row-span-2 self-center p-2 text-sm text-muted-foreground">
              {filtered ? 'No furniture matches.' : 'No furniture yet: start from a template.'}
            </li>
          )}
        </ul>
      </div>
      {drag.chip && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 translate-x-3 translate-y-3 rounded-full bg-primary px-3.5 py-1.5 text-[13px] font-extrabold text-primary-foreground shadow-panel"
          style={{ left: drag.chip.x, top: drag.chip.y }}
        >
          {drag.chip.label}
        </div>
      )}
    </>
  )
}
