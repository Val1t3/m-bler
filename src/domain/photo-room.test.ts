import { z } from 'zod'
import { DimensionSchema, GenerateRequestSchema, GeneratedRoomSchema, PhotoAnalysisSchema, dimensionLimits, measurementError, measurementFields, type PhotoAnalysis } from './photo-room'

const item = (key: string, kind: 'furniture' | 'window' | 'door') => ({ key, kind, name: key, description: '', location: '' })

const analysis: PhotoAnalysis = {
  orientation: 'The window is on the top wall.',
  items: [item('desk', 'furniture'), item('window', 'window'), item('door', 'door')],
  measurements: [
    { itemKey: 'desk', dimension: 'width', hint: 'Along the wall' },
    { itemKey: 'desk', dimension: 'width', hint: 'Again' },
    { itemKey: 'window', dimension: 'sill', hint: 'From the floor' },
    { itemKey: 'window', dimension: 'depth', hint: 'A window has no depth' },
    { itemKey: 'door', dimension: 'sill', hint: 'A door has no sill' },
    { itemKey: 'ghost', dimension: 'width', hint: 'Unknown item' },
  ],
}

describe('photo room', () => {
  it('asks only for the measurements that make sense, once each', () => {
    expect(measurementFields(analysis).map((f) => [f.id, f.hint])).toEqual([
      ['desk:width', 'Along the wall'],
      ['window:sill', 'From the floor'],
    ])
  })

  it('limits each dimension according to the kind of item', () => {
    expect(dimensionLimits('furniture', 'depth')).toEqual({ min: 1, max: 1000 })
    expect(dimensionLimits('window', 'width')).toEqual({ min: 20, max: 1000 })
    expect(dimensionLimits('door', 'sill')).toBeUndefined()
  })

  it('refuses a measurement out of its limits, or that is not a number', () => {
    const [width, sill] = measurementFields(analysis)
    expect(measurementError(width, 120)).toBeUndefined()
    expect(measurementError(sill, 0)).toBeUndefined()
    expect(measurementError(width, Number.NaN)).toBe('desk: the width must be between {{range 1 1000}}.')
    expect(measurementError(sill, 700)).toBe('window: the sill height must be between {{range 0 600}}.')
  })

  it('lets every measurement the form accepts through to the relay', () => {
    const mins = (['furniture', 'window', 'door'] as const).flatMap((kind) => DimensionSchema.options.flatMap((d) => dimensionLimits(kind, d)?.min ?? []))
    expect(mins).toContain(0)
    for (const value of mins) {
      const request = {
        room: { length: 400, width: 300, height: 250 },
        photos: [{ mediaType: 'image/jpeg', data: 'AAAA' }],
        analysis,
        measurements: [{ itemKey: 'window', dimension: 'sill', value }],
      }
      expect(GenerateRequestSchema.safeParse(request).success).toBe(true)
    }
  })

  it('describes the answers of Claude as JSON schemas', () => {
    expect(() => z.toJSONSchema(PhotoAnalysisSchema)).not.toThrow()
    expect(() => z.toJSONSchema(GeneratedRoomSchema)).not.toThrow()
  })
})
