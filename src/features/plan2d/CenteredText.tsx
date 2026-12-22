import { Text } from 'react-konva'
import { useFontLoaded } from './useFontLoaded'

interface CenteredTextProps {
  text: string
  /** Konva name, for the tests to find it. */
  name?: string
  /** Center of the text, in the parent's coordinates (world cm). */
  x: number
  y: number
  /** Font size in world cm: 12 / scale for 12 screen pixels. */
  fontSize: number
  fill: string
  rotation?: number
  fontStyle?: string
  /** Halo drawn behind the letters so the text stays readable over lines and colors. */
  halo?: { color: string; width: number }
}

/** A single line of text centered on a point, and turning around it. */
export function CenteredText({ text, name, x, y, fontSize, fill, rotation = 0, fontStyle = '600', halo }: CenteredTextProps) {
  const fontLoaded = useFontLoaded(`${fontStyle} 12px Nunito`)
  // Konva aligns text inside a box: one wide enough for the line, centered on the point.
  const width = Math.max(1, text.length) * fontSize
  return (
    <Text
      // Konva measures the text when the node is created: start over once the font is there.
      key={fontLoaded ? 'loaded' : 'fallback'}
      name={name}
      text={text}
      x={x}
      y={y}
      width={width}
      height={fontSize * 1.25}
      offsetX={width / 2}
      offsetY={(fontSize * 1.25) / 2}
      rotation={rotation}
      align="center"
      verticalAlign="middle"
      wrap="none"
      fontFamily="Nunito, system-ui, sans-serif"
      fontStyle={fontStyle}
      fontSize={fontSize}
      fill={fill}
      stroke={halo?.color}
      strokeWidth={halo?.width}
      strokeScaleEnabled={false}
      fillAfterStrokeEnabled
      listening={false}
    />
  )
}
