import { useState } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import type { RoomDraft } from '@/domain/room'
import { currentLayoutOf } from '@/domain/scene'
import { pluralize } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/store/ui-store'
import { DIALOG_CLASS } from './dialog-styles'
import { EmptyRoomForm } from './EmptyRoomForm'
import type { PreparedPhoto } from './photo-files'
import { PhotoRoomSteps } from './PhotoRoomSteps'
import { RoomStartChoice, type RoomStart } from './RoomStartChoice'
import { usePhotoRoom } from './usePhotoRoom'
import { useReturnFocus } from './useReturnFocus'

/** Shows the new room: nothing selected, the views fitted to it, the dialog closed. */
function showNewRoom() {
  const ui = useUiStore.getState()
  ui.select(null)
  ui.requestFit()
  ui.closeDialog()
}

/** "New room": an empty rectangle, or a room that Claude rebuilds from photos. Both replace the whole scene. */
export function RoomDialog() {
  const closeDialog = useUiStore((s) => s.closeDialog)
  const returnFocus = useReturnFocus()
  const [start, setStart] = useState<RoomStart>()
  const [values, setValues] = useState<RoomDraft>({ name: 'My room', length: 420, width: 360, height: 250 })
  const [photos, setPhotos] = useState<readonly PreparedPhoto[]>([])
  const photoRoom = usePhotoRoom((scene) => {
    showNewRoom()
    const placed = pluralize(currentLayoutOf(scene).instances.length, 'piece')
    useUiStore.getState().showFlash(`${placed} placed from your photos: check the positions and the sizes.`)
  })
  const working = photoRoom.step.type === 'analyzing' || photoRoom.step.type === 'generating'

  return (
    // Escape first stops Claude, and only then closes the dialog.
    <Dialog open onOpenChange={(open) => !open && (working ? photoRoom.cancel() : closeDialog())}>
      <DialogContent
        className={cn(DIALOG_CLASS, start === 'photos' && 'sm:max-w-[560px]')}
        showCloseButton={false}
        // A click beside the dialog must not throw the photos and the measurements away.
        onInteractOutside={(e) => start === 'photos' && e.preventDefault()}
        {...returnFocus}
      >
        <DialogTitle className="text-2xl">New room</DialogTitle>
        {start === undefined && <RoomStartChoice onChoose={setStart} onCancel={closeDialog} />}
        {start === 'empty' && <EmptyRoomForm values={values} onChange={setValues} onBack={() => setStart(undefined)} onDone={showNewRoom} />}
        {start === 'photos' && (
          <PhotoRoomSteps
            photoRoom={photoRoom}
            values={values}
            onChange={setValues}
            photos={photos}
            onPhotosChange={setPhotos}
            onBack={() => setStart(undefined)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
