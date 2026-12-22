import { useState } from 'react'
import type { RoomDraft } from '@/domain/room'
import { GenerationProgress } from './GenerationProgress'
import { MeasurementsForm } from './MeasurementsForm'
import type { PreparedPhoto } from './photo-files'
import { PhotoRoomForm } from './PhotoRoomForm'
import type { PhotoRoom } from './usePhotoRoom'

interface PhotoRoomStepsProps {
  photoRoom: PhotoRoom
  values: RoomDraft
  onChange: (values: RoomDraft) => void
  photos: readonly PreparedPhoto[]
  onPhotosChange: (update: (photos: readonly PreparedPhoto[]) => readonly PreparedPhoto[]) => void
  onBack: () => void
}

/** "From photos": the form or the progress of the current step. What was typed survives a failure and "Back". */
export function PhotoRoomSteps({ photoRoom, values, onChange, photos, onPhotosChange, onBack }: PhotoRoomStepsProps) {
  const { step, analyze, generate, cancel, back } = photoRoom
  const [measured, setMeasured] = useState<Readonly<Record<string, number>>>({})
  switch (step.type) {
    case 'photos':
      return (
        <PhotoRoomForm
          values={values}
          onChange={onChange}
          photos={photos}
          onPhotosChange={onPhotosChange}
          error={step.error}
          onBack={onBack}
          onSubmit={() => {
            // A new analysis may give the same keys to other items.
            setMeasured({})
            void analyze(values, photos)
          }}
        />
      )
    case 'measurements':
      return (
        <MeasurementsForm
          fields={step.fields}
          values={measured}
          onChange={(id, cm) => setMeasured((current) => ({ ...current, [id]: cm }))}
          error={step.error}
          onBack={back}
          onSubmit={(measurements) => void generate(values, photos, step.analysis, measurements)}
        />
      )
    case 'analyzing':
    case 'generating':
      return <GenerationProgress key={step.type} step={step.type} onCancel={cancel} />
    default: {
      const unknown: never = step
      return unknown
    }
  }
}
