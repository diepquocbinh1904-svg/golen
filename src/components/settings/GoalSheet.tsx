import { useEffect, useState, type FormEvent } from 'react'
import { useBodyLogs, useToday } from '../../hooks/useData'
import { numberField } from '../../lib/validation'
import { createGoal, GOAL_TYPE_LABEL, updateGoal, validateGoal, type GoalInput } from '../../services/goals'
import type { GoalPhase, GoalType } from '../../types/domain'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { SelectField, TextAreaField } from '../ui/FormControls'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/Toast'

interface Draft {
  name: string
  goal_type: GoalType
  start_date: string
  end_date: string
  starting_weight: string
  target_weight: string
  target_bf: string
  frequency: string
  notes: string
  activate: boolean
}

const num = (n: number | null) => (n == null ? '' : String(n).replace('.', ','))

export function GoalSheet({ open, onClose, goal }: { open: boolean; onClose: () => void; goal: GoalPhase | null }) {
  const { today } = useToday()
  const logs = useBodyLogs()
  const toast = useToast()
  const [d, setD] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const latestWeight = logs?.find((l) => l.weight_kg != null)?.weight_kg ?? null
    setErrors({})
    setD({
      name: goal?.name ?? '',
      goal_type: goal?.goal_type ?? 'recomposition',
      start_date: goal?.start_date ?? today,
      end_date: goal?.end_date ?? '',
      starting_weight: num(goal ? goal.starting_weight_kg : latestWeight),
      target_weight: num(goal?.target_weight_kg ?? null),
      target_bf: num(goal?.target_body_fat_pct ?? null),
      frequency: goal?.training_frequency == null ? '' : String(goal.training_frequency),
      notes: goal?.notes ?? '',
      activate: !goal,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goal])

  if (!d) return null
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => {
    setD({ ...d, [k]: e.target.value })
    setErrors({})
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const [sw, swe] = numberField(d!.starting_weight, 'Cân nặng bắt đầu', { min: 20, max: 400 })
    const [tw, twe] = numberField(d!.target_weight, 'Cân nặng mục tiêu', { min: 20, max: 400 })
    const [bf, bfe] = numberField(d!.target_bf, 'Body fat mục tiêu', { min: 0, max: 100, exclusiveMin: true })
    const [fq, fqe] = numberField(d!.frequency, 'Số buổi/tuần', { min: 0, max: 14, integer: true })
    const input: GoalInput = {
      name: d!.name,
      goal_type: d!.goal_type,
      start_date: d!.start_date,
      end_date: d!.end_date || null,
      starting_weight_kg: sw,
      target_weight_kg: tw,
      target_body_fat_pct: bf,
      training_frequency: fq,
      notes: d!.notes.trim() || null,
    }
    const errs = { ...validateGoal(input), starting_weight: swe, target_weight: twe, target_bf: bfe, frequency: fqe }
    if (Object.values(errs).some(Boolean)) return setErrors(errs)
    setBusy(true)
    try {
      if (goal) await updateGoal(goal, input)
      else await createGoal(input, { activate: d!.activate, today })
      toast(goal ? 'Đã cập nhật mục tiêu.' : d!.activate ? 'Đã tạo và kích hoạt mục tiêu. Mục tiêu cũ được lưu vào lịch sử.' : 'Đã tạo mục tiêu.')
      onClose()
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={goal ? 'Sửa giai đoạn mục tiêu' : 'Giai đoạn mục tiêu mới'}>
      <form onSubmit={submit} noValidate className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
        <Field label="Tên giai đoạn" value={d.name} onChange={set('name')} error={errors.name} placeholder="Recomp mùa đông" />
        <SelectField label="Loại mục tiêu" value={d.goal_type} onChange={set('goal_type')}>
          {(Object.keys(GOAL_TYPE_LABEL) as GoalType[]).map((k) => (
            <option key={k} value={k}>{GOAL_TYPE_LABEL[k]}</option>
          ))}
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bắt đầu" type="date" value={d.start_date} onChange={set('start_date')} error={errors.start_date} />
          <Field label="Kết thúc (tuỳ chọn)" type="date" value={d.end_date} onChange={set('end_date')} error={errors.end_date} />
          <Field label="Cân bắt đầu" suffix="kg" inputMode="decimal" value={d.starting_weight} onChange={set('starting_weight')} error={errors.starting_weight} />
          <Field label="Cân mục tiêu" suffix="kg" inputMode="decimal" value={d.target_weight} onChange={set('target_weight')} error={errors.target_weight} />
          <Field label="Body fat mục tiêu" suffix="%" inputMode="decimal" value={d.target_bf} onChange={set('target_bf')} error={errors.target_bf} />
          <Field label="Số buổi tập/tuần" inputMode="numeric" value={d.frequency} onChange={set('frequency')} error={errors.frequency} />
        </div>
        <TextAreaField label="Ghi chú" value={d.notes} onChange={set('notes')} />
        {!goal && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 accent-[var(--color-accent)]" checked={d.activate} onChange={(e) => setD({ ...d, activate: e.target.checked })} />
            Kích hoạt ngay (mục tiêu đang chạy sẽ chuyển sang "Đã hoàn thành", vẫn giữ nguyên lịch sử)
          </label>
        )}
        <Button type="submit" variant="primary" size="lg" disabled={busy} className="w-full">
          {busy ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </form>
    </Sheet>
  )
}
