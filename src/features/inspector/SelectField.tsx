interface SelectFieldProps<T extends string> {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onCommit: (value: T) => void
}

/** A labeled drop-down of the inspector; picking an option commits it at once. */
export function SelectField<T extends string>({ label, value, options, onCommit }: SelectFieldProps<T>) {
  return (
    <label className="grid min-w-0 gap-[3px] text-[13px] font-bold text-muted-foreground">
      <span>{label}</span>
      <select
        className="h-9 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm text-foreground shadow-xs"
        value={value}
        onChange={(e) => {
          const picked = options.find((o) => o.value === e.target.value)
          if (picked) onCommit(picked.value)
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
