import { z } from 'zod'
import { lengthRangeTag } from '@/lib/length-tags'
import { CategorySchema, FURNITURE_LIMITS, ShapeSchema } from './furniture-model'
import { OPENING_LIMITS } from './opening'
import { RoomDraftSchema } from './room'

/*
 * What the browser and the local relay (server/claude-room) exchange to build a room from photos.
 * Every length is in cm. The descriptions are read by Claude, as part of the JSON schema of its answer.
 */

export const PHOTO_LIMITS = {
  count: { min: 1, max: 8 },
  /** Length of one photo in base64: a 1568 px JPEG stays well below. */
  base64Length: 4_000_000,
} as const

/** Most measurements Claude may ask for, so that the form stays short. */
export const MAX_MEASUREMENTS = 8

/** Dimensions of the room, as typed by the user. */
const RoomSizeSchema = RoomDraftSchema.omit({ name: true })
export type RoomSize = z.infer<typeof RoomSizeSchema>

/** A photo reduced to JPEG by the browser, in base64. */
const PhotoSchema = z.object({
  mediaType: z.literal('image/jpeg'),
  data: z.string().max(PHOTO_LIMITS.base64Length).regex(/^[A-Za-z0-9+/]+={0,2}$/),
})
export type Photo = z.infer<typeof PhotoSchema>

const PhotosSchema = z.array(PhotoSchema).min(PHOTO_LIMITS.count.min).max(PHOTO_LIMITS.count.max)

const ItemKeySchema = z.string().min(1).max(60).describe('Short unique key of the item, such as "desk" or "window-1"')

const PhotoItemSchema = z.object({
  key: ItemKeySchema,
  kind: z.enum(['furniture', 'window', 'door']),
  name: z.string().min(1).max(60).describe('Name shown to the user, such as "Desk" or "Left window"'),
  description: z.string().max(500).describe('What it looks like: shape, color, estimated size, how many copies'),
  location: z.string().max(500).describe('Where it stands on the plan: which wall, how far from which corner, which way it faces'),
})
export type PhotoItem = z.infer<typeof PhotoItemSchema>

export const DimensionSchema = z.enum(['width', 'depth', 'height', 'sill'])
export type Dimension = z.infer<typeof DimensionSchema>

const MeasurementRequestSchema = z.object({
  itemKey: ItemKeySchema,
  dimension: DimensionSchema.describe('furniture: width, depth or height; window: width, height or sill (floor to glass); door: width or height'),
  hint: z.string().max(200).describe('Where to put the tape measure, in one short sentence'),
})
export type MeasurementRequest = z.infer<typeof MeasurementRequestSchema>

/** First answer of Claude: what it sees, and what the user should measure. */
export const PhotoAnalysisSchema = z.object({
  orientation: z.string().max(500).describe('Which real wall is the top wall of the plan, and which ones are the right, bottom and left walls'),
  items: z.array(PhotoItemSchema).max(60),
  measurements: z.array(MeasurementRequestSchema).max(MAX_MEASUREMENTS),
})
export type PhotoAnalysis = z.infer<typeof PhotoAnalysisSchema>

/** A dimension measured by the user, in cm; 0 is the sill of a French window. */
const MeasurementSchema = z.object({ itemKey: ItemKeySchema, dimension: DimensionSchema, value: z.number().nonnegative() })
export type Measurement = z.infer<typeof MeasurementSchema>

export const AnalyzeRequestSchema = z.object({ room: RoomSizeSchema, photos: PhotosSchema })
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>

/** The calls keep no session: the second one sends everything again, with the first answer. */
export const GenerateRequestSchema = AnalyzeRequestSchema.extend({
  analysis: PhotoAnalysisSchema,
  measurements: z.array(MeasurementSchema).max(MAX_MEASUREMENTS),
})
export type GenerateRequest = z.infer<typeof GenerateRequestSchema>

const cm = z.number().describe('In cm')

const GeneratedFurnitureSchema = z.object({
  key: ItemKeySchema,
  name: z.string().min(1).max(60),
  category: CategorySchema,
  shape: ShapeSchema.describe('box, cylinder (round or oval) or angle (L-shaped corner sofa)'),
  width: cm,
  depth: cm,
  height: cm,
  seatDepth: z.number().optional().describe('Corner sofa only: depth of the seat, in cm'),
  returnSide: z.enum(['left', 'right']).optional().describe('Corner sofa only: side of the return on the plan when the rotation is 0'),
  color: z.string().describe('Main color, as #rrggbb'),
  placements: z
    .array(z.object({ x: cm, y: cm, rotation: z.number().describe('In degrees') }))
    .min(1)
    .max(30)
    .describe('Center of each copy: identical pieces share one entry'),
})

const RoomWallSchema = z.enum(['top', 'right', 'bottom', 'left'])

const openingFields = {
  key: ItemKeySchema,
  wall: RoomWallSchema,
  offset: z.number().describe('Distance in cm from the left end (top and bottom walls) or the top end (left and right walls) of the wall to the CENTER of the opening'),
  width: cm,
  height: cm,
}

/** Second answer of Claude: the room to build. */
export const GeneratedRoomSchema = z.object({
  furniture: z.array(GeneratedFurnitureSchema).max(60),
  windows: z.array(z.object({ ...openingFields, sill: z.number().describe('Height of the bottom of the window above the floor, in cm') })).max(20),
  doors: z
    .array(
      z.object({
        ...openingFields,
        hinge: z.enum(['near', 'far']).describe('End of the door that holds the hinges: near is the closest to the end the offset is measured from'),
        opensInward: z.boolean().describe('True if the leaf swings into the room'),
      }),
    )
    .max(20),
  walls: z
    .array(z.object({ x1: cm, y1: cm, x2: cm, y2: cm, thickness: cm, type: z.enum(['full', 'half']) }))
    .max(20)
    .describe('Straight walls inside the room, by the ends of their center line; never the four outer walls'),
})
export type GeneratedRoom = z.infer<typeof GeneratedRoomSchema>

/** What the relay answers when it fails. The message is shown to the user. */
export const RelayErrorSchema = z.object({ error: z.string().min(1) })

/** The limits of a dimension of an item, in cm; undefined if that kind of item has no such dimension. */
export function dimensionLimits(kind: PhotoItem['kind'], dimension: Dimension): { min: number; max: number } | undefined {
  if (kind === 'furniture') return dimension === 'sill' ? undefined : FURNITURE_LIMITS.size
  if (dimension === 'depth' || (kind === 'door' && dimension === 'sill')) return undefined
  return OPENING_LIMITS[dimension]
}

/** Id of a measurement: an item is measured at most once in each dimension. */
export const measurementId = ({ itemKey, dimension }: Pick<Measurement, 'itemKey' | 'dimension'>): string => `${itemKey}:${dimension}`

export interface MeasurementField extends MeasurementRequest {
  id: string
  item: PhotoItem
  limits: { min: number; max: number }
}

/** What to ask the user: the measurements requested by Claude, without the repeated ones and those that match no item. */
export function measurementFields({ items, measurements }: PhotoAnalysis): MeasurementField[] {
  const fields = new Map<string, MeasurementField>()
  for (const request of measurements) {
    const item = items.find((i) => i.key === request.itemKey)
    const limits = item && dimensionLimits(item.kind, request.dimension)
    const id = measurementId(request)
    if (item && limits && !fields.has(id)) fields.set(id, { ...request, id, item, limits })
  }
  return [...fields.values()]
}

/** Why a typed measurement is refused, if it is; NaN stands for a text that is not a length. The message carries its lengths as tags. */
export function measurementError({ item, dimension, limits: { min, max } }: MeasurementField, value: number): string | undefined {
  if (value >= min && value <= max) return undefined
  return `${item.name}: the ${dimension === 'sill' ? 'sill height' : dimension} must be between ${lengthRangeTag(min, max)}.`
}
