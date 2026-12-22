import { z } from 'zod'
import { lengthRangeTag, minLengthTag } from '../lib/length-tags'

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

const SIZE_MESSAGE = `Each dimension must be between ${lengthRangeTag(FURNITURE_LIMITS.size.min, FURNITURE_LIMITS.size.max)}.`

const SEAT_DEPTH_MESSAGE = `The seat depth goes from ${minLengthTag(FURNITURE_LIMITS.seatDepth.min)} to the smaller of the two floor dimensions.`

const draftDimension = z
  .number({ error: SIZE_MESSAGE })
  .min(FURNITURE_LIMITS.size.min, SIZE_MESSAGE)
  .max(FURNITURE_LIMITS.size.max, SIZE_MESSAGE)

/**
 * What the furniture form sends: a model without its id. The messages are shown to the user,
 * their lengths as tags (see lib/length-tags).
 * The color is optional: a model without one takes the color of its category (see createModel).
 */
export const FurnitureDraftSchema = z
  .object({
    name: z.string().trim().min(1, 'Give the furniture a name.').max(60, 'The name is limited to 60 characters.'),
    category: CategorySchema,
    shape: ShapeSchema.default('box'),
    size: z.tuple([draftDimension, draftDimension, draftDimension]),
    seatDepth: z.number({ error: SEAT_DEPTH_MESSAGE }).min(FURNITURE_LIMITS.seatDepth.min, SEAT_DEPTH_MESSAGE).default(90),
    returnSide: z.enum(['right', 'left']).default('right'),
    color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Pick a valid color.').optional(),
    link: z.string().trim().default(''),
  })
  .superRefine((draft, ctx) => {
    const [w, d] = draft.size
    if (draft.shape === 'angle' && draft.seatDepth > Math.min(w, d)) {
      ctx.addIssue({ code: 'custom', message: SEAT_DEPTH_MESSAGE, path: ['seatDepth'] })
    }
  })

/** A model as typed in the form or listed in TEMPLATES, before it gets an id. */
export type FurnitureDraft = z.input<typeof FurnitureDraftSchema>
