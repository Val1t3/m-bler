import { WithTooltip } from '@/components/WithTooltip'
import { UNITS, UNIT_LABELS, type Units } from '@/lib/units'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/store/ui-store'
import { useUnits } from '@/store/use-units'

const TOOLTIPS: Record<Units, string> = { metric: 'Show lengths in centimeters', imperial: 'Show lengths in feet and inches' }

/** Picks the units of every length in the app; the room itself does not change. */
export function UnitsSwitch() {
  const units = useUnits()
  const setUnits = useUiStore((s) => s.setUnits)
  return (
    <div role="group" aria-label="Units" className="flex gap-0.5 rounded-full bg-secondary p-1">
      {UNITS.map((id) => (
        <WithTooltip key={id} tooltip={TOOLTIPS[id]}>
          <button
            type="button"
            aria-pressed={units === id}
            onClick={() => setUnits(id)}
            className={cn(
              'min-h-[30px] rounded-full px-3 text-sm whitespace-nowrap transition-colors',
              units === id ? 'bg-card text-primary shadow-sm' : 'hover:text-primary',
            )}
          >
            {UNIT_LABELS[id]}
          </button>
        </WithTooltip>
      ))}
    </div>
  )
}
