import { useMemo } from 'react'
import { Layer, Stage } from 'react-konva'
import { isFreeSpot } from '@/domain/geometry/collision'
import { furnitureBox } from '@/domain/geometry/furniture'
import { roomSize } from '@/domain/room'
import { useLayoutStore } from '@/store/layout-store'
import { selectInstances, selectIssues, selectModels, selectPlacementPreview, selectRoom } from '@/store/selectors'
import { useUiStore } from '@/store/ui-store'
import { ClearanceLines } from './ClearanceLines'
import { DropGhost } from './DropGhost'
import { FurnitureShape } from './FurnitureShape'
import { GridSizeSelect } from './GridSizeSelect'
import { MiniToolbar } from './MiniToolbar'
import { RoomLayer } from './RoomLayer'
import { usePlanColors } from './usePlanColors'
import { usePlanInteractions } from './usePlanInteractions'
import { useViewport } from './useViewport'

/** Size of the plan's text, in screen pixels. */
const FONT_PX = 12

/**
 * The room seen from above, drawn with Konva in world centimeters: the stage carries the
 * viewport transform (pan and zoom), so every shape below it uses scene coordinates.
 */
export function Plan2D() {
  const room = useLayoutStore(selectRoom)
  const instances = useLayoutStore(selectInstances)
  const models = useLayoutStore(selectModels)
  const issues = useLayoutStore(selectIssues)
  const selection = useUiStore((s) => s.selection)
  const gridSize = useUiStore((s) => s.gridSize)
  const fitRequest = useUiStore((s) => s.fitRequest)
  const catalogDrag = useUiStore((s) => s.catalogDrag)
  const dragged = useLayoutStore(selectPlacementPreview(catalogDrag?.source))

  const { length, width } = roomSize(room)
  const viewport = useViewport({ length, width }, fitRequest)
  const { handlers, onLostPointerCapture, onPointerLeave, gesture, cursor } = usePlanInteractions(viewport)
  const colors = usePlanColors()
  const { scale } = viewport.transform
  const fontSize = FONT_PX / scale

  const modelsById = useMemo(() => new Map(models.map((m) => [m.id, m])), [models])
  const selectedId = selection?.kind === 'furniture' ? selection.id : undefined
  const selected = instances.find((i) => i.id === selectedId)
  const selectedModel = selected && modelsById.get(selected.modelId)
  const selectedBox = selected && selectedModel && furnitureBox(selected, selectedModel)
  const dropTarget = catalogDrag?.target
  const ghost = useMemo(
    () =>
      dragged && dropTarget
        ? { model: dragged, ...dropTarget, valid: isFreeSpot({ ...dropTarget, rotation: 0 }, dragged, { instances, models, room: { length, width } }) }
        : undefined,
    [dragged, dropTarget, instances, models, length, width],
  )
  // The selected piece is drawn last, on top of the others.
  const ordered = selected ? [...instances.filter((i) => i !== selected), selected] : instances

  return (
    <div data-testid="plan-2d" className="absolute inset-0">
      <div
        ref={viewport.containerRef}
        role="img"
        aria-label="Plan of the room seen from above"
        className="absolute inset-0 touch-none select-none"
        style={{ cursor }}
        onContextMenu={(e) => e.preventDefault()}
        onLostPointerCapture={onLostPointerCapture}
        onPointerLeave={onPointerLeave}
      >
        <Stage
          width={viewport.size.width}
          height={viewport.size.height}
          scaleX={scale}
          scaleY={scale}
          x={viewport.transform.x}
          y={viewport.transform.y}
          {...handlers}
        >
          <RoomLayer length={length} width={width} gridSize={gridSize} scale={scale} fontSize={fontSize} colors={colors} />
          <Layer>
            {ordered.map((instance) => {
              const model = modelsById.get(instance.modelId)
              return model ? (
                <FurnitureShape
                  key={instance.id}
                  instance={instance}
                  model={model}
                  selected={instance.id === selectedId}
                  conflict={issues.has(instance.id)}
                  scale={scale}
                  colors={colors}
                />
              ) : null
            })}
          </Layer>
          <Layer listening={false}>
            {selectedBox && <ClearanceLines box={selectedBox} room={{ length, width }} fontSize={fontSize} colors={colors} />}
            {ghost && <DropGhost {...ghost} scale={scale} colors={colors} />}
          </Layer>
        </Stage>
      </div>
      {selected && selectedBox && (gesture === null || gesture === 'pan') && (
        <MiniToolbar
          anchor={viewport.toScreen({ x: (selectedBox.x1 + selectedBox.x2) / 2, y: selectedBox.y2 })}
          bounds={viewport.size}
          onRotate={(degrees) => useLayoutStore.getState().rotateInstance(selected.id, degrees)}
          onDuplicate={() => {
            const copy = useLayoutStore.getState().duplicateInstance(selected.id)
            if (copy) useUiStore.getState().select({ kind: 'furniture', id: copy })
          }}
          onEdit={() => useUiStore.getState().openDialog({ type: 'edit-furniture', modelId: selected.modelId })}
          onRemove={() => useLayoutStore.getState().removeInstance(selected.id)}
        />
      )}
      <GridSizeSelect />
    </div>
  )
}
