import { useId, type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
  suffix?: string
}

/** Text/number input. Always 16px text so iOS Safari does not zoom in. */
export function Field({ label, hint, error, suffix, className, id, ...rest }: FieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const msgId = `${inputId}-msg`
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="text-[13px] font-medium text-ink-2">
        {label}
      </label>
      <div
        className={cn(
          'glass-chip flex min-h-12 items-center rounded-control px-4 transition focus-within:border-accent/60',
          error && 'border-danger/60',
        )}
      >
        <input
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={hint || error ? msgId : undefined}
          className="w-full bg-transparent text-base text-ink placeholder:text-ink-3 focus:outline-none"
          {...rest}
        />
        {suffix && <span className="ml-2 text-sm text-ink-3">{suffix}</span>}
      </div>
      {(error || hint) && (
        <p id={msgId} className={cn('text-[13px]', error ? 'text-danger' : 'text-ink-3')}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}
