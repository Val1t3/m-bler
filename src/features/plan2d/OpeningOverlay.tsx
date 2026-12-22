import { Circle } from 'react-konva'
import { OPENING_ENDS, openingEnds, type HostSegment } from '@/domain/geometry/openings'
import type { Opening } from '@/domain/opening'
import type { Units } from '@/lib/units'
import { CenteredText } from './CenteredText'
import { OPENING_LABEL_OFFSET, openingLabel } from './label'
import { OPENING_HANDLE_NAMES } from './opening-handles'
import type { PlanColors } from './usePlanColors'

/** Radius of a handle, in screen pixels. */
const HANDLE_RADIUS = 7

interface OpeningOverlayProps {
  opening: Opening
  segment: HostSegment
  /** Shows the handles that change the width. */
  handles: boolean
  units: Units
  /** Screen pixels per cm. */
  scale: number
  fontSize: number
  colors: PlanColors
}

/** The dimensions of the selected window or door, or of the one about to be placed, and the handles at its ends. */
export function OpeningOverlay({ opening, segment, handles, units, scale, fontSize, colors }: OpeningOverlayProps) {
  const ends = openingEnds(opening, segment)
  return (
    <>
      <CenteredText
        {...openingLabel(opening, segment, OPENING_LABEL_OFFSET / scale, units)}
        fontSize={fontSize * 0.95}
        fill={colors.foreground}
        halo={{ color: colors.floor, width: 4 }}
      />
      {handles &&
        OPENING_ENDS.map((end) => (
          <Circle
            key={end}
            name={OPENING_HANDLE_NAMES[end]}
            x={ends[end][0]}
            y={ends[end][1]}
            radius={HANDLE_RADIUS / scale}
            fill={colors.background}
            stroke={colors.primary}
            strokeWidth={2.5}
            strokeScaleEnabled={false}
          />
        ))}
    </>
  )
}
