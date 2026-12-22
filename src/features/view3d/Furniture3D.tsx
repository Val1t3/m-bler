import { memo, useMemo } from 'react'
import type { FurnitureModel } from '@/domain/furniture-model'
import type { Instance } from '@/domain/instance'
import { safeColor } from '@/lib/color'
import { furnitureGeometry, toScene, toSceneRotation } from './geometry'
import { SelectableSolid } from './SelectableSolid'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

interface Furniture3DProps {
  instance: Instance
  model: FurnitureModel
  selected: boolean
  conflict: boolean
  colors: SceneColors
}

/** A piece of furniture: block, cylinder or corner sofa. Red when it is in conflict. */
export const Furniture3D = memo(function Furniture3D({ instance, model, selected, conflict, colors }: Furniture3DProps) {
  const body = useMemo(() => furnitureGeometry(model), [model])
  useDisposable(body)
  return (
    <SelectableSolid
      kind="furniture"
      id={instance.id}
      geometry={body}
      position={toScene(instance.x, instance.y)}
      rotation={toSceneRotation(instance.rotation)}
      color={conflict ? colors.conflict : safeColor(model.color)}
      roughness={0.75}
      selected={selected}
      colors={colors}
    />
  )
})
