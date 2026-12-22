import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import { Vector3, type Group, type Mesh } from 'three'
import type { Opening } from '@/domain/opening'
import { roomSize, type Room } from '@/domain/room'
import { CM, CUT_WALL_HEIGHT, hidesRoom, outerWallGeometry, outerWalls, toScene, type OuterWall } from './geometry'
import { parquetTexture } from './parquet'
import { useDisposable } from './useDisposable'
import type { SceneColors } from './useSceneColors'

/** Thickness of the floor slab, in cm. */
const FLOOR_THICKNESS = 4

const viewDirection = new Vector3()

interface OuterWall3DProps {
  wall: OuterWall
  height: number
  /** The windows cut out of it; the same array until they change. */
  windows?: readonly Opening[]
  color: string
  /** The glass of its windows. */
  children?: ReactNode
}

/** An outer wall, cut down to a low wall, without its windows, while it stands between the camera and the room. */
function OuterWall3D({ wall, height, windows, color, children }: OuterWall3DProps) {
  const fullRef = useRef<Group>(null)
  const lowRef = useRef<Mesh>(null)
  const full = useMemo(() => outerWallGeometry(wall, height, windows), [wall, height, windows])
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
      <group ref={fullRef}>
        <mesh geometry={full} castShadow receiveShadow>
          <meshStandardMaterial color={color} roughness={0.95} />
        </mesh>
        {children}
      </group>
      <mesh ref={lowRef} geometry={low} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
    </>
  )
}

interface Room3DProps {
  room: Pick<Room, 'outline' | 'height'>
  /** The windows to cut out of the walls, by host wall. */
  windows: ReadonlyMap<string, readonly Opening[]>
  /** Draws the glass of the windows of a wall. */
  renderPanes: (host: string) => ReactNode
  colors: SceneColors
}

/** The empty room: parquet floor and outer walls. */
export function Room3D({ room, windows, renderPanes, colors }: Room3DProps) {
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
        <OuterWall3D key={wall.id} wall={wall} height={room.height} windows={windows.get(wall.id)} color={colors.wall}>
          {renderPanes(wall.id)}
        </OuterWall3D>
      ))}
    </>
  )
}
