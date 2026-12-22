import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Vector3, type Mesh } from 'three'
import { roomSize, type Room } from '@/domain/room'
import { CM, CUT_WALL_HEIGHT, hidesRoom, outerWallGeometry, outerWalls, toScene, type OuterWall } from './geometry'
import { parquetTexture } from './parquet'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

/** Thickness of the floor slab, in cm. */
const FLOOR_THICKNESS = 4

const viewDirection = new Vector3()

/** An outer wall, cut down to a low wall while it stands between the camera and the room. */
function OuterWall3D({ wall, height, color }: { wall: OuterWall; height: number; color: string }) {
  const fullRef = useRef<Mesh>(null)
  const lowRef = useRef<Mesh>(null)
  const full = useMemo(() => outerWallGeometry(wall, height), [wall, height])
  const low = useMemo(() => outerWallGeometry(wall, CUT_WALL_HEIGHT), [wall])
  useDisposable(full)
  useDisposable(low)

  useFrame(({ camera }) => {
    const cut = hidesRoom(wall.normal, camera.getWorldDirection(viewDirection))
    if (fullRef.current) fullRef.current.visible = !cut
    if (lowRef.current) lowRef.current.visible = cut
  })

  return (
    <>
      <mesh ref={fullRef} geometry={full} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
      <mesh ref={lowRef} geometry={low} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
    </>
  )
}

/** The empty room: parquet floor and outer walls. */
export function Room3D({ room, colors }: { room: Pick<Room, 'outline' | 'height'>; colors: SceneColors }) {
  const { length, width } = roomSize(room)
  const walls = useMemo(() => outerWalls(room.outline), [room.outline])
  const parquet = useMemo(() => parquetTexture({ length, width }, colors), [length, width, colors])
  useDisposable(parquet)

  return (
    <>
      <mesh position={toScene(length / 2, width / 2, -FLOOR_THICKNESS / 2)} receiveShadow>
        <boxGeometry args={[length * CM, FLOOR_THICKNESS * CM, width * CM]} />
        <meshStandardMaterial map={parquet} roughness={0.85} />
      </mesh>
      {walls.map((wall) => (
        <OuterWall3D key={wall.id} wall={wall} height={room.height} color={colors.wall} />
      ))}
    </>
  )
}
