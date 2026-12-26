/** The inputs the property panels share: each sends its value when it is left, not on every key. */
import * as React from 'react'

export interface TextFieldProps {
  label: string
  value: string
  onCommit: (value: string) => void
  className?: string
}

export function TextField({ label, value, onCommit, className }: TextFieldProps): React.ReactElement {
  const [draft, setDraft] = React.useState(value)
  React.useEffect(() => { setDraft(value) }, [value])
  return (
    <label className={className === undefined ? 'wdw-field' : `wdw-field ${className}`}>
      {label}
      <input
        className="wdw-input"
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => { if (draft !== value) onCommit(draft) }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
    </label>
  )
}

export interface NumberFieldProps {
  label: string
  value: number
  onCommit: (value: number) => void
}

export function NumberField({ label, value, onCommit }: NumberFieldProps): React.ReactElement {
  const [draft, setDraft] = React.useState(String(value))
  React.useEffect(() => { setDraft(String(value)) }, [value])
  return (
    <label className="wdw-field wdw-prop-number">
      {label}
      <input
        className="wdw-input"
        inputMode="numeric"
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => {
          const next = Number(draft)
          if (draft.trim() !== '' && Number.isInteger(next) && next !== value) onCommit(next)
          else setDraft(String(value))
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
    </label>
  )
}

export interface OptionalNumberFieldProps {
  label: string
  /** What the field shows when nothing is set here, for example the value a definition inherits. */
  placeholder?: string
  value: number | undefined
  onCommit: (value: number | undefined) => void
}

/** A number that may stay unset: an empty field means "not set here". */
export function OptionalNumberField({ label, placeholder, value, onCommit }: OptionalNumberFieldProps): React.ReactElement {
  const text = value === undefined ? '' : String(value)
  const [draft, setDraft] = React.useState(text)
  React.useEffect(() => { setDraft(text) }, [text])
  return (
    <label className="wdw-field wdw-prop-number">
      {label}
      <input
        className="wdw-input"
        inputMode="numeric"
        value={draft}
        placeholder={placeholder}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => {
          if (draft.trim() === '') {
            if (value !== undefined) onCommit(undefined)
            return
          }
          const next = Number(draft)
          if (Number.isInteger(next) && next !== value) onCommit(next)
          else setDraft(text)
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
    </label>
  )
}
