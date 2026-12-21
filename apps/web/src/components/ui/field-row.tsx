import { type InputHTMLAttributes, type ReactNode, useId } from 'react'
import { MoneyInput } from './money-input'

// DL-CMP-09: a field inside a sheet as an iOS Settings row: the label at the left, the
// value typed at the right, on the `inset` fill. Group rows in one <ul> (FieldRows),
// with a hint or the first error below them. As in iOS, a field being typed in shows
// only its caret, no box around it.

/**
 * DL-PAT-02: a field still to fill in when Save was tapped is outlined in `warning`.
 * For any row holding a control marked aria-invalid.
 */
export const invalidRow =
  'has-[[aria-invalid=true]]:rounded-xl has-[[aria-invalid=true]]:outline-2 has-[[aria-invalid=true]]:-outline-offset-2 has-[[aria-invalid=true]]:outline-warning'
export function FieldRow({
  label,
  suffix,
  error,
  wide,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & {
  label: string
  /** The value takes the rest of the row, for text such as a payee's name. */
  wide?: boolean
  /** What follows the value, such as "%" or "MXN". */
  suffix?: string
  error?: boolean
}) {
  const id = useId()
  return (
    <li
      className={`flex min-h-[3.25rem] items-center gap-3 border-separator px-4 not-first:border-t ${invalidRow}`}
    >
      <label htmlFor={id} className={`${wide ? 'shrink-0' : 'flex-1'} text-[0.9375rem] text-text`}>
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        data-autofocus={props.autoFocus ? '' : undefined}
        className={`min-h-11 ${wide ? 'flex-1' : 'w-32'} min-w-0 text-ellipsis bg-transparent text-right text-[0.9375rem] text-text caret-brand placeholder:text-text-faint focus:outline-none`}
        {...props}
      />
      {suffix && <span className="-ml-2 text-[0.9375rem] text-text-muted">{suffix}</span>}
    </li>
  )
}

/** An amount in a FieldRow: grouped as it is typed, with the cents to come faint. */
export function MoneyRow({
  label,
  value,
  onChange,
  locale,
  decimals,
  shownDecimals,
  suffix,
  error,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'value' | 'onChange'> & {
  label: string
  value: string
  onChange: (value: string) => void
  locale: string
  decimals: number
  shownDecimals?: number
  /** The currency code after the amount. */
  suffix?: string
  error?: boolean
}) {
  const id = useId()
  return (
    <li
      className={`flex min-h-[3.25rem] items-center gap-3 border-separator px-4 not-first:border-t ${invalidRow}`}
    >
      <label htmlFor={id} className="shrink-0 text-[0.9375rem] text-text">
        {label}
      </label>
      <span className="flex min-w-0 flex-1 justify-end">
        <MoneyInput
          id={id}
          value={value}
          onChange={onChange}
          locale={locale}
          decimals={decimals}
          {...(shownDecimals === undefined ? {} : { shownDecimals })}
          aria-invalid={error ? true : undefined}
          className="min-h-11 max-w-full text-right text-[0.9375rem] text-text"
          {...props}
        />
      </span>
      {suffix && <span className="-ml-1.5 text-[0.9375rem] text-text-muted">{suffix}</span>}
    </li>
  )
}

export function FieldRows({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <ul className="rounded-2xl bg-inset">{children}</ul>
      {note}
    </div>
  )
}

/** The line under a group of fields: a hint in `text-muted`, an error in `warning`. */
export function FieldNote({ children, error }: { children: ReactNode; error?: boolean }) {
  return (
    <p
      role={error ? 'alert' : undefined}
      className={`px-4 text-[0.8125rem] ${error ? 'text-warning' : 'text-text-muted'}`}
    >
      {children}
    </p>
  )
}
