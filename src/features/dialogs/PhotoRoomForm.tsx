import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { PHOTO_LIMITS } from '@/domain/photo-room'
import type { RoomDraft } from '@/domain/room'
import { LENGTH_NOTES } from '@/lib/units'
import { useUnits } from '@/store/use-units'
import { FormError } from './FormError'
import { preparePhoto, type PreparedPhoto } from './photo-files'
import { PhotoDropzone } from './PhotoDropzone'
import { RoomFields } from './RoomFields'

interface PhotoRoomFormProps {
  values: RoomDraft
  onChange: (values: RoomDraft) => void
  photos: readonly PreparedPhoto[]
  onPhotosChange: (update: (photos: readonly PreparedPhoto[]) => readonly PreparedPhoto[]) => void
  /** Why the last analysis failed, if it did. */
  error: string | undefined
  onBack: () => void
  onSubmit: () => void
}

const { max } = PHOTO_LIMITS.count

/** "From photos", first form: the photos and the dimensions of the room. */
export function PhotoRoomForm({ values, onChange, photos, onPhotosChange, error, onBack, onSubmit }: PhotoRoomFormProps) {
  const units = useUnits()
  const [reading, setReading] = useState(false)
  const [photoError, setPhotoError] = useState<string>()

  const add = async (files: File[]) => {
    if (reading || files.length === 0) return
    const room = max - photos.length
    setReading(true)
    const results = await Promise.allSettled(files.slice(0, room).map(preparePhoto))
    // Cut again here: the user may have left the form and added others while these were read.
    onPhotosChange((current) => [...current, ...results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))].slice(0, max))
    const failed = results.find((r) => r.status === 'rejected')
    const failure = failed && (failed.reason instanceof Error ? failed.reason.message : String(failed.reason))
    setPhotoError(failure ?? (files.length > room ? `Only ${max} photos can be used: the last ones were left out.` : undefined))
    setReading(false)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (photos.length === 0) return setPhotoError('Add at least one photo of the room.')
    setPhotoError(undefined)
    onSubmit()
  }

  return (
    <form className="grid gap-2.5" onSubmit={submit} noValidate>
      <PhotoDropzone
        photos={photos}
        busy={reading}
        onAdd={(files) => void add(files)}
        onRemove={(id) => onPhotosChange((current) => current.filter((p) => p.id !== id))}
      />
      <RoomFields values={values} onChange={onChange} />
      <DialogDescription className="text-[13px]">
        Take photos from the corners, so that every wall is visible. They are sent to Anthropic through your Claude account, without their location.
        {units === 'imperial' && ` ${LENGTH_NOTES.imperial}`}
      </DialogDescription>
      <FormError message={photoError ?? error} />
      <DialogFooter>
        <Button type="button" variant="outline" className="rounded-full" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" className="rounded-full" disabled={reading}>
          Analyze the photos
        </Button>
      </DialogFooter>
    </form>
  )
}
