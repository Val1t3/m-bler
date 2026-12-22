import type { FocusEvent, ReactElement } from 'react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

/** How long the pointer rests on a control before its tooltip shows, in ms. Keyboard focus shows it at once. */
const TOOLTIP_DELAY = 400

interface WithTooltipProps {
  /** What the control does, with its shortcut if it has one. It describes the control and does not name it. */
  tooltip: string
  /** A single button: it receives the tooltip's handlers and its description. */
  children: ReactElement
}

/** Radix opens on any focus: skip the focus a click or a closing dialog gives back, or the tooltip would linger. */
function keepClosedUnlessVisible(e: FocusEvent<HTMLElement>) {
  if (!e.currentTarget.matches(':focus-visible')) e.preventDefault()
}

/** A themed tooltip around a button, shown on hover and on keyboard focus (the native `title` only does the former). */
export function WithTooltip({ tooltip, children }: WithTooltipProps) {
  return (
    <TooltipProvider delayDuration={TOOLTIP_DELAY}>
      <Tooltip>
        <TooltipTrigger asChild onFocus={keepClosedUnlessVisible}>
          {children}
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {tooltip}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
