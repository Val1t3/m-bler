import { cn } from '@/lib/utils'
import { useUiStore, type ViewMode } from '@/store/ui-store'

const MODES: readonly { id: ViewMode; label: string }[] = [
  { id: '2d', label: '2D Plan' },
  { id: 'both', label: '2D + 3D' },
  { id: '3d', label: '3D View' },
]

/** Shows the plan, the 3D view, or both side by side. */
export function ViewModeSwitch() {
  const viewMode = useUiStore((s) => s.viewMode)
  const setViewMode = useUiStore((s) => s.setViewMode)
  return (
    <div role="group" aria-label="View" className="flex gap-1 rounded-full bg-card p-1 shadow-panel">
      {MODES.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={viewMode === id}
          onClick={() => setViewMode(id)}
          className={cn(
            'min-h-9 rounded-full px-4 text-sm transition-colors',
            viewMode === id ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
