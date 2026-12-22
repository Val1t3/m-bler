import { memo, useMemo } from 'react'
import type { HostSegment } from '@/domain/geometry/openings'
import type { Opening } from '@/domain/opening'
import { panelGeometry } from './geometry'
import { SelectableSolid } from './SelectableSolid'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

interface Door3DProps {
  opening: Opening
  /** The wall that holds it. */
  segment: HostSegment
  selected: boolean
  colors: SceneColors
}

/** The leaf of a door, closed, in the hole cut out of its wall. */
export const Door3D = memo(function Door3D({ opening, segment, selected, colors }: Door3DProps) {
  const leaf = useMemo(() => panelGeometry(opening, segment), [opening, segment])
  useDisposable(leaf)
  return (
    <SelectableSolid kind="opening" id={opening.id} geometry={leaf} color={colors.door} roughness={0.7} selected={selected} colors={colors} />
  )
})
