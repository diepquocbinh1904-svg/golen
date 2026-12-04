import { useState, type FormEvent } from 'react'
import { ShieldCheck } from 'lucide-react'
import { useProfile } from '../../hooks/useData'
import { isValidIsoDate } from '../../lib/dates'
import { numberField } from '../../lib/validation'
import { EQUIPMENT_OPTIONS, saveProfile, WEEKDAYS } from '../../services/profile'
import type { ExperienceLevel, Profile, TrainingEnvironment } from '../../types/domain'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { ChipGroup, SelectField, TextAreaField } from '../ui/FormControls'
import { GlassCard } from '../ui/GlassCard'
import { useToast } from '../ui/toastContext'

const TIMEZONES = ['Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Europe/London', 'America/Los_Angeles', 'America/New_York']

export function ProfileSection() {
  const profile = useProfile()
  // Form keeps the user's unsaved edits if a sync updates the row meanwhile; remounts per account
  return profile ? <ProfileForm key={profile.id} initial={profile} /> : null
}

function ProfileForm({ initial }: { initial: Profile }) {
  const toast = useToast()
  const [p, setP] = useState<Profile>(initial)
  const [height, setHeight] = useState(initial.height_cm == null ? '' : String(initial.height_cm))
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState(false)

  const upd = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v })
  const text = (k: keyof Profile) => (e: { target: { value: string } }) => upd(k, (e.target.value || null) as never)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const [h, he] = numberField(height, 'Chiều cao', { min: 50, max: 260, exclusiveMin: true })
    const dobErr = p!.date_of_birth && !isValidIsoDate(p!.date_of_birth) ? 'Ngày sinh không hợp lệ.' : undefined
    if (he || dobErr) return setErrors({ height: he, dob: dobErr })
    setBusy(true)
    try {
      const { id: _id, created_at: _c, ...rest } = p!
      await saveProfile({ ...rest, height_cm: h, display_name: p!.display_name?.trim() || null })
      toast('Đã lưu hồ sơ.')
    } catch (err) {
      toast(`Không lưu được hồ sơ: ${(err as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassCard title="Hồ sơ" as="section">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên hiển thị" value={p.display_name ?? ''} onChange={text('display_name')} autoComplete="nickname" placeholder="Bình" />
          <Field label="Chiều cao" suffix="cm" inputMode="decimal" value={height} onChange={(e) => { setHeight(e.target.value); setErrors({}) }} error={errors.height} />
          <Field label="Ngày sinh (tuỳ chọn)" type="date" value={p.date_of_birth ?? ''} onChange={text('date_of_birth')} error={errors.dob} />
          <SelectField label="Kinh nghiệm tập" value={p.experience_level ?? ''} onChange={(e) => upd('experience_level', (e.target.value || null) as ExperienceLevel | null)}>
            <option value="">Chọn…</option>
            <option value="beginner">Mới bắt đầu (&lt; 1 năm)</option>
            <option value="intermediate">Trung cấp (1–3 năm)</option>
            <option value="advanced">Nâng cao (&gt; 3 năm)</option>
          </SelectField>
          <SelectField label="Nơi tập" value={p.training_environment ?? ''} onChange={(e) => upd('training_environment', (e.target.value || null) as TrainingEnvironment | null)}>
            <option value="">Chọn…</option>
            <option value="commercial_gym">Phòng gym</option>
            <option value="home_gym">Tập ở nhà</option>
            <option value="outdoor">Ngoài trời</option>
            <option value="mixed">Kết hợp</option>
          </SelectField>
          <SelectField label="Múi giờ" value={p.timezone} onChange={(e) => upd('timezone', e.target.value)}>
            {[...new Set([p.timezone, ...TIMEZONES])].map((z) => (
              <option key={z} value={z}>{z}</option>
            ))}
          </SelectField>
        </div>

        <ChipGroup label="Ngày tập trong tuần" options={WEEKDAYS} value={p.training_days} onChange={(v) => upd('training_days', v)} />
        <ChipGroup label="Thiết bị phòng tập của bạn" options={EQUIPMENT_OPTIONS} value={p.gym_equipment} onChange={(v) => upd('gym_equipment', v)} />
        <TextAreaField label="Kinh nghiệm tập luyện" value={p.training_experience ?? ''} onChange={text('training_experience')} placeholder="Tập gym 2 năm, từng tập bơi…" />
        <TextAreaField label="Sở thích ăn uống" value={p.dietary_preferences ?? ''} onChange={text('dietary_preferences')} placeholder="Ăn được hải sản, không ăn cay…" />

        <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium"><ShieldCheck size={16} className="text-success" aria-hidden />Sức khoẻ — riêng tư</p>
          <div className="flex flex-col gap-4">
            <TextAreaField label="Bệnh nền" value={p.health_conditions ?? ''} onChange={text('health_conditions')} placeholder="Huyết áp cao, tiểu đường type 2…" />
            <TextAreaField label="Chấn thương / hạn chế vận động" value={p.injuries ?? ''} onChange={text('injuries')} placeholder="Đau gối phải khi squat sâu…" />
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-ink-3">Chỉ bạn xem được. Dùng để AI Coach loại bài tập và món ăn không phù hợp. AI không chẩn đoán bệnh và không thay bác sĩ.</p>
        </div>

        <Button type="submit" variant="primary" size="lg" disabled={busy} className="w-full sm:w-auto sm:self-end">
          {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
        </Button>
      </form>
    </GlassCard>
  )
}
