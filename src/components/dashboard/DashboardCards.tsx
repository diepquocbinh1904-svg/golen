import { Dumbbell, Plus, Salad, Scale, Sparkles, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { addDays, localDate, weekdayIndex } from '../../lib/dates'
import { cn } from '../../lib/cn'
import { formatKg, formatNumber, formatSigned, formatTime } from '../../lib/format'
import { goalProgress } from '../../lib/metrics'
import { BODY_FAT_METHOD_LABEL, dailyWeights, weightSummary } from '../../services/bodyLogs'
import { WEEKDAYS } from '../../services/profile'
import type { BodyLog, GoalPhase, NutritionGoal, Profile } from '../../types/domain'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { GlassCard } from '../ui/GlassCard'
import { ProgressBar, ProgressRing } from '../ui/Progress'
import { TrendChart } from '../ui/TrendChart'

const Stat = ({ value, unit, size = 'xl' }: { value: string; unit?: string; size?: 'xl' | 'lg' }) => (
  <p className="flex items-baseline gap-1.5">
    <span className={cn('font-display font-semibold tracking-tight tabular', size === 'xl' ? 'text-6xl' : 'text-4xl')}>{value}</span>
    {unit && <span className="text-base text-ink-2">{unit}</span>}
  </p>
)

interface Ctx {
  logs: BodyLog[]
  today: string
  tz: string
}

/* ---------------- Weight ---------------- */
export function WeightCard({ logs, today, tz, goal, onLog }: Ctx & { goal: GoalPhase | null; onLog: () => void }) {
  const s = weightSummary(logs, today, tz)
  const latest = s.latest
  if (!latest || latest.weight_kg == null) {
    return (
      <GlassCard title="Cân nặng" className="md:col-span-2">
        <EmptyState
          icon={Scale}
          title="Bắt đầu bằng lần cân đầu tiên"
          body="Ghi mỗi sáng để thấy xu hướng thật, không bị nhiễu bởi nước hay bữa ăn."
          action={<Button variant="primary" onClick={onLog}>Ghi cân nặng</Button>}
        />
      </GlassCard>
    )
  }
  const trend = dailyWeights(logs, today, 7, tz).map((d) => ({ label: WEEKDAYS[weekdayIndex(d.date)].label, value: d.value }))
  const progress = goal ? goalProgress(goal.starting_weight_kg, s.avg7 ?? latest.weight_kg, goal.target_weight_kg) : null
  const latestDay = localDate(latest.recorded_at, tz)
  const bf = logs.find((l) => l.body_fat_pct != null)

  return (
    <GlassCard title="Cân nặng" action={<Button size="md" variant="glass" icon={<Plus size={16} />} onClick={onLog}>Ghi</Button>} className="md:col-span-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Stat value={formatKg(latest.weight_kg)} unit="kg" />
        {s.change7 != null && (
          <Badge tone="neutral">{formatSigned(s.change7)} kg so với tuần trước</Badge>
        )}
      </div>
      <p className="mt-1 text-[13px] text-ink-3">
        {latestDay === today ? `Ghi lúc ${formatTime(new Date(latest.recorded_at), tz)} hôm nay` : `Lần ghi gần nhất: ${latestDay.split('-').reverse().join('/')}`}
        {s.avg7 != null && <> · TB 7 ngày <span className="text-ink-2 tabular">{formatKg(s.avg7)} kg</span> ({s.daysLogged7}/7 ngày)</>}
      </p>
      <div className="mt-4">
        <TrendChart points={trend} summary={`Cân nặng 7 ngày gần nhất, mới nhất ${formatKg(latest.weight_kg)} kg`} />
      </div>
      {goal && progress != null && goal.starting_weight_kg != null && goal.target_weight_kg != null && (
        <div className="mt-5 border-t border-white/8 pt-4">
          <div className="mb-2 flex justify-between text-[12px] text-ink-3 tabular">
            <span>Bắt đầu {formatKg(goal.starting_weight_kg)}</span>
            <span>
              Tiến độ <b className="text-ink">{Math.round(Math.max(0, progress) * 100)}%</b>
            </span>
            <span>Mục tiêu {formatKg(goal.target_weight_kg)}</span>
          </div>
          <ProgressBar value={progress} height={8} label="Tiến độ cân nặng mục tiêu" color="linear-gradient(90deg, var(--color-navy-500), var(--color-accent-bright))" />
          <p className="mt-2 text-[12px] text-ink-3">Tính theo trung bình 7 ngày để tránh dao động trong ngày.</p>
        </div>
      )}
      {bf?.body_fat_pct != null && (
        <p className="mt-4 text-[13px] text-ink-2">
          Body fat gần nhất <b className="text-ink tabular">{formatNumber(bf.body_fat_pct, 1)}%</b>{' '}
          <span className="text-ink-3">· {BODY_FAT_METHOD_LABEL[bf.body_fat_method ?? 'unknown']} · {localDate(bf.recorded_at, tz).split('-').reverse().join('/')}</span>
        </p>
      )}
    </GlassCard>
  )
}

/* ---------------- This week: weigh-in consistency ---------------- */
export function WeekCard({ logs, today, tz, profile }: Ctx & { profile: Profile }) {
  const monday = addDays(today, -weekdayIndex(today))
  const loggedDays = new Set(logs.filter((l) => l.weight_kg != null).map((l) => localDate(l.recorded_at, tz)))
  const days = WEEKDAYS.map((w, i) => {
    const date = addDays(monday, i)
    return { ...w, date, logged: loggedDays.has(date), future: date > today, training: profile.training_days.includes(w.value) }
  })
  const elapsed = days.filter((d) => !d.future).length
  const logged = days.filter((d) => d.logged).length
  let streak = 0
  for (let d = loggedDays.has(today) ? today : addDays(today, -1); loggedDays.has(d); d = addDays(d, -1)) streak++

  return (
    <GlassCard title="Tuần này">
      <div className="flex items-center gap-5">
        <ProgressRing value={elapsed ? logged / elapsed : null} size={96} label="Số ngày đã ghi cân nặng tuần này">
          <span className="font-display text-2xl font-semibold tabular">
            {logged}/{elapsed}
          </span>
        </ProgressRing>
        <div>
          <p className="font-display text-2xl font-semibold tabular">{streak} ngày</p>
          <p className="text-[13px] text-ink-3">ghi cân liên tục</p>
        </div>
      </div>
      <ol className="mt-5 grid grid-cols-7 gap-1.5">
        {days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                'grid aspect-square w-full max-w-10 place-items-center rounded-xl text-[12px] font-medium',
                d.logged ? 'bg-accent text-white shadow-[0_0_14px_rgb(76_141_255/0.6)]' : d.future ? 'bg-white/5 text-ink-3' : 'border border-white/15 text-ink-3',
                d.date === today && !d.logged && 'border-accent-bright/70 text-ink',
              )}
              title={d.logged ? 'Đã ghi cân' : d.future ? 'Sắp tới' : 'Chưa ghi'}
            >
              {d.label}
            </span>
            <span className={cn('size-1 rounded-full', d.training ? 'bg-accent-bright' : 'bg-transparent')} aria-hidden />
            <span className="sr-only">{d.logged ? 'đã ghi cân' : d.future ? 'sắp tới' : 'chưa ghi'}{d.training ? ', ngày tập' : ''}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[12px] text-ink-3">Ô sáng: ngày đã ghi cân · chấm xanh: ngày tập theo lịch.</p>
    </GlassCard>
  )
}

/* ---------------- Today's log ---------------- */
export function TodayLogCard({ logs, today, tz }: Ctx) {
  const items = logs.filter((l) => localDate(l.recorded_at, tz) === today).sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))
  return (
    <GlassCard title="Hôm nay đã ghi">
      {items.length === 0 ? (
        <p className="py-4 text-sm text-ink-3">Chưa có gì hôm nay.</p>
      ) : (
        <ol className="relative ml-[54px] border-l border-white/10">
          {items.map((e) => (
            <li key={e.id} className="relative flex min-h-11 items-center gap-2 pl-4 text-[14px] text-ink-2">
              <span className="absolute -left-[54px] w-10 text-right text-[12px] text-ink-3 tabular">{formatTime(new Date(e.recorded_at), tz)}</span>
              <span className="absolute -left-[5px] size-2.5 rounded-full bg-accent-bright shadow-[0_0_10px_var(--color-accent-bright)]" aria-hidden />
              <span>{e.weight_kg != null ? `Cân nặng · ${formatKg(e.weight_kg)} kg` : 'Số đo cơ thể'}</span>
            </li>
          ))}
        </ol>
      )}
    </GlassCard>
  )
}

/* ---------------- Active goal + nutrition targets ---------------- */
export function GoalCard({ goal, target, today }: { goal: GoalPhase | null; target: NutritionGoal | null; today: string }) {
  if (!goal) {
    return (
      <GlassCard title="Mục tiêu">
        <EmptyState icon={Target} title="Chưa có mục tiêu" body="Đặt giai đoạn mục tiêu để thấy tiến độ trên Dashboard." action={<Link to="/settings" className="font-medium text-accent-bright">Đặt mục tiêu →</Link>} />
      </GlassCard>
    )
  }
  const daysIn = Math.max(0, Math.round((Date.parse(today) - Date.parse(goal.start_date)) / 86_400_000))
  return (
    <GlassCard title="Mục tiêu" action={<Link to="/settings" className="text-[13px] text-accent-bright">Sửa</Link>}>
      <p className="font-display text-2xl font-semibold">{goal.name}</p>
      <p className="text-[13px] text-ink-3">Tuần {Math.floor(daysIn / 7) + 1} · từ {goal.start_date.split('-').reverse().join('/')}</p>
      {target ? (
        <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
          {[
            ['Calo', formatNumber(target.calorie_target), 'var(--color-accent-bright)'],
            ['Protein', `${formatNumber(target.protein_target_g)}g`, 'var(--color-protein)'],
            ['Carbs', `${formatNumber(target.carbs_target_g)}g`, 'var(--color-carbs)'],
            ['Fat', `${formatNumber(target.fat_target_g)}g`, 'var(--color-fat)'],
          ].map(([k, v, c]) => (
            <div key={k} className="rounded-xl bg-white/5 px-1 py-2">
              <dt className="text-[11px] text-ink-3">{k}</dt>
              <dd className="text-[15px] font-semibold tabular" style={{ color: c }}>{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-ink-3">
          Chưa đặt calo và macro. <Link to="/settings" className="text-accent-bright">Đặt ngay</Link>
        </p>
      )}
      {target && <p className="mt-3 text-[12px] text-ink-3">Mục tiêu mỗi ngày. Ghi bữa ăn để so sánh — có ở Sprint 4.</p>}
    </GlassCard>
  )
}

/* ---------------- Coming next ---------------- */
export function ComingSoonCard() {
  const items = [
    { icon: Dumbbell, label: 'Giáo án & ghi buổi tập', sprint: 'Sprint 3', to: '/workout' },
    { icon: Salad, label: 'Ghi bữa ăn, nước, calo', sprint: 'Sprint 4', to: '/nutrition' },
    { icon: Sparkles, label: 'AI Coach: dinh dưỡng, sức khoẻ, HLV', sprint: 'Sprint 6', to: '/ai' },
  ]
  return (
    <GlassCard title="Sắp có">
      <ul className="flex flex-col gap-2">
        {items.map(({ icon: Icon, label, sprint, to }) => (
          <li key={label}>
            <Link to={to} className="flex min-h-12 items-center gap-3 rounded-xl px-2 hover:bg-white/5">
              <Icon size={18} className="text-accent-bright" aria-hidden />
              <span className="flex-1 text-sm">{label}</span>
              <Badge>{sprint}</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </GlassCard>
  )
}
