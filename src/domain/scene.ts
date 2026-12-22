import { z } from 'zod'
import { FurnitureModelSchema } from './furniture-model'
import { InstanceSchema } from './instance'
import { hostLength, openingFits } from './geometry/openings'
import { isWallInRoom } from './geometry/walls'
import { isRoomSide } from './opening'
import { RoomSchema, roomSize } from './room'

/** One arrangement of the furniture in the room. */
export const LayoutSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  instances: z.array(InstanceSchema),
})

export type Layout = z.infer<typeof LayoutSchema>

/**
 * Everything that is saved and exported: the room, the furniture catalog and the layouts.
 * Besides the shape of each field, it checks that ids are unique and that every
 * reference resolves: an instance's model, the current layout, the host of a window or a door
 * (a room side `e0`–`e3` or an interior full wall), that each of them fits in its host, and
 * that the interior walls stay in the room.
 */
export const SceneSchema = z
  .object({
    version: z.literal(1),
    room: RoomSchema,
    models: z.array(FurnitureModelSchema),
    layouts: z.array(LayoutSchema).min(1),
    currentLayout: z.string(),
  })
  .superRefine((scene, ctx) => {
    const checkUnique = (items: readonly { id: string }[], path: readonly (string | number)[]) => {
      const seen = new Set<string>()
      items.forEach(({ id }, k) => {
        if (seen.has(id)) ctx.addIssue({ code: 'custom', message: `Duplicate id "${id}"`, path: [...path, k, 'id'] })
        seen.add(id)
      })
    }
    checkUnique(scene.models, ['models'])
    checkUnique(scene.layouts, ['layouts'])
    checkUnique(scene.room.walls, ['room', 'walls'])
    checkUnique(scene.room.openings, ['room', 'openings'])

    const modelIds = new Set(scene.models.map((m) => m.id))
    scene.layouts.forEach((layout, li) => {
      checkUnique(layout.instances, ['layouts', li, 'instances'])
      layout.instances.forEach((instance, ii) => {
        if (!modelIds.has(instance.modelId)) {
          ctx.addIssue({
            code: 'custom',
            message: `Unknown model "${instance.modelId}"`,
            path: ['layouts', li, 'instances', ii, 'modelId'],
          })
        }
      })
    })

    if (!scene.layouts.some((l) => l.id === scene.currentLayout)) {
      ctx.addIssue({ code: 'custom', message: `Unknown layout "${scene.currentLayout}"`, path: ['currentLayout'] })
    }

    scene.room.walls.forEach((wall, k) => {
      if (isRoomSide(wall.id)) {
        ctx.addIssue({ code: 'custom', message: `"${wall.id}" is reserved for a room side`, path: ['room', 'walls', k, 'id'] })
      }
      if (!isWallInRoom(wall, roomSize(scene.room))) {
        ctx.addIssue({ code: 'custom', message: 'The wall goes out of the room', path: ['room', 'walls', k] })
      }
    })
    scene.room.openings.forEach((opening, k) => {
      const length = hostLength(scene.room, opening.host)
      if (length === undefined) {
        ctx.addIssue({
          code: 'custom',
          message: `Unknown host "${opening.host}": a room side or an interior full wall`,
          path: ['room', 'openings', k, 'host'],
        })
      } else if (!openingFits(opening, length)) {
        ctx.addIssue({
          code: 'custom',
          message: `The ${opening.type} does not fit in its ${Math.round(length)} cm wall`,
          path: ['room', 'openings', k, 'position'],
        })
      }
    })
  })

export type Scene = z.infer<typeof SceneSchema>

/** The layout shown in the UI: `currentLayout`, or the first one if that id is unknown. */
export function currentLayoutOf(scene: Pick<Scene, 'layouts' | 'currentLayout'>): Layout {
  return scene.layouts.find((l) => l.id === scene.currentLayout) ?? scene.layouts[0]
}
