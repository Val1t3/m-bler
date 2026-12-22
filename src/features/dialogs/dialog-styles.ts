/** Shared look of the app's dialogs, after the prototype: large radius, card background. A screen shorter than the dialog scrolls it. */
export const DIALOG_CLASS = 'max-h-[calc(100dvh-2rem)] gap-3 overflow-y-auto rounded-[28px] border-0 bg-card p-6 shadow-panel sm:max-w-[480px]'

export const INPUT_CLASS = 'bg-card text-foreground'

export const SELECT_CLASS = 'h-9 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm text-foreground shadow-xs'

/** A message under a form: an error, or a confirmation (tone `info`). */
export const MESSAGE_CLASS = 'm-0 min-h-[1.2em] text-sm'
