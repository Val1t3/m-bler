import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstances, selectModels } from '@/store/selectors'

/** 1 three.js unit = 1 meter; the store uses centimeters. */
const CM = 0.01
const DEG_TO_RAD = Math.PI / 180

export function View3D() {
  const instances = useLayoutStore(selectInstances)
  const models = useLayoutStore(selectModels)

  return (
    <div data-testid="view-3d" className="h-[600px] w-[800px]">
      <Canvas camera={{ position: [5, 5, 5], fov: 50 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 10, 5]} />
        <gridHelper args={[10, 10]} />
        {instances.map((i) => {
          const model = models.find((m) => m.id === i.modelId)
          if (!model) return null
          const [w, d, h] = model.size
          // The plan's y becomes z, and a clockwise turn on the plan is a negative turn around Y.
          return (
            <mesh key={i.id} position={[i.x * CM, (h / 2) * CM, i.y * CM]} rotation={[0, -i.rotation * DEG_TO_RAD, 0]}>
              <boxGeometry args={[w * CM, h * CM, d * CM]} />
              <meshStandardMaterial color={model.color} />
            </mesh>
          )
        })}
        <OrbitControls />
      </Canvas>
    </div>
  )
}
