import { useUiStore, type Tool } from '@/store/ui-store'

const HINTS: Record<Tool, string> = {
  select: 'Wheel: zoom · drag the background: pan · Alt: no snapping',
  wall: 'Drag on the plan to draw a wall · Shift: 45° angles · Alt: no snapping · Escape: done',
  'half-wall': 'Drag to draw a half wall (110 cm high, adjustable) · Shift: 45° angles · Alt: no snapping · Escape: done',
  'curved-wall': 'Drag from one end to the other, then pull the middle handle to bend the wall · Escape: done',
  window: 'Click a wall of the room or a full wall to place a window · Alt: no snapping · Escape: done',
  door: 'Click a wall of the room or a full wall to place a door · Alt: no snapping · Escape: done',
}

/** How to use the active tool on the plan; hidden with the plan. */
export function PlanHint() {
  const tool = useUiStore((s) => s.tool)
  const viewMode = useUiStore((s) => s.viewMode)
  if (viewMode === '3d') return null
  return (
    <small className="basis-full text-center text-[13px] text-muted-foreground">
      {viewMode === 'both' && '2D plan · '}
      {HINTS[tool]}
    </small>
  )
}
