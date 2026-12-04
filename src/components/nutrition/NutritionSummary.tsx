import { Droplets, Undo2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatNumber } from '../../lib/format'
import { ratio } from '../../lib/metrics'
import { addWater, removeWater } from '../../services/meals'
import type { MacroTotals, NutritionGoal, WaterLog } from '../../types/domain'
import { GlassCard } from '../ui/GlassCard'
import { ProgressBar } from '../ui/Progress'
import { useToast } from '../ui/toastContext'

const MACROS = [
  { key: 'protein_g', target: 'protein_target_g', label: 'Protein', color: 'var(--color-protein)' },
  { key: 'carbs_g', target: 'carbs_target_g', label: 'Carbs', color: 'var(--color-carbs)' },
  { key: 'fat_g', target: 'fat_target_g', label: 'Fat', color: 'var(--color-fat)' },
] as const

/** Calories eaten vs target, plus the three macro bars. */
export function MacroSummary({ totals, target, compact = false }: { totals: MacroTotals; target: NutritionGoal | null; compact?: boolean }) {
  const left = target ? target.calorie_target - totals.calories : null
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p className="leading-none">
          <span className={`font-display font-semibold tabular ${compact ? 'text-4xl' : 'text-5xl'}`}>{formatNumber(totals.calories)}</span>
          <span className="ml-1.5 text-sm text-ink-3">{target ? `/ ${formatNumber(target.calorie_target)} kcal` : 'kcal'}</span>
        </p>
        {left != null && (
          <p className={`text-right text-sm tabular ${left < 0 ? 'text-warning' : 'text-ink-2'}`}>
            {left >= 0 ? <>Còn <b className="text-ink">{formatNumber(left)}</b> kcal</> : <>Vượt <b>{formatNumber(-left)}</b> kcal</>}
          </p>
        )}
      </div>
      <div className="mt-3">
        <ProgressBar value={target ? ratio(totals.calories, target.calorie_target) : null} height={10} label="Calo đã ăn so với mục tiêu" color={left != null && left < 0 ? 'var(--color-warning)' : 'linear-gradient(90deg, var(--color-navy-500), var(--color-accent-bright))'} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {MACROS.map((m) => {
          const t = target?.[m.target] ?? null
          return (
            <div key={m.key}>
              <dt className="text-[12px] text-ink-3">{m.label}</dt>
              <dd className="mt-0.5 mb-1.5 text-sm tabular">
                <b className="font-semibold" style={{ color: m.color }}>{formatNumber(totals[m.key])}</b>
                <span className="text-ink-3">{t != null ? ` / ${formatNumber(t)}g` : 'g'}</span>
              </dd>
              <ProgressBar value={t ? ratio(totals[m.key], t) : null} color={m.color} label={`${m.label} so với mục tiêu`} />
            </div>
          )
        })}
      </dl>
      {!target && <p className="mt-3 text-[12px] text-ink-3">Chưa đặt mục tiêu calo/macro. Đặt trong Cài đặt → Mục tiêu dinh dưỡng (có gợi ý tự tính).</p>}
    </div>
  )
}

/** Water today with one-tap +250 / +500 and undo. */
export function WaterTracker({ total, target, logs, date, today, tz }: { total: number; target: number; logs: WaterLog[]; date: string; today: string; tz: string }) {
  const toast = useToast()
  const last = logs[logs.length - 1]
  const glasses = Math.ceil(target / 250)
  const filled = Math.min(glasses, Math.floor(total / 250))

  async function add(ml: number) {
    try {
      await addWater(ml, date, today, tz)
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    }
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p className="leading-none">
          <span className="font-display text-3xl font-semibold tabular" style={{ color: 'var(--color-water)' }}>{(total / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}</span>
          <span className="ml-1 text-sm text-ink-3">/ {(target / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} L</span>
        </p>
        {last && (
          <button type="button" onClick={() => void removeWater(last)} className="flex min-h-11 items-center gap-1 px-1 text-[13px] text-ink-3 hover:text-ink">
            <Undo2 size={14} aria-hidden /> Bỏ {last.amount_ml} ml
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-1" role="img" aria-label={`${filled} trên ${glasses} ly nước (250 ml mỗi ly)`}>
        {Array.from({ length: glasses }, (_, i) => (
          <span key={i} className="h-5 w-3 rounded-sm" style={{ background: i < filled ? 'var(--color-water)' : 'rgb(255 255 255 / .08)', boxShadow: i < filled ? '0 0 8px rgb(56 189 248 / .5)' : undefined }} />
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        {[250, 500].map((ml) => (
          <button key={ml} type="button" onClick={() => void add(ml)} className="pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-pill bg-white/8 text-sm font-medium">
            <Droplets size={16} style={{ color: 'var(--color-water)' }} aria-hidden /> +{ml} ml
          </button>
        ))}
      </div>
    </div>
  )
}

/** Dashboard card: today's calories/macros and water, with a link to the diary. */
export function TodayNutritionCard({ totals, target, water, waterGoal, waterLogs, today, tz }: { totals: MacroTotals; target: NutritionGoal | null; water: number; waterGoal: number; waterLogs: WaterLog[]; today: string; tz: string }) {
  return (
    <GlassCard title="Ăn uống hôm nay" action={<Link to="/nutrition" className="text-[13px] text-accent-bright">Ghi bữa ăn</Link>}>
      <MacroSummary totals={totals} target={target} compact />
      <div className="mt-5 border-t border-white/8 pt-4">
        <WaterTracker total={water} target={waterGoal} logs={waterLogs} date={today} today={today} tz={tz} />
      </div>
    </GlassCard>
  )
}
