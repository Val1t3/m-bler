import { Camera, SquareDashed, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter } from '@/components/ui/dialog'

export type RoomStart = 'empty' | 'photos'

const CHOICES: readonly { start: RoomStart; icon: LucideIcon; title: string; text: string }[] = [
  { start: 'empty', icon: SquareDashed, title: 'Start from scratch', text: 'An empty room with your dimensions. You add the walls and the furniture.' },
  { start: 'photos', icon: Camera, title: 'From photos', text: 'Claude recognizes your furniture on photos of the room and places it for you.' },
]

interface RoomStartChoiceProps {
  onChoose: (start: RoomStart) => void
  onCancel: () => void
}

/** First step of "New room": an empty room, or one rebuilt from photos. */
export function RoomStartChoice({ onChoose, onCancel }: RoomStartChoiceProps) {
  return (
    <>
      <DialogDescription className="text-[13px]">The new room replaces the current one and its catalog. You can undo it.</DialogDescription>
      <div className="grid gap-3 sm:grid-cols-2">
        {CHOICES.map(({ start, icon: Icon, title, text }) => (
          <button
            key={start}
            type="button"
            aria-label={title}
            aria-describedby={`room-start-${start}`}
            className="grid cursor-pointer content-start gap-2 rounded-2xl border-2 border-input bg-card p-4 text-left transition-colors hover:border-primary hover:bg-accent hover:text-accent-foreground"
            onClick={() => onChoose(start)}
          >
            <Icon aria-hidden className="size-7" />
            <span className="font-display text-lg leading-tight">{title}</span>
            <span id={`room-start-${start}`} className="text-[13px]">
              {text}
            </span>
          </button>
        ))}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" className="rounded-full" onClick={onCancel}>
          Cancel
        </Button>
      </DialogFooter>
    </>
  )
}
