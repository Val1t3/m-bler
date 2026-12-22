import type { LucideIcon } from 'lucide-react'
import { CATEGORIES } from '@/domain/catalog'
import { CATEGORY_IDS } from '@/domain/furniture-model'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/store/ui-store'
import { ALL_CATEGORIES_ICON, CATEGORY_ICONS } from './category-icons'

/** Neutral color of the "All" badge. */
const ALL_COLOR = CATEGORIES.other.color

interface FilterButtonProps {
  label: string
  color: string
  Icon: LucideIcon
  pressed: boolean
  onClick: () => void
}

function FilterButton({ label, color, Icon, pressed, onClick }: FilterButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex min-h-9 items-center gap-2 rounded-full py-0 pr-4 pl-[5px] text-sm transition-colors',
        pressed ? 'bg-primary text-primary-foreground' : 'bg-secondary hover:bg-accent',
      )}
    >
      <span className="grid size-[27px] flex-none place-items-center rounded-full text-white" style={{ background: color }}>
        <Icon aria-hidden="true" className="size-[15px]" />
      </span>
      {label}
    </button>
  )
}

/** Category filter of the catalog: several categories can be shown at once, none means all. */
export function CategoryFilter() {
  const shown = useUiStore((s) => s.catalogCategories)
  const toggleCategory = useUiStore((s) => s.toggleCategory)
  const showAllCategories = useUiStore((s) => s.showAllCategories)
  return (
    <div role="group" aria-label="Filter by category" className="grid [--focus-offset:-3px] content-start gap-1 overflow-auto py-0.5 pr-1">
      <FilterButton label="All" color={ALL_COLOR} Icon={ALL_CATEGORIES_ICON} pressed={shown.length === 0} onClick={showAllCategories} />
      {CATEGORY_IDS.map((id) => (
        <FilterButton
          key={id}
          label={CATEGORIES[id].label}
          color={CATEGORIES[id].color}
          Icon={CATEGORY_ICONS[id]}
          pressed={shown.includes(id)}
          onClick={() => toggleCategory(id)}
        />
      ))}
    </div>
  )
}
