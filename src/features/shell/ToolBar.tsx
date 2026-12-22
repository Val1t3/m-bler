import { DoorOpen, Grid2x2, MousePointer2, RectangleVertical, Spline, SquareSplitVertical, type LucideIcon } from 'lucide-react'
import { WithTooltip } from '@/components/WithTooltip'
import { cn } from '@/lib/utils'
import { useUiStore, type Tool } from '@/store/ui-store'

/** The tools of the plan. */
const TOOL_BUTTONS: readonly { id: Tool; label: string; tooltip: string; icon: LucideIcon }[] = [
  { id: 'select', label: 'Select', tooltip: 'Select and move (Escape)', icon: MousePointer2 },
  { id: 'wall', label: 'Wall', tooltip: 'Draw a full-height wall', icon: RectangleVertical },
  { id: 'half-wall', label: 'Half wall', tooltip: 'Draw a half wall (counter, open kitchen)', icon: SquareSplitVertical },
  { id: 'curved-wall', label: 'Curved', tooltip: 'Draw a curved wall', icon: Spline },
  { id: 'window', label: 'Window', tooltip: 'Place a window in a wall', icon: Grid2x2 },
  { id: 'door', label: 'Door', tooltip: 'Place a door in a wall', icon: DoorOpen },
]

/** What a press on the plan does: select and move, draw a wall, or place a window or a door. */
export function ToolBar() {
  const tool = useUiStore((s) => s.tool)
  const setTool = useUiStore((s) => s.setTool)
  return (
    <div role="group" aria-label="Tools" className="flex flex-wrap gap-1 rounded-3xl bg-card p-1 shadow-panel">
      {TOOL_BUTTONS.map(({ id, label, tooltip, icon: Icon }) => (
        <WithTooltip key={id} tooltip={tooltip}>
          <button
            type="button"
            aria-pressed={tool === id}
            onClick={() => setTool(id)}
            className={cn(
              'flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm transition-colors',
              tool === id ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </button>
        </WithTooltip>
      ))}
    </div>
  )
}
