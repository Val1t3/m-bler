import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import { EdgesGeometry, type BufferGeometry } from 'three'
import { useUiStore, type Selection } from '@/store/ui-store'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

/** Edges are drawn where two faces meet at more than this angle, in degrees: not around a cylinder or along an arc. */
const EDGE_ANGLE = 25

/** A press that moves more than this, in screen pixels, turns the camera instead of selecting. */
const CLICK_TOLERANCE = 3

/** Lines are hit within one meter by default: only the body takes clicks. */
const ignoreRaycast = () => null

interface SelectableSolidProps {
  /** What a click selects. */
  kind: Selection['kind']
  id: string
  /** The body, in meters; the caller frees it. */
  geometry: BufferGeometry
  color: string
  roughness: number
  selected: boolean
  colors: SceneColors
  position?: [x: number, y: number, z: number]
  rotation?: [x: number, y: number, z: number]
}

/** A solid of the scene with its edges, tinted when selected; a click selects it. */
export function SelectableSolid({ kind, id, geometry, color, roughness, selected, colors, position, rotation }: SelectableSolidProps) {
  const edges = useMemo(() => new EdgesGeometry(geometry, EDGE_ANGLE), [geometry])
  useDisposable(edges)

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    // Only the closest solid under the pointer.
    e.stopPropagation()
    // Shift pans the camera.
    if (e.delta > CLICK_TOLERANCE || e.shiftKey) return
    useUiStore.getState().select({ kind, id })
  }

  return (
    <mesh name={`${kind}:${id}`} geometry={geometry} position={position} rotation={rotation} castShadow receiveShadow onClick={onClick}>
      <meshStandardMaterial color={color} roughness={roughness} emissive={colors.selected} emissiveIntensity={selected ? 0.35 : 0} />
      <lineSegments geometry={edges} raycast={ignoreRaycast}>
        <lineBasicMaterial color={selected ? colors.selected : colors.edge} transparent opacity={selected ? 1 : 0.3} />
      </lineSegments>
    </mesh>
  )
}
