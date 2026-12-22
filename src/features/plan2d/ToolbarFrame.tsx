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
  // Its own width, measured once rendered, keeps it from overflowing the plan's sides.
  const [width, setWidth] = useState(0)
  const { left, top } = toolbarPosition(anchor, bounds, width)
  return (
    <div
      ref={(el) => {
        if (el) setWidth(el.offsetWidth)
      }}
      role="toolbar"
      aria-label={label}
      className="absolute z-10 flex -translate-x-1/2 gap-1 rounded-full bg-card p-[5px] shadow-panel"
      style={{ left, top }}
    >
      {children}
    </div>
  )
}
