import type { KonvaEventObject } from 'konva/lib/Node'
import { Layer, Rect, Stage } from 'react-konva'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstance, selectInstances, selectModels } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'

export function Plan2D() {
  const instances = useLayoutStore(selectInstances)
  const models = useLayoutStore(selectModels)
  const moveInstance = useLayoutStore((s) => s.moveInstance)
  const gridSize = useUiStore((s) => s.gridSize)

  const onDragEnd = (id: string) => (e: KonvaEventObject<DragEvent>) => {
    moveInstance(id, e.target.x(), e.target.y(), { grid: gridSize })
    // Snapping may land on the position the store already holds: put the node back on it.
    const placed = selectInstance(id)(useLayoutStore.getState())
    if (placed) e.target.position({ x: placed.x, y: placed.y })
  }

  return (
    <div data-testid="plan-2d">
      <Stage width={800} height={600}>
        <Layer>
          {instances.map((i) => {
            const model = models.find((m) => m.id === i.modelId)
            if (!model) return null
            const [w, d] = model.size
            return (
              <Rect
                key={i.id}
                id={`furniture:${i.id}`}
                name="furniture"
                x={i.x}
                y={i.y}
                width={w}
                height={d}
                offsetX={w / 2}
                offsetY={d / 2}
                rotation={i.rotation}
                fill={model.color}
                draggable
                onDragEnd={onDragEnd(i.id)}
              />
            )
          })}
        </Layer>
      </Stage>
    </div>
  )
}
