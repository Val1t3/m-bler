import { formatGridSize } from '@/lib/units'
import { GRID_SIZES, useUiStore } from '@/store/ui-store'
import { useUnits } from '@/store/use-units'

/** Grid size picker, in the bottom-left corner of the plan: also the snapping step. */
export function GridSizeSelect() {
  const units = useUnits()
  const gridSize = useUiStore((s) => s.gridSize)
  const setGridSize = useUiStore((s) => s.setGridSize)
  return (
    <label className="absolute bottom-2.5 left-3 flex cursor-pointer items-center gap-0.5 rounded-full bg-card/90 py-0.5 pr-1 pl-3 text-[13px] text-muted-foreground shadow-panel">
      2D plan · 1 square =
      <select
        aria-label="Size of a grid square"
        title="Change the size of a grid square"
        className="min-h-7 cursor-pointer rounded-full bg-transparent px-1 font-extrabold text-foreground"
        value={gridSize}
        onChange={(e) => setGridSize(Number(e.target.value))}
      >
        {GRID_SIZES[units].map((size) => (
          <option key={size} value={size}>
            {formatGridSize(size, units)}
          </option>
        ))}
      </select>
    </label>
  )
}
