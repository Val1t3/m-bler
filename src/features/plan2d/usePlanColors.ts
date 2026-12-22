import { useThemeColors } from '@/lib/theme-colors'

/** Theme tokens of src/index.css that the plan draws with. */
const TOKENS = {
  wall: '--wall',
  floor: '--floor',
  window: '--window',
  windowOutline: '--window-outline',
  door: '--door',
  doorOutline: '--door-outline',
  grid: '--grid',
  gridMajor: '--grid-major',
  primary: '--primary',
  destructive: '--destructive',
  warn: '--warn',
  muted: '--muted-foreground',
  foreground: '--foreground',
  background: '--background',
  furnitureOutline: '--furniture-outline',
  furnitureFront: '--furniture-front',
  furnitureLabel: '--furniture-label',
  furnitureLabelHalo: '--furniture-label-halo',
  conflictOutline: '--conflict-outline',
} as const

export type PlanColors = Record<keyof typeof TOKENS, string>

/** Theme colors for the shapes of the plan. */
export function usePlanColors(): PlanColors {
  return useThemeColors(TOKENS)
}
