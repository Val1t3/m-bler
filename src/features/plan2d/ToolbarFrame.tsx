import { useState, type ReactNode } from 'react'
import { toolbarPosition, type Size } from './viewport'

export interface ToolbarPlacement {
  /** Screen point the toolbar hangs under: the middle of the selection's bottom edge, in pixels. */
  anchor: { x: number; y: number }
  /** Size of the plan, to keep the toolbar inside it. */
  bounds: Size
}

/** The floating bar of quick actions under the selection. */
export function ToolbarFrame({ anchor, bounds, label, children }: ToolbarPlacement & { label: string; children: ReactNode }) {
  // Its own size, measured once rendered, keeps it inside the plan.
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const { left, top } = toolbarPosition(anchor, bounds, size)
  return (
    <div
      ref={(el) => {
        if (el && (el.offsetWidth !== size.width || el.offsetHeight !== size.height)) setSize({ width: el.offsetWidth, height: el.offsetHeight })
      }}
      role="toolbar"
      aria-label={label}
      className="absolute z-10 flex w-max max-w-[calc(100%-8px)] -translate-x-1/2 flex-wrap justify-center gap-1 rounded-[22px] bg-card p-[5px] shadow-panel"
      style={{ left, top }}
    >
      {children}
    </div>
  )
}
