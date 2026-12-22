import { CATEGORIES } from '@/domain/catalog'
import { CATEGORY_IDS, type Category, type FurnitureModel, type Shape } from '@/domain/furniture-model'

export const CATEGORY_OPTIONS: readonly { value: Category; label: string }[] = CATEGORY_IDS.map((id) => ({
  value: id,
  label: CATEGORIES[id].label,
}))

export const SHAPE_OPTIONS: readonly { value: Shape; label: string }[] = [
  { value: 'box', label: 'Box' },
  { value: 'cylinder', label: 'Cylinder' },
  { value: 'angle', label: 'Corner sofa' },
]

export const RETURN_SIDE_OPTIONS: readonly { value: FurnitureModel['returnSide']; label: string }[] = [
  { value: 'right', label: 'On the right' },
  { value: 'left', label: 'On the left' },
]
