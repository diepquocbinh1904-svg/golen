import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { numberField } from '../../lib/validation'
import { completeOnboarding, goalFromWeights, ONBOARDED_KEY } from '../../services/onboarding'
import { WEEKDAYS } from '../../services/profile'
import type { Weekday } from '../../types/domain'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { ChipGroup } from '../ui/FormControls'
import { useToast } from '../ui/toastContext'

const STEPS = [
  { title: 'Chào bạn! Mình gọi bạn là gì?', hint: 'Tên này chỉ hiện trong app, để chào bạn mỗi sáng.' },
  { title: 'Cân nặng của bạn', hint: 'Nhập hôm nay và con số bạn muốn đạt. Golen sẽ tự đặt mục tiêu.' },
  { title: 'Bạn tập những ngày nào?', hint: 'Dùng để tính chuỗi kỷ luật và gợi ý calo. Đổi lúc nào cũng được.' },
] as const

/** First-run setup, about 30 seconds. Every step can be skipped. */
export function Onboarding({ today, onDone }: { today: string; onDone: () => void }) {
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [weight, setWeight] = useState('')
  const [target, setTarget] = useState('')
  const [days, setDays] = useState<Weekday[]>(['mon', 'wed', 'fri'])
  const [errors, setErrors] = useState<{ weight?: string; target?: string }>({})
  const [busy, setBusy] = useState(false)

  const [w, we] = numberField(weight, 'Cân nặng', { min: 20, max: 400 })
  const [t, te] = numberField(target, 'Cân nặng mục tiêu', { min: 20, max: 400 })
  const implied = goalFromWeights(w, t)

  function skip() {
    localStorage.setItem(ONBOARDED_KEY, '1')
    onDone()
  }

  async function next(e: FormEvent) {
    e.preventDefault()
    if (step === 1 && (we || te)) return setErrors({ weight: we, target: te })
    if (step < STEPS.length - 1) return setStep(step + 1)
    setBusy(true)
    try {
      await completeOnboarding({ name, weight: w, target: t, days }, today)
      toast(name.trim() ? `Xong! Cố lên nhé, ${name.trim()}.` : 'Xong! Cố lên nhé.')
      onDone()
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
      setBusy(false)
    }
  }

  const s = STEPS[step]
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="onb-title" className="fixed inset-0 z-50 flex items-end justify-center bg-navy-1000/70 backdrop-blur-sm md:items-center">
      <form onSubmit={next} noValidate className="glass-strong w-full rounded-t-[28px] px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+20px)] md:max-w-md md:rounded-[28px] md:pb-5">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex gap-1.5" aria-label={`Bước ${step + 1} trên ${STEPS.length}`}>
            {STEPS.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-accent-bright' : i < step ? 'w-3 bg-accent/60' : 'w-3 bg-white/20'}`} />
            ))}
          </div>
          <button type="button" onClick={skip} className="min-h-11 px-2 text-[13px] text-ink-3 hover:text-ink">Bỏ qua</button>
        </div>

        <h2 id="onb-title" className="font-display text-2xl font-semibold">{s.title}</h2>
        <p className="mt-1 mb-5 text-sm text-ink-2">{s.hint}</p>

        {step === 0 && <Field key="name" label="Tên của bạn" autoComplete="nickname" placeholder="Ví dụ: Bình" value={name} onChange={(e) => setName(e.target.value)} autoFocus />}

        {step === 1 && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field key="w" label="Hôm nay" suffix="kg" inputMode="decimal" placeholder="70,5" value={weight} error={errors.weight} onChange={(e) => { setWeight(e.target.value); setErrors({}) }} autoFocus />
              <Field label="Mục tiêu" suffix="kg" inputMode="decimal" placeholder="65" value={target} error={errors.target} onChange={(e) => { setTarget(e.target.value); setErrors({}) }} />
            </div>
            {w != null && t != null && !we && !te && (
              <p className="rounded-2xl bg-accent/10 px-4 py-3 text-sm text-ink-2">
                Mục tiêu: <b className="text-ink">{implied.name}</b>
                {implied.goal_type !== 'maintenance' && <> · {Math.abs(w - t).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} kg</>}
              </p>
            )}
          </div>
        )}

        {step === 2 && <ChipGroup label="Ngày tập trong tuần" options={WEEKDAYS} value={days} onChange={setDays} />}

        <div className="mt-6 flex gap-2">
          {step > 0 && (
            <Button variant="ghost" size="lg" icon={<ArrowLeft size={18} />} onClick={() => setStep(step - 1)} disabled={busy}>
              Lại
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="flex-1"
            disabled={busy}
            trailingIcon={step === STEPS.length - 1 ? <Check size={18} /> : <ArrowRight size={18} />}
          >
            {busy ? 'Đang lưu…' : step === STEPS.length - 1 ? 'Bắt đầu' : 'Tiếp'}
          </Button>
        </div>
      </form>
    </div>
  )
}
