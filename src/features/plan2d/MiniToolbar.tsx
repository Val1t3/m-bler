import { ToolbarButton } from './ToolbarButton'
import { ToolbarFrame, type ToolbarPlacement } from './ToolbarFrame'

/** Rotation of the ↺ / ↻ buttons, in degrees. */
export const TOOLBAR_ROTATION = 15

interface MiniToolbarProps extends ToolbarPlacement {
  onRotate: (degrees: number) => void
  onDuplicate: () => void
  onEdit: () => void
  onRemove: () => void
}

/** Quick actions on the selected piece of furniture, floating under it on the plan. */
export function MiniToolbar({ anchor, bounds, onRotate, onDuplicate, onEdit, onRemove }: MiniToolbarProps) {
  return (
    <ToolbarFrame anchor={anchor} bounds={bounds} label="Furniture actions">
      <ToolbarButton tooltip="Rotate by -15° (key ,)" aria-label="Rotate left by 15°" onClick={() => onRotate(-TOOLBAR_ROTATION)}>
        ↺ 15°
      </ToolbarButton>
      <ToolbarButton tooltip="Rotate by +15° (key ;)" aria-label="Rotate right by 15°" onClick={() => onRotate(TOOLBAR_ROTATION)}>
        ↻ 15°
      </ToolbarButton>
      <ToolbarButton tooltip="Duplicate (Ctrl+D)" onClick={onDuplicate}>
        Duplicate
      </ToolbarButton>
      <ToolbarButton tooltip="Edit this furniture in the catalog" onClick={onEdit}>
        Edit
      </ToolbarButton>
      <ToolbarButton destructive tooltip="Remove from the room (Delete)" onClick={onRemove}>
        Remove
      </ToolbarButton>
    </ToolbarFrame>
  )
}
