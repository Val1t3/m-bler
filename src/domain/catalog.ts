import { createId } from '@/lib/ids'
import { safeColor } from '@/lib/color'
import {
  CATEGORY_IDS,
  FurnitureModelSchema,
  type Category,
  type FurnitureDraft,
  type FurnitureModel,
} from './furniture-model'
import { rectangleOutline } from './room'
import type { Scene } from './scene'

export interface CategoryInfo {
  label: string
  /** Default color of the furniture of this category, also used for its badge. */
  color: string
}

export const CATEGORIES: Record<Category, CategoryInfo> = {
  seating: { label: 'Seating', color: '#6f97c4' },
  sleeping: { label: 'Sleeping', color: '#a98bc4' },
  storage: { label: 'Storage', color: '#b9875c' },
  table: { label: 'Table', color: '#d29a4a' },
  decor: { label: 'Decor', color: '#6aa883' },
  other: { label: 'Other', color: '#a0928a' },
}

/** Ready-made furniture with standard sizes, shown in the Templates tab. */
export const TEMPLATES: readonly FurnitureDraft[] = [
  { name: 'Bed 140', category: 'sleeping', size: [140, 200, 45] },
  { name: 'Bed 160', category: 'sleeping', size: [160, 200, 45] },
  { name: '3-seat sofa', category: 'seating', size: [210, 92, 80] },
  { name: 'Corner sofa', category: 'seating', size: [260, 180, 85], shape: 'angle', seatDepth: 95, returnSide: 'right' },
  { name: 'Armchair', category: 'seating', size: [80, 80, 85] },
  { name: 'Chair', category: 'seating', size: [45, 50, 90] },
  { name: 'Table for 4', category: 'table', size: [120, 80, 75] },
  { name: 'Table for 6', category: 'table', size: [180, 90, 75] },
  { name: 'Round coffee table', category: 'table', size: [80, 80, 40], shape: 'cylinder' },
  { name: 'Desk', category: 'table', size: [120, 60, 75] },
  { name: 'Wardrobe', category: 'storage', size: [150, 60, 200] },
  { name: 'Chest of drawers', category: 'storage', size: [80, 45, 85] },
  { name: 'Shelf', category: 'storage', size: [80, 30, 180] },
]

/** Default content of the "New furniture" form. */
export const NEW_FURNITURE_DRAFT: FurnitureDraft = { name: '', category: 'other', size: [100, 50, 80] }

/** Creates a catalog model from a draft, filling in the id, defaults and the category color. */
export function createModel(draft: FurnitureDraft): FurnitureModel {
  const category = CATEGORY_IDS.includes(draft.category) ? draft.category : 'other'
  return FurnitureModelSchema.parse({
    id: createId('m'),
    name: draft.name,
    category,
    shape: draft.shape ?? 'box',
    size: draft.size,
    seatDepth: draft.seatDepth ?? 90,
    returnSide: draft.returnSide ?? 'right',
    color: safeColor(draft.color ?? CATEGORIES[category].color),
    link: draft.link ?? '',
  })
}

/** The full draft of a template, with its category color, e.g. to prefill the form. */
export function templateDraft(index: number): FurnitureDraft | undefined {
  const t = TEMPLATES[index]
  return t && { shape: 'box', color: CATEGORIES[t.category].color, link: '', ...t }
}

/** A model as shown before it exists in the catalog (a template): every field but the id. */
export type ModelPreview = Omit<FurnitureModel, 'id'>

const ModelPreviewSchema = FurnitureModelSchema.omit({ id: true })

/** Every template with its defaults filled in, for the thumbnails and the drag ghost. */
export const TEMPLATE_PREVIEWS: readonly ModelPreview[] = TEMPLATES.map((_, index) => ModelPreviewSchema.parse(templateDraft(index)))

/** A new rectangular room with nothing in it, and an empty catalog. Dimensions in cm: `length` along x, `width` along y. */
export function emptyScene({ name, length, width, height }: { name: string; length: number; width: number; height: number }): Scene {
  return {
    version: 1,
    room: { id: createId('r'), name, outline: rectangleOutline(length, width), height, walls: [], openings: [] },
    models: [],
    currentLayout: 'current',
    layouts: [{ id: 'current', name: 'Current', instances: [] }],
  }
}

/** The sample living room loaded on first launch. */
export function demoScene(): Scene {
  const [sofa, table, coffeeTable, chest, cornerSofa] = [2, 7, 8, 11, 3].map((i) => createModel(TEMPLATES[i]))
  return {
    version: 1,
    room: { id: 'living-room', name: 'Living room', outline: rectangleOutline(420, 360), height: 250, walls: [], openings: [] },
    models: [sofa, table, coffeeTable, chest, cornerSofa],
    currentLayout: 'current',
    layouts: [
      {
        id: 'current',
        name: 'Current',
        instances: [
          { id: createId('i'), modelId: sofa.id, x: 210, y: 314, rotation: 180 },
          { id: createId('i'), modelId: table.id, x: 210, y: 210, rotation: 0 },
          { id: createId('i'), modelId: coffeeTable.id, x: 80, y: 30, rotation: 0 },
          { id: createId('i'), modelId: chest.id, x: 15, y: 200, rotation: 270 },
          { id: createId('i'), modelId: cornerSofa.id, x: 350, y: 170, rotation: 90 },
        ],
      },
    ],
  }
}
