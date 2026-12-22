import { ArrowDownUp, Redo2, Sofa, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WithTooltip } from '@/components/WithTooltip'
import { useLayoutStore } from '@/store/layout-store'
import { selectCanRedo, selectCanUndo, selectRoom } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { UnitsSwitch } from './UnitsSwitch'

/** The top of the page: app and room name, "New room", units, undo / redo and export / import. */
export function AppHeader() {
  const roomName = useLayoutStore((s) => selectRoom(s).name)
  const canUndo = useLayoutStore(selectCanUndo)
  const canRedo = useLayoutStore(selectCanRedo)
  const undo = useLayoutStore((s) => s.undo)
  const redo = useLayoutStore((s) => s.redo)
  const openDialog = useUiStore((s) => s.openDialog)

  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5 rounded-full bg-card/90 p-1.5 shadow-panel">
        <span className="grid size-[38px] flex-none place-items-center rounded-full bg-warm text-white">
          <Sofa className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mr-2 ml-1 truncate text-[21px] leading-tight whitespace-nowrap">
          mobler<span className="font-medium text-muted-foreground">{` · ${roomName}`}</span>
        </h1>
        <Button className="rounded-full" onClick={() => openDialog({ type: 'room' })}>
          New room
        </Button>
      </div>
      <span className="flex-1" />
      <div className="flex flex-wrap items-center gap-1.5 rounded-[28px] bg-card/90 p-1.5 shadow-panel">
        <UnitsSwitch />
        <WithTooltip tooltip="Undo (Ctrl+Z)">
          <Button variant="ghost" size="icon" className="rounded-full" aria-label="Undo" disabled={!canUndo} onClick={undo}>
            <Undo2 aria-hidden="true" />
          </Button>
        </WithTooltip>
        <WithTooltip tooltip="Redo (Ctrl+Shift+Z)">
          <Button variant="ghost" size="icon" className="rounded-full" aria-label="Redo" disabled={!canRedo} onClick={redo}>
            <Redo2 aria-hidden="true" />
          </Button>
        </WithTooltip>
        <WithTooltip tooltip="Export or import the scene as JSON">
          <Button variant="ghost" className="rounded-full" onClick={() => openDialog({ type: 'export' })}>
            <ArrowDownUp aria-hidden="true" />
            Export / import
          </Button>
        </WithTooltip>
      </div>
    </>
  )
}
