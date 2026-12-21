import { z } from 'zod'
import { FurnitureModelSchema } from './furniture-model'
import { InstanceSchema } from './instance'
import { RoomSchema } from './room'

/** One arrangement of the furniture in the room. */
export const LayoutSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  instances: z.array(InstanceSchema),
})

export type Layout = z.infer<typeof LayoutSchema>

/** Everything that is saved and exported: the room, the furniture catalog and the layouts. */
export const SceneSchema = z.object({
  version: z.literal(1),
  room: RoomSchema,
  models: z.array(FurnitureModelSchema),
  layouts: z.array(LayoutSchema).min(1),
  currentLayout: z.string(),
})

export type Scene = z.infer<typeof SceneSchema>

/** The layout shown in the UI: `currentLayout`, or the first one if that id is unknown. */
export function currentLayoutOf(scene: Pick<Scene, 'layouts' | 'currentLayout'>): Layout {
  return scene.layouts.find((l) => l.id === scene.currentLayout) ?? scene.layouts[0]
}
