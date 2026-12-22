import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/store/ui-store'
import { FurnitureInspector } from './FurnitureInspector'
import { OpeningInspector } from './OpeningInspector'
import { RoomInspector } from './RoomInspector'
import { WallInspector } from './WallInspector'

const BODY_ID = 'inspector-body'

/**
 * The properties panel: the selected piece of furniture, interior wall or window, or the room
 * when nothing is selected. It folds into a narrow strip (persisted in ui-store).
 */
export function InspectorPanel() {
  const selection = useUiStore((s) => s.selection)
  const collapsed = useUiStore((s) => s.collapsedPanels.inspector)
  const togglePanel = useUiStore((s) => s.togglePanel)
  const toggleLabel = collapsed ? 'Show the properties' : 'Hide the properties'

  return (
    <>
      <div className="mb-2 flex items-center gap-2.5">
        <Button
          variant="outline"
          size="icon"
          className="flex-none rounded-full"
          aria-expanded={!collapsed}
          aria-controls={BODY_ID}
          title={toggleLabel}
          aria-label={toggleLabel}
          onClick={() => togglePanel('inspector')}
        >
          <ChevronRight aria-hidden="true" className={cn('transition-transform', collapsed && 'rotate-180')} />
        </Button>
        <h2 className={cn('text-[15px] text-muted-foreground', collapsed && 'sr-only')}>Properties</h2>
      </div>
      <div id={BODY_ID} hidden={collapsed}>
        {selection?.kind === 'furniture' ? (
          // Keyed by the instance: a new selection starts with fresh drafts and no error.
          <FurnitureInspector key={selection.id} instanceId={selection.id} />
        ) : selection?.kind === 'wall' ? (
          <WallInspector key={selection.id} wallId={selection.id} />
        ) : selection?.kind === 'opening' ? (
          <OpeningInspector key={selection.id} openingId={selection.id} />
        ) : (
          <RoomInspector />
        )}
      </div>
    </>
  )
}
