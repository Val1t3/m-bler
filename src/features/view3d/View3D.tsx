import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useLayoutStore } from '@/store/layout-store'

/** 1 three.js unit = 1 meter; the store uses centimeters. */
const CM = 0.01

export function View3D() {
  const furniture = useLayoutStore((s) => s.furniture)

  return (
    <div data-testid="view-3d" className="h-[600px] w-[800px]">
      <Canvas camera={{ position: [5, 5, 5], fov: 50 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 10, 5]} />
        <gridHelper args={[10, 10]} />
        {furniture.map((f) => (
          <mesh
            key={f.id}
            position={[(f.x + f.width / 2) * CM, (f.height / 2) * CM, (f.y + f.depth / 2) * CM]}
            rotation={[0, (-f.rotation * Math.PI) / 180, 0]}
          >
            <boxGeometry args={[f.width * CM, f.height * CM, f.depth * CM]} />
            <meshStandardMaterial color="#d4a373" />
          </mesh>
        ))}
        <OrbitControls />
      </Canvas>
    </div>
  )
}
