import { Layer, Rect, Stage, Text } from 'react-konva'
import { useLayoutStore } from '@/store/layout-store'

export function Plan2D() {
  const furniture = useLayoutStore((s) => s.furniture)
  const moveFurniture = useLayoutStore((s) => s.moveFurniture)

  return (
    <div data-testid="plan-2d">
      <Stage width={800} height={600}>
        <Layer>
          {furniture.map((f) => (
            <Rect
              key={f.id}
              x={f.x}
              y={f.y}
              width={f.width}
              height={f.depth}
              rotation={f.rotation}
              fill="#d4a373"
              draggable
              onDragEnd={(e) => moveFurniture(f.id, e.target.x(), e.target.y())}
            />
          ))}
          {furniture.map((f) => (
            <Text key={`${f.id}-label`} x={f.x + 8} y={f.y + 8} text={f.name} listening={false} />
          ))}
        </Layer>
      </Stage>
    </div>
  )
}
