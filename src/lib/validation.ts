/** Parse a user-typed number; accepts "72,4" and "72.4". Empty → null. NaN → undefined (invalid). */
export function parseNumber(input: string): number | null | undefined {
  const s = input.trim().replace(',', '.')
  if (s === '') return null
  if (!/^-?\d+(\.\d+)?$/.test(s)) return undefined
  return Number(s)
}

export type Errors<K extends string> = Partial<Record<K, string>>

export function hasErrors(e: Record<string, string | undefined>): boolean {
  return Object.values(e).some(Boolean)
}

interface RangeOpts {
  required?: boolean
  min?: number // exclusive lower bound when exclusiveMin
  max?: number
  exclusiveMin?: boolean
  integer?: boolean
}

/** Returns [value, error]. Messages are user-facing Vietnamese. */
export function numberField(input: string, label: string, opts: RangeOpts = {}): [number | null, string | undefined] {
  const v = parseNumber(input)
  if (v === undefined) return [null, `${label} phải là số.`]
  if (v === null) return [null, opts.required ? `Nhập ${label.toLowerCase()}.` : undefined]
  if (opts.integer && !Number.isInteger(v)) return [null, `${label} phải là số nguyên.`]
  if (opts.min != null && (opts.exclusiveMin ? v <= opts.min : v < opts.min))
    return [null, `${label} phải ${opts.exclusiveMin ? 'lớn hơn' : 'từ'} ${opts.min}.`]
  if (opts.max != null && v > opts.max) return [null, `${label} tối đa ${opts.max}.`]
  return [v, undefined]
}
