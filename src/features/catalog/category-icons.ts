import { Archive, BedDouble, Box, Flower2, LayoutGrid, Sofa, Utensils, type LucideIcon } from 'lucide-react'
import type { Category } from '@/domain/furniture-model'

/** Icon of each furniture category in the catalog filter. */
export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  seating: Sofa,
  sleeping: BedDouble,
  storage: Archive,
  table: Utensils,
  decor: Flower2,
  other: Box,
}

/** Icon of the "All" filter. */
export const ALL_CATEGORIES_ICON: LucideIcon = LayoutGrid
