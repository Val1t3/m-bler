import { create } from 'zustand'
import { FurnitureSchema, type Furniture } from '@/domain/furniture'

export type ViewMode = '2d' | '3d'

interface LayoutState {
  furniture: Furniture[]
  viewMode: ViewMode
  setViewMode: (mode: ViewMode) => void
  addFurniture: (input: unknown) => void
  moveFurniture: (id: string, x: number, y: number) => void
}

export const useLayoutStore = create<LayoutState>()((set) => ({
  furniture: [
    { id: 'sofa', name: 'Sofa', x: 50, y: 50, width: 200, depth: 90, height: 85, rotation: 0 },
  ],
  viewMode: '2d',
  setViewMode: (viewMode) => set({ viewMode }),
  addFurniture: (input) =>
    set((s) => ({ furniture: [...s.furniture, FurnitureSchema.parse(input)] })),
  moveFurniture: (id, x, y) =>
    set((s) => ({
      furniture: s.furniture.map((f) => (f.id === id ? { ...f, x, y } : f)),
    })),
}))
