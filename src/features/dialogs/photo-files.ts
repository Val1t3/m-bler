import { createId } from '@/lib/ids'

/** Longest side of the photos sent to Claude, in pixels: beyond that, it sees no more detail. */
export const MAX_PHOTO_SIDE = 1568

const JPEG_QUALITY = 0.85
const JPEG_PREFIX = 'data:image/jpeg;base64,'

/** A photo ready to be sent. */
export interface PreparedPhoto {
  id: string
  /** Name of the file, for the user. */
  name: string
  /** The reduced JPEG, as a data URL: the thumbnail shows it as it is. */
  url: string
}

/** The size of an image reduced so that its longest side is at most `max`; a smaller one is kept. */
export function reducedSize(width: number, height: number, max = MAX_PHOTO_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** The content of a prepared photo, in base64. */
export const photoData = ({ url }: PreparedPhoto): string => url.slice(JPEG_PREFIX.length)

/**
 * Reduces a photo and converts it to JPEG. Drawing it again also leaves its metadata out,
 * the GPS position included. Throws an error with a message for the user if the browser cannot read it.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(`This browser cannot read “${file.name}”. Convert it to JPEG or PNG first.`)
  }
  const canvas = document.createElement('canvas')
  Object.assign(canvas, reducedSize(bitmap.width, bitmap.height))
  const url = drawJpeg(canvas, bitmap)
  bitmap.close()
  if (!url?.startsWith(JPEG_PREFIX)) throw new Error(`“${file.name}” could not be converted. Try another photo.`)
  return { id: createId('p'), name: file.name, url }
}

function drawJpeg(canvas: HTMLCanvasElement, bitmap: ImageBitmap): string | undefined {
  const context = canvas.getContext('2d')
  if (!context) return undefined
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
}
