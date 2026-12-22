import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter } from '@/components/ui/dialog'

const STEPS = {
  analyzing: 'Claude is looking at your photos…',
  generating: 'Claude is placing your furniture…',
} as const

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

interface GenerationProgressProps {
  step: keyof typeof STEPS
  onCancel: () => void
}

/** Shown while Claude works: what it is doing, for how long, and a way to stop it. */
export function GenerationProgress({ step, onCancel }: GenerationProgressProps) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <>
      <div className="grid justify-items-center gap-3 py-6 text-center">
        <LoaderCircle aria-hidden className="size-9 animate-spin" />
        <p role="status" className="m-0 font-bold">
          {STEPS[step]}
        </p>
        <p className="m-0 text-sm tabular-nums">
          <span className="sr-only">Elapsed time: </span>
          {clock(seconds)}
        </p>
        <DialogDescription className="text-[13px]">It may take a few minutes. Your current room does not change until it is done.</DialogDescription>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" className="rounded-full" onClick={onCancel}>
          Cancel
        </Button>
      </DialogFooter>
    </>
  )
}
