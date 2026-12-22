import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { serializeScene } from '@/domain/import'
import { cn } from '@/lib/utils'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { DIALOG_CLASS, INPUT_CLASS, MESSAGE_CLASS } from './dialog-styles'
import { FormField } from './FormField'
import { useReturnFocus } from './useReturnFocus'

type Message = { tone: 'error' | 'info'; text: string }

/**
 * The scene as JSON, to copy or save; or a JSON pasted or loaded from a file, to import.
 * The import goes through the store, which parses it tolerantly and refuses what it cannot repair.
 */
export function ExportImportDialog() {
  const closeDialog = useUiStore((s) => s.closeDialog)
  const returnFocus = useReturnFocus()
  // The scene when the dialog opened: the text is the user's to edit from then on.
  const [text, setText] = useState(() => serializeScene(useLayoutStore.getState().scene))
  const [message, setMessage] = useState<Message>()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setMessage({ tone: 'info', text: 'Copied to the clipboard.' })
    } catch {
      setMessage({ tone: 'error', text: 'The browser refused to copy: select the text and press Ctrl+C.' })
    }
  }

  const load = async (file: File | undefined) => {
    if (!file) return
    setText(await file.text())
    setMessage(undefined)
  }

  const importText = () => {
    const error = useLayoutStore.getState().importScene(text)
    if (error) return setMessage({ tone: 'error', text: error })
    const ui = useUiStore.getState()
    ui.select(null)
    ui.requestFit()
    ui.closeDialog()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className={cn(DIALOG_CLASS, 'sm:max-w-[640px]')} showCloseButton={false} {...returnFocus}>
        <DialogTitle className="text-2xl">Export / import JSON</DialogTitle>
        <DialogDescription className="text-[13px]">
          The text below describes the room, the catalog and the layout. Copy it to keep it, or paste a JSON and import it.
        </DialogDescription>
        <Textarea
          aria-label="Scene JSON"
          spellCheck={false}
          className="max-h-[50vh] min-h-[220px] bg-card font-mono text-[13px] leading-snug"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p role="alert" className={cn(MESSAGE_CLASS, message?.tone === 'error' ? 'text-danger' : 'text-muted-foreground')}>
          {message?.text}
        </p>
        <FormField label="Or load a .json file">
          <Input className={INPUT_CLASS} type="file" accept=".json,application/json" onChange={(e) => void load(e.target.files?.[0])} />
        </FormField>
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-full" onClick={closeDialog}>
            Close
          </Button>
          <Button type="button" variant="outline" className="rounded-full" onClick={() => void copy()}>
            Copy
          </Button>
          <Button type="button" className="rounded-full" onClick={importText}>
            Import this JSON
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
