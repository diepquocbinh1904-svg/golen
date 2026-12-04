import { useState, type FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { useToday } from '../../hooks/useData'
import { useJustOpened } from '../../hooks/useJustOpened'
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../../lib/dates'
import { numberField } from '../../lib/validation'
import { BODY_FAT_METHOD_LABEL, createBodyLog, updateBodyLog, validateBodyLog, type BodyLogInput } from '../../services/bodyLogs'
import type { BodyFatMethod, BodyLog } from '../../types/domain'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { SelectField, TextAreaField } from '../ui/FormControls'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/toastContext'

const MEASURES = [
  ['waist_cm', 'Vòng eo'],
  ['chest_cm', 'Vòng ngực'],
  ['arm_cm', 'Vòng tay'],
  ['thigh_cm', 'Vòng đùi'],
  ['hip_cm', 'Vòng hông'],
] as const

type FormState = Record<'weight' | 'bodyFat' | (typeof MEASURES)[number][0] | 'notes' | 'when', string> & { method: BodyFatMethod | '' }

function initial(log: BodyLog | null, tz: string): FormState {
  const s = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
  return {
    when: toDateTimeLocalValue(log?.recorded_at ?? new Date(), tz),
    weight: s(log?.weight_kg),
    bodyFat: s(log?.body_fat_pct),
    method: log?.body_fat_method ?? '',
    waist_cm: s(log?.waist_cm),
    chest_cm: s(log?.chest_cm),
    arm_cm: s(log?.arm_cm),
    thigh_cm: s(log?.thigh_cm),
    hip_cm: s(log?.hip_cm),
    notes: log?.notes ?? '',
  }
}

/** Create or edit a body log. Weight first — the one-handed daily action. */
export function BodyLogSheet({ open, onClose, log = null }: { open: boolean; onClose: () => void; log?: BodyLog | null }) {
  const { tz } = useToday()
  const toast = useToast()
  const [f, setF] = useState<FormState>(() => initial(log, tz))
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)

  if (useJustOpened(open)) {
    setF(initial(log, tz))
    setErrors({})
    setMore(!!log && MEASURES.some(([k]) => log[k] != null || log.body_fat_pct != null))
  }

  const set = (k: keyof FormState) => (e: { target: { value: string } }) => {
    setF((s) => ({ ...s, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: undefined, form: undefined }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string | undefined> = {}
    const [weight, we] = numberField(f.weight, 'Cân nặng', { min: 20, max: 400 })
    const [bodyFat, be] = numberField(f.bodyFat, 'Body fat', { min: 0, max: 100, exclusiveMin: true })
    errs.weight = we
    errs.bodyFat = be
    const m: Record<string, number | null> = {}
    for (const [k, label] of MEASURES) {
      const [v, err] = numberField(f[k], label, { min: 0, max: 300, exclusiveMin: true })
      m[k] = v
      errs[k] = err
    }
    const recorded = fromDateTimeLocalValue(f.when, tz)
    if (!recorded) errs.when = 'Thời gian không hợp lệ.'
    if (Object.values(errs).some(Boolean)) return setErrors(errs)

    const input: BodyLogInput = {
      recorded_at: recorded!,
      weight_kg: weight,
      body_fat_pct: bodyFat,
      body_fat_method: bodyFat != null ? (f.method || null) : null,
      waist_cm: m.waist_cm,
      chest_cm: m.chest_cm,
      arm_cm: m.arm_cm,
      thigh_cm: m.thigh_cm,
      hip_cm: m.hip_cm,
      notes: f.notes.trim() || null,
    }
    const formErr = validateBodyLog(input)
    if (formErr) return setErrors({ form: formErr })

    setBusy(true)
    try {
      if (log) await updateBodyLog(log, input)
      else await createBodyLog(input)
      toast(log ? 'Đã cập nhật.' : 'Đã lưu.')
      onClose()
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={log ? 'Sửa lần ghi' : 'Ghi cân nặng'}>
      <form onSubmit={submit} noValidate className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
        <Field
          label="Cân nặng"
          suffix="kg"
          inputMode="decimal"
          placeholder="72,4"
          autoFocus={!log}
          value={f.weight}
          onChange={set('weight')}
          error={errors.weight}
          className="[&_input]:font-display [&_input]:text-3xl [&_input]:font-semibold"
        />
        <Field label="Thời gian" type="datetime-local" value={f.when} onChange={set('when')} error={errors.when} />

        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="flex min-h-11 items-center gap-2 text-sm font-medium text-accent-bright">
          <ChevronDown size={16} className={more ? 'rotate-180 transition' : 'transition'} aria-hidden />
          Body fat và số đo (tuỳ chọn)
        </button>

        {more && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Body fat" suffix="%" inputMode="decimal" value={f.bodyFat} onChange={set('bodyFat')} error={errors.bodyFat} />
              <SelectField label="Cách đo" value={f.method} onChange={set('method')}>
                <option value="">Chọn…</option>
                {(Object.keys(BODY_FAT_METHOD_LABEL) as BodyFatMethod[]).map((k) => (
                  <option key={k} value={k}>{BODY_FAT_METHOD_LABEL[k]}</option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {MEASURES.map(([k, label]) => (
                <Field key={k} label={label} suffix="cm" inputMode="decimal" value={f[k]} onChange={set(k)} error={errors[k]} />
              ))}
            </div>
            <TextAreaField label="Ghi chú" value={f.notes} onChange={set('notes')} placeholder="Sau khi ngủ dậy, trước khi ăn" />
          </div>
        )}

        {errors.form && <p role="alert" className="text-sm text-danger">{errors.form}</p>}
        <Button type="submit" variant="primary" size="lg" disabled={busy} className="mt-1 w-full">
          {busy ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </form>
    </Sheet>
  )
}
