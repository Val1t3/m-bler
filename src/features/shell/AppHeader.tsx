import { Sofa } from 'lucide-react'
import type { ReactNode } from 'react'

interface AppHeaderProps {
  roomName?: string
  /** Buttons shown next to the title (New room). */
  primaryActions?: ReactNode
  /** Buttons shown on the right (undo, redo, export). */
  secondaryActions?: ReactNode
}

export function AppHeader({ roomName, primaryActions, secondaryActions }: AppHeaderProps) {
  return (
    <>
      <div className="flex items-center gap-1.5 rounded-full bg-card/90 p-1.5 shadow-panel">
        <span className="grid size-[38px] flex-none place-items-center rounded-full bg-warm text-white">
          <Sofa className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mr-2 ml-1 text-[21px] leading-none whitespace-nowrap">
          m-bler{roomName ? <span className="font-medium text-muted-foreground">{` · ${roomName}`}</span> : null}
        </h1>
        {primaryActions}
      </div>
      <span className="flex-1" />
      {secondaryActions ? (
        <div className="flex items-center gap-1.5 rounded-full bg-card/90 p-1.5 shadow-panel">{secondaryActions}</div>
      ) : null}
    </>
  )
}
