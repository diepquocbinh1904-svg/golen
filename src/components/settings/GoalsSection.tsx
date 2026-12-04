import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Sparkles, Target } from 'lucide-react'
import { useBodyLogs, useGoals, useNutritionTargets, useProfile, useToday } from '../../hooks/useData'
import { useJustOpened } from '../../hooks/useJustOpened'
import { formatKg, formatNumber } from '../../lib/format'
import { ageOn, suggestTargets, type Sex } from '../../lib/nutrition'
import { numberField } from '../../lib/validation'
import { activateGoal, GOAL_STATUS_LABEL, GOAL_TYPE_LABEL, setGoalStatus, setNutritionTarget, targetOn, validateTargets, type TargetInput } from '../../services/goals'
import type { GoalPhase } from '../../types/domain'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Field } from '../ui/Field'
import { GlassCard } from '../ui/GlassCard'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/toastContext'
import { GoalSheet } from './GoalSheet'

const statusTone = { active: 'accent', planned: 'neutral', completed: 'success', archived: 'neutral' } as const

export function GoalsSection() {
  const goals = useGoals()
  const targets = useNutritionTargets()
  const { today } = useToday()
  const toast = useToast()
  const [editing, setEditing] = useState<GoalPhase | null | 'new'>(null)
  const [targetsOpen, setTargetsOpen] = useState(false)

  const active = goals?.find((g) => g.status === 'active') ?? null
  const currentTarget = targets ? targetOn(targets, today) : null

  async function run(fn: () => Promise<void>, ok: string) {
    try {
      await fn()
      toast(ok)
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    }
  }

  return (
    <GlassCard title="Giai đoạn mục tiêu" action={<Button size="md" icon={<Plus size={16} />} onClick={() => setEditing('new')}>Tạo mới</Button>}>
      {goals && goals.length === 0 && (
        <EmptyState icon={Target} title="Tạo mục tiêu đầu tiên" body="Recomp, tăng cơ, giảm mỡ hay duy trì. Khi đổi mục tiêu, mục tiêu cũ vẫn được lưu lại." />
      )}

      <ul className="flex flex-col gap-2">
        {goals?.map((g) => (
          <li key={g.id} className="rounded-2xl border border-white/8 bg-white/4 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-lg font-semibold">{g.name}</p>
                <p className="text-[13px] text-ink-3">
                  {GOAL_TYPE_LABEL[g.goal_type]} · {g.start_date}
                  {g.end_date ? ` → ${g.end_date}` : ''}
                </p>
                {(g.starting_weight_kg != null || g.target_weight_kg != null) && (
                  <p className="mt-1 text-[13px] text-ink-2 tabular">
                    {g.starting_weight_kg != null ? formatKg(g.starting_weight_kg) : '—'} → {g.target_weight_kg != null ? formatKg(g.target_weight_kg) : '—'} kg
                  </p>
                )}
              </div>
              <Badge tone={statusTone[g.status]} dot={g.status === 'active'}>{GOAL_STATUS_LABEL[g.status]}</Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="md" variant="ghost" icon={<Pencil size={14} />} onClick={() => setEditing(g)}>Sửa</Button>
              {g.status !== 'active' && (
                <Button size="md" variant="ghost" onClick={() => run(() => activateGoal(g, today), 'Đã kích hoạt. Mục tiêu trước được lưu vào lịch sử.')}>Kích hoạt</Button>
              )}
              {g.status === 'active' && (
                <Button size="md" variant="ghost" onClick={() => confirm('Đánh dấu giai đoạn này đã hoàn thành?') && run(() => setGoalStatus(g, 'completed', today), 'Đã hoàn thành giai đoạn.')}>Hoàn thành</Button>
              )}
              {g.status !== 'archived' && g.status !== 'active' && (
                <Button size="md" variant="ghost" onClick={() => run(() => setGoalStatus(g, 'archived', today), 'Đã lưu trữ.')}>Lưu trữ</Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div id="nutrition-targets" className="mt-5 border-t border-white/8 pt-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Mục tiêu dinh dưỡng hiện tại</p>
            {currentTarget ? (
              <p className="text-[13px] text-ink-2 tabular">
                {formatNumber(currentTarget.calorie_target)} kcal · P {formatNumber(currentTarget.protein_target_g)}g · C {formatNumber(currentTarget.carbs_target_g)}g · F {formatNumber(currentTarget.fat_target_g)}g
                <span className="text-ink-3"> · từ {currentTarget.effective_from}</span>
              </p>
            ) : (
              <p className="text-[13px] text-ink-3">Chưa đặt.</p>
            )}
          </div>
          <Button size="md" onClick={() => setTargetsOpen(true)}>{currentTarget ? 'Đổi' : 'Đặt'}</Button>
        </div>
        <p className="mt-2 text-[12px] text-ink-3">Đổi mục tiêu chỉ áp dụng từ hôm nay. Những ngày trước giữ nguyên mục tiêu cũ.</p>
      </div>

      <GoalSheet open={editing !== null} goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      <TargetSheet open={targetsOpen} onClose={() => setTargetsOpen(false)} goal={active} current={currentTarget} today={today} />
    </GlassCard>
  )
}

function TargetSheet({ open, onClose, goal, current, today }: { open: boolean; onClose: () => void; goal: GoalPhase | null; current: TargetInput | null; today: string }) {
  const goalId = goal?.id ?? null
  const toast = useToast()
  const [f, setF] = useState({ kcal: '', p: '', c: '', fat: '' })
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})

  if (useJustOpened(open)) {
    setErrors({})
    setF({
      kcal: current ? String(current.calorie_target) : '',
      p: current ? String(current.protein_target_g) : '',
      c: current ? String(current.carbs_target_g) : '',
      fat: current ? String(current.fat_target_g) : '',
    })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const [kcal, ke] = numberField(f.kcal, 'Calo', { required: true })
    const [p, pe] = numberField(f.p, 'Protein', { required: true, min: 0 })
    const [c, ce] = numberField(f.c, 'Carbs', { required: true, min: 0 })
    const [fat, fe] = numberField(f.fat, 'Fat', { required: true, min: 0 })
    const v = validateTargets({ calorie_target: kcal, protein_target_g: p, carbs_target_g: c, fat_target_g: fat })
    const errs = { kcal: ke ?? v.calorie_target, p: pe ?? v.protein_target_g, c: ce ?? v.carbs_target_g, fat: fe ?? v.fat_target_g }
    if (Object.values(errs).some(Boolean)) return setErrors(errs)
    try {
      await setNutritionTarget(goalId, { calorie_target: kcal!, protein_target_g: p!, carbs_target_g: c!, fat_target_g: fat! }, today)
      toast('Đã lưu mục tiêu dinh dưỡng.')
      onClose()
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    }
  }

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: e.target.value })
    setErrors({})
  }

  return (
    <Sheet open={open} onClose={onClose} title="Mục tiêu dinh dưỡng">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <SuggestBox
          goal={goal}
          today={today}
          onApply={(s) => {
            setF({ kcal: String(s.calorie_target), p: String(s.protein_target_g), c: String(s.carbs_target_g), fat: String(s.fat_target_g) })
            setErrors({})
          }}
        />
        <Field label="Calo mỗi ngày" suffix="kcal" inputMode="numeric" value={f.kcal} onChange={set('kcal')} error={errors.kcal} />
        <div className="grid grid-cols-3 gap-3">
          <Field label="Protein" suffix="g" inputMode="numeric" value={f.p} onChange={set('p')} error={errors.p} />
          <Field label="Carbs" suffix="g" inputMode="numeric" value={f.c} onChange={set('c')} error={errors.c} />
          <Field label="Fat" suffix="g" inputMode="numeric" value={f.fat} onChange={set('fat')} error={errors.fat} />
        </div>
        <p className="text-[12px] text-ink-3">Áp dụng từ hôm nay ({today}).</p>
        <Button type="submit" variant="primary" size="lg" className="w-full">Lưu</Button>
      </form>
    </Sheet>
  )
}

const SEX_KEY = 'golen.sex'
const GOAL_WORD: Record<GoalPhase['goal_type'], string> = { cutting: 'giảm mỡ, −20%', bulking: 'tăng cơ, +10%', recomposition: 'recomp, −5%', maintenance: 'giữ cân', custom: 'giữ cân' }

/** TDEE-based starting point. Only fills the fields; the user still reviews and saves. */
function SuggestBox({ goal, today, onApply }: { goal: GoalPhase | null; today: string; onApply: (s: TargetInput) => void }) {
  const profile = useProfile()
  const logs = useBodyLogs()
  const [sex, setSex] = useState<Sex>(() => (localStorage.getItem(SEX_KEY) === 'female' ? 'female' : 'male'))
  const weight = logs?.find((l) => l.weight_kg != null && !l.deleted_at)?.weight_kg ?? null
  const age = ageOn(profile?.date_of_birth, today)
  const height = profile?.height_cm ?? null
  const days = goal?.training_frequency ?? profile?.training_days.length ?? 3
  const goalType = goal?.goal_type ?? 'maintenance'

  const missing = [height == null && 'chiều cao', age == null && 'ngày sinh', weight == null && 'một lần cân'].filter(Boolean)
  const s = missing.length ? null : suggestTargets({ sex, weightKg: weight!, heightCm: height!, ageYears: age!, trainingDays: days, goalType })

  const pick = (v: Sex) => {
    setSex(v)
    localStorage.setItem(SEX_KEY, v)
  }

  return (
    <div className="rounded-2xl border border-accent/30 bg-accent/8 p-4 text-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-medium text-ink"><Sparkles size={16} className="text-accent-bright" aria-hidden />Gợi ý theo cơ thể bạn</p>
        <div role="radiogroup" aria-label="Giới tính (dùng cho công thức)" className="flex rounded-full bg-navy-900/60 p-0.5 text-[12px]">
          {(['male', 'female'] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={sex === v} onClick={() => pick(v)} className={`min-h-8 rounded-full px-3 ${sex === v ? 'bg-accent text-white' : 'text-ink-2'}`}>
              {v === 'male' ? 'Nam' : 'Nữ'}
            </button>
          ))}
        </div>
      </div>
      {s ? (
        <>
          <p className="text-ink-2">
            Tiêu hao mỗi ngày ≈ <b className="text-ink tabular">{formatNumber(s.tdee)} kcal</b> ({days} buổi tập/tuần). Mục tiêu {GOAL_WORD[goalType]}:{' '}
            <b className="text-ink tabular">{formatNumber(s.calorie_target)} kcal</b>, P {s.protein_target_g}g · C {s.carbs_target_g}g · F {s.fat_target_g}g.
          </p>
          <Button size="md" variant="ghost" className="mt-3" onClick={() => onApply(s)}>Dùng gợi ý này</Button>
          <p className="mt-2 text-[12px] text-ink-3">Công thức Mifflin-St Jeor, chỉ là điểm khởi đầu. Theo dõi cân 2–3 tuần rồi chỉnh.</p>
        </>
      ) : (
        <p className="text-ink-2">Cần thêm {missing.join(', ')} để tính. Điền ở Cài đặt → Hồ sơ{weight == null ? ' và ghi cân' : ''}.</p>
      )}
    </div>
  )
}
