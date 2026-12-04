import { useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Check } from 'lucide-react'
import { cn } from '../../lib/cn'

const shell = 'glass-chip rounded-control px-4 text-base text-ink focus-within:border-accent/60'

export function SelectField({ label, children, className, error, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-ink-2">{label}</label>
      <div className={cn(shell, 'min-h-12', error && 'border-danger/60')}>
        <select id={id} className="min-h-12 w-full bg-transparent text-base focus:outline-none [&>option]:bg-navy-900" {...rest}>
          {children}
        </select>
      </div>
      {error && <p className="text-[13px] text-danger">{error}</p>}
    </div>
  )
}

export function TextAreaField({ label, hint, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-ink-2">{label}</label>
      <div className={cn(shell, 'py-3')}>
        <textarea id={id} rows={3} className="w-full resize-y bg-transparent text-base placeholder:text-ink-3 focus:outline-none" {...rest} />
      </div>
      {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
    </div>
  )
}

/** Multi-select chips (checkbox semantics). */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Array<{ value: T; label: string }>
  value: T[]
  onChange: (v: T[]) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-[13px] font-medium text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.value)
          return (
            <label
              key={o.value}
              className={cn(
                'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border px-3.5 text-sm transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-bright',
                on ? 'border-accent/60 bg-accent/20 text-ink' : 'border-white/12 bg-white/5 text-ink-2',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                onChange={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
              />
              {on && <Check size={14} aria-hidden />}
              {o.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Single-choice segmented control (radio semantics). */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: Array<{ value: T; label: string }>; value: T; onChange: (v: T) => void }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="glass-chip flex rounded-pill p-1">
        {options.map((o) => (
          <label key={o.value} className={cn('flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-pill px-3 text-sm font-medium transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-bright', value === o.value ? 'bg-ink text-navy-950' : 'text-ink-2')}>
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
