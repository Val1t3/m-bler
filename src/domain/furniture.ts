import { z } from 'zod'

/** Units: centimeters for dimensions and positions, degrees for rotation. */
export const FurnitureSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  depth: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number().default(0),
})

export type Furniture = z.infer<typeof FurnitureSchema>
