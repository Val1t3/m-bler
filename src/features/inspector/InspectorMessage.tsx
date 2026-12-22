/** Why the inspector refused the last edit; announced to screen readers. */
export function InspectorMessage({ message }: { message: string | undefined }) {
  return (
    <p role="alert" className="mt-1.5 mb-0 min-h-[1em] text-[13px] text-destructive">
      {message}
    </p>
  )
}
