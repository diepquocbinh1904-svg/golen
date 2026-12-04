import { useState } from 'react'
import { Camera, ChevronLeft, ChevronRight, Droplets, Dumbbell, Salad, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { GlassCard } from '../components/ui/GlassCard'
import { Sheet } from '../components/ui/Sheet'
import { useBodyLogs, useNutritionData, useProfile, useProgressPhotos, useToday, useWorkoutData } from '../hooks/useData'
import { cn } from '../lib/cn'
import { localDate } from '../lib/dates'
import { formatKg, formatNumber, formatTime } from '../lib/format'
import { buildDays, monthStats, monthTitle, shiftMonth, type DayInfo } from '../services/calendar'
import { dayTotals, type NutritionData } from '../services/meals'
import { summarize, type WorkoutData } from '../services/workouts'
import type { BodyLog } from '../types/domain'

const HEAD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export function CalendarPage() {
  const { today, tz } = useToday()
  const profile = useProfile()
  const workouts = useWorkoutData()
  const bodyLogs = useBodyLogs()
  const nutrition = useNutritionData()
  const photos = useProgressPhotos()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [open, setOpen] = useState<DayInfo | null>(null)

  if (!profile || !workouts || !bodyLogs || !nutrition || !photos) return <div className="surface h-96 animate-pulse rounded-card" aria-busy="true" aria-label="Đang tải" />

  const weeks = buildDays(month, { sessions: workouts.sessions, bodyLogs, nutrition, photos, trainingDays: profile.training_days, today, tz })
  const stats = monthStats(weeks)
  const isCurrent = month === today.slice(0, 7)

  return (
    <>
      <PageHeader eyebrow="Lịch" title="Lịch tập & ghi chép" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:gap-5">
        <GlassCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <button type="button" aria-label="Tháng trước" onClick={() => setMonth(shiftMonth(month, -1))} className="pressable glass-chip grid size-11 place-items-center rounded-full"><ChevronLeft size={18} /></button>
            <button type="button" onClick={() => setMonth(today.slice(0, 7))} className="min-h-11 flex-1 font-display text-lg font-semibold" aria-label="Về tháng này">{monthTitle(month)}</button>
            <button type="button" aria-label="Tháng sau" disabled={isCurrent} onClick={() => setMonth(shiftMonth(month, 1))} className="pressable glass-chip grid size-11 place-items-center rounded-full disabled:opacity-30"><ChevronRight size={18} /></button>
          </div>

          <div role="grid" aria-label={monthTitle(month)} className="grid grid-cols-7 gap-1 text-center">
            {HEAD.map((h) => (
              <div key={h} role="columnheader" className="pb-1 text-[12px] text-ink-3">{h}</div>
            ))}
            {weeks.flat().map((d) => (
              <DayCell key={d.date} day={d} onOpen={() => setOpen(d)} />
            ))}
          </div>

          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-ink-3">
            <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-success/80" /> Đã tập</li>
            <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-danger/70" /> Bỏ lỡ ngày tập</li>
            <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-dashed border-white/30" /> Ngày tập sắp tới</li>
            <li className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-accent-bright" /> Cân</li>
            <li className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[var(--color-carbs)]" /> Ghi ăn</li>
            <li className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[var(--color-water)]" /> Ảnh</li>
          </ul>
          {profile.training_days.length === 0 && (
            <p className="mt-3 text-[12px] text-ink-3">Chưa chọn ngày tập trong tuần, nên lịch chưa biết ngày nào là ngày nghỉ. <Link to="/settings" className="text-accent-bright">Chọn trong Cài đặt</Link></p>
          )}
        </GlassCard>

        <GlassCard title={isCurrent ? 'Tháng này đến hôm nay' : monthTitle(month)}>
          <dl className="grid grid-cols-2 gap-3">
            <Stat label="Buổi tập" value={stats.workouts} sub={stats.planned ? `${stats.planned} ngày theo lịch` : undefined} />
            <Stat label="Bỏ lỡ" value={stats.missed} sub="ngày tập theo lịch" warn={stats.missed > 0} />
            <Stat label="Ngày ghi cân" value={stats.weighIns} />
            <Stat label="Ngày ghi ăn" value={stats.mealDays} />
          </dl>
          <p className="mt-4 text-[12px] text-ink-3">Ngày nghỉ theo lịch không bị tính là bỏ lỡ. Bấm vào một ngày để xem chi tiết.</p>
        </GlassCard>
      </div>

      <DaySheet day={open} onClose={() => setOpen(null)} workouts={workouts} bodyLogs={bodyLogs} nutrition={nutrition} tz={tz} />
    </>
  )
}

function Stat({ label, value, sub, warn }: { label: string; value: number; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-2xl bg-white/5 px-3 py-3">
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className={cn('font-display text-3xl font-semibold tabular', warn && 'text-warning')}>{value}</dd>
      {sub && <dd className="text-[12px] text-ink-3">{sub}</dd>}
    </div>
  )
}

function DayCell({ day, onOpen }: { day: DayInfo; onOpen: () => void }) {
  const done = day.workouts.length > 0
  const label = [
    day.date.split('-').reverse().join('/'),
    done && 'đã tập',
    day.missed && 'bỏ lỡ ngày tập',
    day.scheduled && day.isFuture && 'ngày tập theo lịch',
    day.weighedIn && 'có ghi cân',
    day.meals > 0 && `ghi ${day.meals} bữa`,
    day.photos > 0 && 'có ảnh',
  ].filter(Boolean).join(', ')
  return (
    <button
      type="button"
      role="gridcell"
      onClick={onOpen}
      aria-label={label}
      className={cn(
        'relative flex aspect-square min-h-11 flex-col items-center justify-center rounded-xl border text-[15px] tabular transition',
        !day.inMonth && 'opacity-30',
        done ? 'border-transparent bg-success/80 font-semibold text-navy-950' : day.missed ? 'border-danger/70' : day.scheduled && day.isFuture ? 'border-dashed border-white/30' : 'border-transparent hover:bg-white/5',
        day.isToday && !done && 'bg-accent/25 font-semibold',
        day.isToday && 'ring-2 ring-accent-bright',
      )}
    >
      {Number(day.date.slice(8))}
      <span className="absolute bottom-1 flex gap-0.5" aria-hidden>
        {day.weighedIn && <span className={cn('size-1.5 rounded-full', done ? 'bg-navy-950' : 'bg-accent-bright')} />}
        {day.meals > 0 && <span className="size-1.5 rounded-full bg-[var(--color-carbs)]" />}
        {day.photos > 0 && <span className="size-1.5 rounded-full bg-[var(--color-water)]" />}
      </span>
    </button>
  )
}

function DaySheet({ day, onClose, workouts, bodyLogs, nutrition, tz }: { day: DayInfo | null; onClose: () => void; workouts: WorkoutData; bodyLogs: BodyLog[]; nutrition: NutritionData; tz: string }) {
  const title = day ? new Date(`${day.date}T12:00:00Z`).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''
  const weigh = day ? bodyLogs.filter((l) => localDate(l.recorded_at, tz) === day.date) : []
  const totals = day ? dayTotals(nutrition, day.date, tz) : null
  const empty = day && day.workouts.length === 0 && weigh.length === 0 && day.meals === 0 && day.waterMl === 0 && day.photos === 0

  return (
    <Sheet open={day !== null} onClose={onClose} title={title.charAt(0).toUpperCase() + title.slice(1)}>
      {day && (
        <div className="flex flex-col gap-3">
          {day.missed && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-ink-2">Ngày tập theo lịch nhưng chưa có buổi tập nào được ghi.</p>}
          {day.rest && day.workouts.length === 0 && !day.isFuture && <p className="text-sm text-ink-3">Ngày nghỉ theo lịch.</p>}
          {empty && <p className="py-4 text-center text-sm text-ink-3">Không có ghi chép nào ngày này.</p>}

          {day.workouts.map((s) => {
            const sum = summarize(s, workouts)
            return (
              <Row key={s.id} icon={Dumbbell} to="/workout" title={`Buổi tập lúc ${formatTime(new Date(s.started_at), tz)}`}>
                {sum.exercises} bài · {sum.completedSets} set · {formatNumber(sum.volumeKg)} kg{sum.durationMin != null ? ` · ${sum.durationMin} phút` : ''}
              </Row>
            )
          })}
          {weigh.map((l) => (
            <Row key={l.id} icon={Scale} to="/progress" title={l.weight_kg != null ? `${formatKg(l.weight_kg)} kg` : 'Số đo cơ thể'}>
              Ghi lúc {formatTime(new Date(l.recorded_at), tz)}
            </Row>
          ))}
          {day.meals > 0 && totals && (
            <Row icon={Salad} to="/nutrition" title={`${formatNumber(totals.calories)} kcal · ${day.meals} bữa`}>
              P {formatNumber(totals.protein_g)}g · C {formatNumber(totals.carbs_g)}g · F {formatNumber(totals.fat_g)}g
            </Row>
          )}
          {day.waterMl > 0 && (
            <Row icon={Droplets} to="/nutrition" title={`${(day.waterMl / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} L nước`} />
          )}
          {day.photos > 0 && <Row icon={Camera} to="/progress" title={`${day.photos} ảnh tiến độ`} />}
        </div>
      )}
    </Sheet>
  )
}

function Row({ icon: Icon, title, children, to }: { icon: typeof Dumbbell; title: string; children?: React.ReactNode; to: string }) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5 hover:bg-white/8">
      <Icon size={18} className="shrink-0 text-accent-bright" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{title}</span>
        {children && <span className="block text-[12px] text-ink-3 tabular">{children}</span>}
      </span>
    </Link>
  )
}
