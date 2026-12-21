import { z } from 'zod'

export const CATEGORY_IDS = ['seating', 'sleeping', 'storage', 'table', 'decor', 'other'] as const
export const CategorySchema = z.enum(CATEGORY_IDS)
export type Category = z.infer<typeof CategorySchema>

/** `box`: rectangular block; `cylinder`: round or oval (round table, pouf); `angle`: L-shaped corner sofa. */
export const SHAPES = ['box', 'cylinder', 'angle'] as const
export const ShapeSchema = z.enum(SHAPES)
export type Shape = z.infer<typeof ShapeSchema>

export const FURNITURE_LIMITS = { size: { min: 1, max: 1000 }, seatDepth: { min: 10 } } as const

const dimension = z.number().min(FURNITURE_LIMITS.size.min).max(FURNITURE_LIMITS.size.max)

/**
 * A piece of furniture in the catalog. Several instances on the plan can share it.
 * `size` is `[width, depth, height]` in cm; the front is the side of the depth axis.
 * `seatDepth` and `returnSide` only apply to the corner sofa (`angle`): the depth of its
 * seat, and the side of its return as seen on the plan.
 */
export const FurnitureModelSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  category: CategorySchema,
  shape: ShapeSchema.default('box'),
  size: z.tuple([dimension, dimension, dimension]),
  seatDepth: z.number().min(FURNITURE_LIMITS.seatDepth.min).default(90),
  returnSide: z.enum(['right', 'left']).default('right'),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  link: z.string().default(''),
})

export type FurnitureModel = z.infer<typeof FurnitureModelSchema>
