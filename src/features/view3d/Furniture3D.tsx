import type { ThreeEvent } from '@react-three/fiber'
import { memo, useMemo } from 'react'
import { EdgesGeometry } from 'three'
import type { FurnitureModel } from '@/domain/furniture-model'
import type { Instance } from '@/domain/instance'
import { safeColor } from '@/lib/color'
import { useUiStore } from '@/store/ui-store'
import { furnitureGeometry, toScene, toSceneRotation } from './geometry'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

/** Edges are drawn where two faces meet at more than this angle, in degrees: not around a cylinder. */
const EDGE_ANGLE = 25

/** A press that moves more than this, in screen pixels, turns the camera instead of selecting. */
const CLICK_TOLERANCE = 3

/** Lines are hit within one meter by default: only the body of the furniture takes clicks. */
const ignoreRaycast = () => null

interface Furniture3DProps {
  instance: Instance
  model: FurnitureModel
  selected: boolean
  conflict: boolean
  colors: SceneColors
}

/** A piece of furniture: block, cylinder or corner sofa. Red when it is in conflict, tinted when selected; a click selects it. */
export const Furniture3D = memo(function Furniture3D({ instance, model, selected, conflict, colors }: Furniture3DProps) {
  const body = useMemo(() => furnitureGeometry(model), [model])
  const edges = useMemo(() => new EdgesGeometry(body, EDGE_ANGLE), [body])
  useDisposable(body)
  useDisposable(edges)

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    // Only the closest piece under the pointer.
    e.stopPropagation()
    // Shift pans the camera.
    if (e.delta > CLICK_TOLERANCE || e.shiftKey) return
    useUiStore.getState().select({ kind: 'furniture', id: instance.id })
  }

  return (
    <mesh
      name={`furniture:${instance.id}`}
      geometry={body}
      position={toScene(instance.x, instance.y)}
      rotation={toSceneRotation(instance.rotation)}
      castShadow
      receiveShadow
      onClick={onClick}
    >
      <meshStandardMaterial
        color={conflict ? colors.conflict : safeColor(model.color)}
        roughness={0.75}
        emissive={colors.selected}
        emissiveIntensity={selected ? 0.35 : 0}
      />
      <lineSegments geometry={edges} raycast={ignoreRaycast}>
        <lineBasicMaterial color={selected ? colors.selected : colors.edge} transparent opacity={selected ? 1 : 0.3} />
      </lineSegments>
    </mesh>
  )
})
