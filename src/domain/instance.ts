import { z } from 'zod'

/**
 * A piece of furniture placed on the plan. `x`/`y` is its **center**, in cm;
 * `rotation` is in degrees, clockwise on the plan, around that center.
 */
export const InstanceSchema = z.object({
  id: z.string().min(1),
  modelId: z.string().min(1),
  x: z.number(),
  y: z.number(),
  rotation: z.number().min(0).lt(360).default(0),
})

export type Instance = z.infer<typeof InstanceSchema>

const NUMBER_MESSAGE = 'Enter a number.'

/**
 * What the inspector sends to place an instance: its center in cm and its rotation in
 * degrees, each optional. The messages are shown to the user; the rotation is brought
 * back into [0, 360) by the store.
 */
export const PlacementDraftSchema = z
  .object({
    x: z.number({ error: NUMBER_MESSAGE }),
    y: z.number({ error: NUMBER_MESSAGE }),
    rotation: z.number({ error: NUMBER_MESSAGE }),
  })
  .partial()

export type PlacementDraft = z.input<typeof PlacementDraftSchema>
