import { Fragment } from 'react'
import { Line } from 'react-konva'
import type { Box } from '@/domain/geometry/math'
import { clearanceLines } from '@/domain/geometry/stats'
import { CenteredText } from './CenteredText'
import type { PlanColors } from './usePlanColors'

interface ClearanceLinesProps {
  /** Bounding box of the selected furniture, in cm. */
  box: Box
  room: { length: number; width: number }
  fontSize: number
  colors: PlanColors
}

/** Dashed dimension lines from the selected furniture to each wall, in orange when the gap is tight. */
export function ClearanceLines({ box, room, fontSize, colors }: ClearanceLinesProps) {
  return clearanceLines(box, room).map(({ from, to, value, tight }) => {
    const color = tight ? colors.warn : colors.muted
    return (
      <Fragment key={`${from.join()}-${to.join()}`}>
        <Line points={[...from, ...to]} stroke={color} strokeWidth={1} dash={[4, 3]} strokeScaleEnabled={false} />
        <CenteredText
          text={String(Math.round(value))}
          x={(from[0] + to[0]) / 2}
          y={(from[1] + to[1]) / 2}
          fontSize={fontSize * 0.9}
          fill={tight ? colors.warn : colors.foreground}
          halo={{ color: colors.floor, width: 4 }}
        />
      </Fragment>
    )
  })
}
