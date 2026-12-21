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
