import { memo, useMemo } from 'react'
import type { HostSegment } from '@/domain/geometry/openings'
import type { Opening } from '@/domain/opening'
import { panelGeometry } from './geometry'
import { SelectableSolid } from './SelectableSolid'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

interface Window3DProps {
  opening: Opening
  /** The wall that holds it. */
  segment: HostSegment
  selected: boolean
  colors: SceneColors
}

/** The glass of a window, in the hole cut out of its wall. */
export const Window3D = memo(function Window3D({ opening, segment, selected, colors }: Window3DProps) {
  const pane = useMemo(() => panelGeometry(opening, segment), [opening, segment])
  useDisposable(pane)
  return (
    <SelectableSolid kind="opening" id={opening.id} geometry={pane} color={colors.glass} roughness={0.05} opacity={0.35} selected={selected} colors={colors} />
  )
})
