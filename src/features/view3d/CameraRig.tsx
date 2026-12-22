import { OrbitControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useEffectEvent, useRef, type ComponentRef } from 'react'
import { CAMERA_LIMITS, fitCamera } from './geometry'

/** Rounding of the orbit controls, in meters: below it, the camera has not moved. */
const MOVE_TOLERANCE = 0.001

/**
 * The orbit camera: drag to turn, Shift or right-click and drag to pan over the floor, wheel
 * to zoom. It frames the room again when its size or `fitRequest` (the Recenter button)
 * changes, and when the view changes shape while the user has not moved the camera; in
 * between, its position is view state, local to the 3D view.
 */
export function CameraRig({ length, width, height, fitRequest }: { length: number; width: number; height: number; fitRequest: number }) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const get = useThree((s) => s.get)
  const aspect = useThree((s) => s.size.width / s.size.height)
  /** The last framing applied, to tell whether the user has moved the camera since. */
  const fittedRef = useRef<ReturnType<typeof fitCamera>>(null)

  const fit = useEffectEvent(() => {
    const controls = controlsRef.current
    if (!controls) return
    const fitted = fitCamera({ length, width, height }, aspect)
    const { position, target } = fitted
    fittedRef.current = fitted
    controls.object.position.copy(position)
    controls.target.copy(target)
    controls.update()
    get().invalidate()
  })

  const fitUnlessMoved = useEffectEvent(() => {
    const controls = controlsRef.current
    const fitted = fittedRef.current
    if (!controls || !fitted) return
    const moved =
      controls.object.position.distanceTo(fitted.position) > MOVE_TOLERANCE || controls.target.distanceTo(fitted.target) > MOVE_TOLERANCE
    if (!moved) fit()
  })

  useEffect(() => fit(), [length, width, height, fitRequest])
  useEffect(() => fitUnlessMoved(), [aspect])

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping={false}
      screenSpacePanning={false}
      minDistance={CAMERA_LIMITS.distance.min}
      maxDistance={CAMERA_LIMITS.distance.max}
      minPolarAngle={CAMERA_LIMITS.polar.min}
      maxPolarAngle={CAMERA_LIMITS.polar.max}
    />
  )
}
