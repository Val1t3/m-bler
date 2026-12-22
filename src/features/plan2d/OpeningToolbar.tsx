import { ToolbarButton } from './ToolbarButton'
import { ToolbarFrame, type ToolbarPlacement } from './ToolbarFrame'

interface OpeningToolbarProps extends ToolbarPlacement {
  onDuplicate: () => void
  onDelete: () => void
}

/** Quick actions on the selected window, floating under it on the plan. */
export function OpeningToolbar({ anchor, bounds, onDuplicate, onDelete }: OpeningToolbarProps) {
  return (
    <ToolbarFrame anchor={anchor} bounds={bounds} label="Window actions">
      <ToolbarButton tooltip="Duplicate (Ctrl+D)" onClick={onDuplicate}>
        Duplicate
      </ToolbarButton>
      <ToolbarButton destructive tooltip="Delete the window (Delete)" onClick={onDelete}>
        Delete
      </ToolbarButton>
    </ToolbarFrame>
  )
}
