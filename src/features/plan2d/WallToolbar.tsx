import { ToolbarButton } from './ToolbarButton'
import { ToolbarFrame, type ToolbarPlacement } from './ToolbarFrame'

interface WallToolbarProps extends ToolbarPlacement {
  /** Curves the wall to its other side; absent for a straight wall. */
  onFlip?: () => void
  onDuplicate: () => void
  onDelete: () => void
}

/** Quick actions on the selected interior wall, floating under it on the plan. */
export function WallToolbar({ anchor, bounds, onFlip, onDuplicate, onDelete }: WallToolbarProps) {
  return (
    <ToolbarFrame anchor={anchor} bounds={bounds} label="Wall actions">
      {onFlip && (
        <ToolbarButton tooltip="Curve to the other side" onClick={onFlip}>
          Flip curve
        </ToolbarButton>
      )}
      <ToolbarButton tooltip="Duplicate (Ctrl+D)" onClick={onDuplicate}>
        Duplicate
      </ToolbarButton>
      <ToolbarButton destructive tooltip="Delete the wall (Delete)" onClick={onDelete}>
        Delete
      </ToolbarButton>
    </ToolbarFrame>
  )
}
