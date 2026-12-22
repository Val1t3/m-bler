import { photoData, preparePhoto, reducedSize } from './photo-files'

describe('photo files', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reduces large photos and keeps small ones', () => {
    expect(reducedSize(4032, 3024)).toEqual({ width: 1568, height: 1176 })
    expect(reducedSize(3024, 4032)).toEqual({ width: 1176, height: 1568 })
    expect(reducedSize(800, 600)).toEqual({ width: 800, height: 600 })
    expect(reducedSize(10_000, 1)).toEqual({ width: 1568, height: 1 })
  })

  it('draws the photo again as a reduced JPEG', async () => {
    const bitmap = { width: 3136, height: 1568, close: vi.fn() }
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap))
    const drawImage = vi.fn()
    // jsdom has no canvas: only what the conversion uses is there.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as null)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,AAAA')
    const photo = await preparePhoto(new File(['x'], 'room.png', { type: 'image/png' }))
    expect(photo.name).toBe('room.png')
    expect(photoData(photo)).toBe('AAAA')
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1568, 784)
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('explains that the browser cannot read a file', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('decode')))
    await expect(preparePhoto(new File(['x'], 'room.heic'))).rejects.toThrow('This browser cannot read “room.heic”. Convert it to JPEG or PNG first.')
  })
})
