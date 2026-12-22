import type { Units } from '@/lib/units'
import { useUiStore } from './ui-store'

/** The units the user picked for lengths; format and read them with lib/units. */
export const useUnits = (): Units => useUiStore((s) => s.units)
