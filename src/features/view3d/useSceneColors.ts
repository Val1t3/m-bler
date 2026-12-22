import { useThemeColors } from '@/lib/theme-colors'

/** Theme tokens of src/index.css that the 3D view draws with. */
const TOKENS = {
  wall: '--view3d-wall',
  partition: '--view3d-partition',
  glass: '--view3d-glass',
  door: '--view3d-door',
  edge: '--view3d-edge',
  selected: '--view3d-selected',
  conflict: '--destructive',
  parquetJoint: '--parquet-joint',
  parquetLight: '--parquet-light',
  parquetDark: '--parquet-dark',
  sky: '--light-sky',
  ground: '--light-ground',
  sun: '--light-sun',
} as const

export type SceneColors = Record<keyof typeof TOKENS, string>

/** Theme colors for the materials and the lights of the 3D view. */
export function useSceneColors(): SceneColors {
  return useThemeColors(TOKENS)
}
