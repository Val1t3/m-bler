import { Line } from 'react-konva'
import { doorSwing, type HostSegment } from '@/domain/geometry/openings'
import type { Door } from '@/domain/opening'

/** Width that takes the pointer along the open leaf, in screen pixels. */
const HIT_WIDTH = 10

/** The open leaf of a door, and the arc it follows to close. */
export function DoorLeaf({ door, segment, color }: { door: Door; segment: HostSegment; color: string }) {
  const { hinge, tip, sweep } = doorSwing(door, segment)
  return (
    <>
      <Line points={sweep.slice(1).flat()} stroke={color} strokeWidth={1.2} dash={[5, 4]} strokeScaleEnabled={false} listening={false} />
      <Line points={[...hinge, ...tip]} stroke={color} strokeWidth={3.5} strokeScaleEnabled={false} hitStrokeWidth={HIT_WIDTH} />
    </>
  )
}
