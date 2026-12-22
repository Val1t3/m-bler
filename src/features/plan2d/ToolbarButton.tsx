import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** A quick action of the toolbar under the selection; `destructive` for the ones that remove it. */
export function ToolbarButton({ destructive = false, className, ...props }: ComponentProps<'button'> & { destructive?: boolean }) {
  return (
    <Button
      variant="secondary"
      className={cn(
        'h-[34px] rounded-full bg-secondary px-3 text-[13px] font-bold shadow-none hover:bg-accent hover:text-accent-foreground',
        destructive && 'text-destructive hover:text-destructive',
        className,
      )}
      {...props}
    />
  )
}
