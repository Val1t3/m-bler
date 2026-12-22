import { ImagePlus, X } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { WithTooltip } from '@/components/WithTooltip'
import { Button } from '@/components/ui/button'
import { PHOTO_LIMITS } from '@/domain/photo-room'
import { cn } from '@/lib/utils'
import type { PreparedPhoto } from './photo-files'

interface PhotoDropzoneProps {
  photos: readonly PreparedPhoto[]
  /** Photos are being read. */
  busy: boolean
  onAdd: (files: File[]) => void
  onRemove: (id: string) => void
}

/** Where photos are dropped or picked, with a thumbnail of each one. */
export function PhotoDropzone({ photos, busy, onAdd, onRemove }: PhotoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const { max } = PHOTO_LIMITS.count
  const full = photos.length >= max

  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    onAdd([...e.dataTransfer.files])
  }

  return (
    <div
      role="group"
      aria-label="Photos of the room"
      className={cn('grid gap-3 rounded-2xl border-2 border-dashed border-input p-4', over && 'border-primary bg-accent text-accent-foreground')}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      {photos.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-4 gap-2 p-0">
          {photos.map(({ id, name, url }) => (
            <li key={id} className="relative">
              <img src={url} alt={name} className="aspect-square w-full rounded-lg object-cover" />
              <WithTooltip tooltip="Remove this photo">
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label={`Remove ${name}`}
                  className="absolute top-1 right-1 size-6 rounded-full"
                  onClick={() => onRemove(id)}
                >
                  <X aria-hidden />
                </Button>
              </WithTooltip>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2 text-[13px]">
        <Button type="button" variant="outline" className="rounded-full" disabled={busy || full} onClick={() => inputRef.current?.click()}>
          <ImagePlus aria-hidden />
          {busy ? 'Reading the photos…' : 'Browse photos'}
        </Button>
        <span>{full ? `${max} photos at most.` : `or drop them here (1 to ${max})`}</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        aria-label="Photos"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          onAdd([...(e.target.files ?? [])])
          // So that a photo just removed can be picked again.
          e.target.value = ''
        }}
      />
    </div>
  )
}
