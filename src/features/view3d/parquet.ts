import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from 'three'
import type { SceneColors } from './useSceneColors'

const TILE_PX = 256
const PLANK = { width: 128, height: 32 }

/** Side of the square of floor covered by one tile of the texture, in cm. */
const TILE_CM = 160

/** Shade of each plank of the tile, row by row, from 0 (light) to 1 (dark): fixed, so the floor never changes. */
const SHADES = [
  [0.2, 0.7],
  [0.9, 0.4],
  [0.1, 0.55],
  [0.65, 0.3],
  [0.45, 1],
  [0.8, 0.15],
  [0.35, 0.6],
  [0.75, 0],
] as const

/** Parquet floor for a room of `length` × `width` cm: a tile of staggered planks, repeated. */
export function parquetTexture(
  { length, width }: { length: number; width: number },
  colors: Pick<SceneColors, 'parquetJoint' | 'parquetLight' | 'parquetDark'>,
): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TILE_PX
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const light = new Color(colors.parquetLight)
    const dark = new Color(colors.parquetDark)
    ctx.fillStyle = colors.parquetJoint
    ctx.fillRect(0, 0, TILE_PX, TILE_PX)
    SHADES.forEach((row, r) => {
      const offset = r % 2 ? PLANK.width / 2 : 0
      // One plank more than fits: on odd rows, the first one continues on the other side of the tile.
      for (let k = 0; k <= row.length; k++) {
        ctx.fillStyle = light.clone().lerp(dark, row[k % row.length]).getStyle()
        ctx.fillRect(k * PLANK.width - offset + 1, r * PLANK.height + 1, PLANK.width - 2, PLANK.height - 2)
      }
    })
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(length / TILE_CM, width / TILE_CM)
  texture.anisotropy = 8
  return texture
}
