import { memo, useMemo } from 'react'
import type { Opening } from '@/domain/opening'
import type { Wall } from '@/domain/wall'
import { interiorWallGeometry } from './geometry'
import { SelectableSolid } from './SelectableSolid'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

interface InteriorWall3DProps {
  wall: Wall
  /** Ceiling height of the room, in cm. */
  roomHeight: number
  /** The windows and doors cut out of it; the same array until they change. */
  openings?: readonly Opening[]
  selected: boolean
  colors: SceneColors
}

/** An interior wall, straight or curved; half and curved walls are a little darker than full ones. */
export const InteriorWall3D = memo(function InteriorWall3D({ wall, roomHeight, openings, selected, colors }: InteriorWall3DProps) {
  const body = useMemo(() => interiorWallGeometry(wall, roomHeight, openings), [wall, roomHeight, openings])
  useDisposable(body)
  return (
    <SelectableSolid
      kind="wall"
      id={wall.id}
      geometry={body}
      color={wall.type === 'full' ? colors.wall : colors.partition}
      roughness={0.9}
      selected={selected}
      colors={colors}
    />
  )
})
