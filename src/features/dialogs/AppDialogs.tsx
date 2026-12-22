import { useUiStore } from '@/store/ui-store'
import { ExportImportDialog } from './ExportImportDialog'
import { FurnitureDialog } from './FurnitureDialog'
import { RoomDialog } from './RoomDialog'

/** Renders the dialog requested in ui-store, if any: each one opens with a fresh form. */
export function AppDialogs() {
  const dialog = useUiStore((s) => s.dialog)
  switch (dialog?.type) {
    case undefined:
      return null
    case 'room':
      return <RoomDialog />
    case 'export':
      return <ExportImportDialog />
    case 'new-furniture':
    case 'edit-furniture':
      return <FurnitureDialog key={JSON.stringify(dialog)} request={dialog} />
    default: {
      const unknown: never = dialog
      return unknown
    }
  }
}
