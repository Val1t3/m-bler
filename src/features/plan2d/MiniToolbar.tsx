import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { toolbarPosition, type Size } from './viewport'

/** Rotation of the ↺ / ↻ buttons, in degrees. */
export const TOOLBAR_ROTATION = 15

interface MiniToolbarProps {
  /** Screen point the toolbar hangs under: the middle of the selection's bottom edge, in pixels. */
  anchor: { x: number; y: number }
  /** Size of the plan, to keep the toolbar inside it. */
  bounds: Size
  onRotate: (degrees: number) => void
  onDuplicate: () => void
  onEdit: () => void
  onRemove: () => void
}

const buttonClass = 'h-[34px] rounded-full bg-secondary px-3 text-[13px] font-bold shadow-none hover:bg-accent hover:text-accent-foreground'

/** Quick actions on the selected piece of furniture, floating under it on the plan. */
export function MiniToolbar({ anchor, bounds, onRotate, onDuplicate, onEdit, onRemove }: MiniToolbarProps) {
  // Its own width, measured once rendered, keeps it from overflowing the plan's sides.
  const [width, setWidth] = useState(0)
  const { left, top } = toolbarPosition(anchor, bounds, width)
  return (
    <div
      ref={(el) => {
        if (el) setWidth(el.offsetWidth)
      }}
      role="toolbar"
      aria-label="Furniture actions"
      className="absolute z-10 flex -translate-x-1/2 gap-1 rounded-full bg-card p-[5px] shadow-panel"
      style={{ left, top }}
    >
      <Button
        className={buttonClass}
        variant="secondary"
        title="Rotate by -15° (key ,)"
        aria-label="Rotate left by 15°"
        onClick={() => onRotate(-TOOLBAR_ROTATION)}
      >
        ↺ 15°
      </Button>
      <Button
        className={buttonClass}
        variant="secondary"
        title="Rotate by +15° (key ;)"
        aria-label="Rotate right by 15°"
        onClick={() => onRotate(TOOLBAR_ROTATION)}
      >
        ↻ 15°
      </Button>
      <Button className={buttonClass} variant="secondary" title="Duplicate (Ctrl+D)" onClick={onDuplicate}>
        Duplicate
      </Button>
      <Button className={buttonClass} variant="secondary" title="Edit this furniture in the catalog" onClick={onEdit}>
        Edit
      </Button>
      <Button className={`${buttonClass} text-destructive hover:text-destructive`} variant="secondary" title="Remove from the room (Delete)" onClick={onRemove}>
        Remove
      </Button>
    </div>
  )
}
