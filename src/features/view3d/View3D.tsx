import { Canvas } from '@react-three/fiber'
import { useMemo, useState } from 'react'
import { roomSize } from '@/domain/room'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstances, selectIssues, selectModels, selectRoom } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { CameraRig } from './CameraRig'
import { Furniture3D } from './Furniture3D'
import { CAMERA_FOV } from './geometry'
import { InteriorWall3D } from './InteriorWall3D'
import { Lights } from './Lights'
import { Room3D } from './Room3D'
import { useSceneColors } from './useSceneColors'
import { isWebglAvailable } from './webgl'

/** A click beside the furniture and the interior walls clears the selection, unless it comes from a pan (Shift, right button). */
function onPointerMissed(e: MouseEvent) {
  if (e.type === 'click' && !e.shiftKey) useUiStore.getState().select(null)
}

/** The room in 3D, drawn with three.js in meters from the same scene as the plan. */
export function View3D() {
  const room = useLayoutStore(selectRoom)
  const instances = useLayoutStore(selectInstances)
  const models = useLayoutStore(selectModels)
  const issues = useLayoutStore(selectIssues)
  const selectedId = useUiStore((s) => (s.selection?.kind === 'furniture' ? s.selection.id : undefined))
  const selectedWallId = useUiStore((s) => (s.selection?.kind === 'wall' ? s.selection.id : undefined))
  const fitRequest = useUiStore((s) => s.fitRequest)
  const colors = useSceneColors()
  const [available] = useState(isWebglAvailable)

  const { length, width } = roomSize(room)
  const modelsById = useMemo(() => new Map(models.map((m) => [m.id, m])), [models])

  if (!available) return <p className="p-4">The 3D view needs WebGL, which is not available in this browser.</p>

  return (
    <div data-testid="view-3d" className="absolute inset-0">
      {/* Nothing moves by itself: a frame is drawn only when the scene or the camera changes. */}
      <Canvas
        role="img"
        aria-label="3D view of the room"
        className="touch-none select-none"
        frameloop="demand"
        flat
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: CAMERA_FOV, near: 0.05, far: 300 }}
        onPointerMissed={onPointerMissed}
      >
        <CameraRig length={length} width={width} height={room.height} fitRequest={fitRequest} />
        <Lights room={{ length, width, height: room.height }} colors={colors} />
        <Room3D room={room} colors={colors} />
        {room.walls.map((wall) => (
          <InteriorWall3D key={wall.id} wall={wall} roomHeight={room.height} selected={wall.id === selectedWallId} colors={colors} />
        ))}
        {instances.map((instance) => {
          const model = modelsById.get(instance.modelId)
          return model ? (
            <Furniture3D
              key={instance.id}
              instance={instance}
              model={model}
              selected={instance.id === selectedId}
              conflict={issues.has(instance.id)}
              colors={colors}
            />
          ) : null
        })}
      </Canvas>
      <p className="pointer-events-none absolute bottom-2.5 left-3 rounded-full bg-card/90 px-3 py-1 text-[13px] text-muted-foreground shadow-panel">
        3D view · drag: turn · Shift or right-click: pan · wheel: zoom
      </p>
    </div>
  )
}
