import type { OpeningType } from '@/domain/opening'
import { ToolbarButton } from './ToolbarButton'
import { ToolbarFrame, type ToolbarPlacement } from './ToolbarFrame'

interface OpeningToolbarProps extends ToolbarPlacement {
  type: OpeningType
  /** Moves the hinges of a door to its other end; absent for a window. */
  onFlip?: () => void
  /** Opens a door to the other side of its wall; absent for a window. */
  onReverse?: () => void
  onDuplicate: () => void
  onDelete: () => void
}

/** Quick actions on the selected window or door, floating under it on the plan. */
export function OpeningToolbar({ anchor, bounds, type, onFlip, onReverse, onDuplicate, onDelete }: OpeningToolbarProps) {
  return (
    <ToolbarFrame anchor={anchor} bounds={bounds} label={type === 'door' ? 'Door actions' : 'Window actions'}>
      {onFlip && (
        <ToolbarButton tooltip="Move the hinges to the other end" onClick={onFlip}>
          Flip hinges
        </ToolbarButton>
      )}
      {onReverse && (
        <ToolbarButton tooltip="Open to the other side of the wall" onClick={onReverse}>
          Flip side
        </ToolbarButton>
      )}
      <ToolbarButton tooltip="Duplicate (Ctrl+D)" onClick={onDuplicate}>
        Duplicate
      </ToolbarButton>
      <ToolbarButton destructive tooltip={`Delete the ${type} (Delete)`} onClick={onDelete}>
        Delete
      </ToolbarButton>
    </ToolbarFrame>
  )
}
