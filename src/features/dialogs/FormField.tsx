import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A label above its form control, in the dialogs. */
export function FormField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('grid min-w-0 gap-[3px] text-[13px] font-bold text-muted-foreground', className)}>
      <span>{label}</span>
      {children}
    </label>
  )
}
