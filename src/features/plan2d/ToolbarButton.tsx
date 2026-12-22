import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { WithTooltip } from '@/components/WithTooltip'
import { cn } from '@/lib/utils'

interface ToolbarButtonProps extends Omit<ComponentProps<'button'>, 'title'> {
  tooltip: string
  /** For the actions that remove the selection. */
  destructive?: boolean
}

/** A quick action of the toolbar under the selection. */
export function ToolbarButton({ tooltip, destructive = false, className, ...props }: ToolbarButtonProps) {
  return (
    <WithTooltip tooltip={tooltip}>
      <Button
        variant="secondary"
        className={cn(
          'h-[34px] rounded-full bg-secondary px-3 text-[13px] shadow-none hover:bg-accent hover:text-accent-foreground',
          destructive && 'text-danger hover:text-danger',
          className,
        )}
        {...props}
      />
    </WithTooltip>
  )
}
