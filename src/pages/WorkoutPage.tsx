import { useState } from 'react'
import { ChevronDown, Dumbbell, Flag, History, Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { GlassCard } from '../components/ui/GlassCard'
import { useToast } from '../components/ui/toastContext'
import { ExerciseCard } from '../components/workout/ExerciseCard'
import { ExercisePicker } from '../components/workout/ExercisePicker'
import { RestTimerBar } from '../components/workout/RestTimerBar'
import { restTimer } from '../components/workout/restTimerStore'
import { useExercises, useGoals, useToday, useWorkoutData } from '../hooks/useData'
import { useNow } from '../hooks/useToday'
import { formatNumber } from '../lib/format'
import {
  addExercises, cancelSession, deleteSession, exerciseName, exercisesOf, finishSession, formatDuration, formatSet, repeatSession, setsOf, startSession, summarize, type WorkoutData,
} from '../services/workouts'
import type { Exercise, WorkoutSession } from '../types/domain'

export function WorkoutPage() {
  const data = useWorkoutData()
  const exercises = useExercises()
  const goal = useGoals()?.find((g) => g.status === 'active') ?? null

  if (!data || !exercises) {
    return <div className="surface h-48 animate-pulse rounded-card" aria-busy="true" aria-label="Đang tải" />
  }
  const active = data.sessions.filter((s) => s.session_status === 'in_progress').sort((a, b) => b.started_at.localeCompare(a.started_at))[0]
  return (
    <>
      {active ? (
        <ActiveWorkout session={active} data={data} exercises={exercises} />
      ) : (
        <WorkoutHome data={data} exercises={exercises} goalId={goal?.id ?? null} />
      )}
      <RestTimerBar />
    </>
  )
}

/* ---------------- During a session ---------------- */

function ActiveWorkout({ session, data, exercises }: { session: WorkoutSession; data: WorkoutData; exercises: Map<string, Exercise> }) {
  const toast = useToast()
  const now = useNow(1000)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const logs = exercisesOf(session.id, data.exerciseLogs)
  const sum = summarize(session, data)
  const totalSets = logs.reduce((n, l) => n + setsOf(l.id, data.sets).length, 0)
  const elapsed = (now.getTime() - Date.parse(session.started_at)) / 1000

  async function finish() {
    if (sum.completedSets === 0) {
      if (confirm('Chưa có set nào được đánh dấu xong. Huỷ buổi tập này?')) {
        restTimer.stop()
        await cancelSession(session)
      }
      return
    }
    const left = totalSets - sum.completedSets
    if (left > 0 && !confirm(`Còn ${left} set chưa đánh dấu xong, các set này sẽ không được lưu. Kết thúc buổi tập?`)) return
    setBusy(true)
    try {
      restTimer.stop()
      await finishSession(session)
      toast(`Xong buổi tập! ${sum.completedSets} set · ${formatNumber(sum.volumeKg)} kg tổng khối lượng.`)
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    if (!confirm('Huỷ buổi tập này? Các set đã ghi trong buổi sẽ không được tính.')) return
    restTimer.stop()
    await cancelSession(session)
    toast('Đã huỷ buổi tập.')
  }

  return (
    <>
      <PageHeader eyebrow="Đang tập" title={formatDuration(elapsed)} />
      <p className="-mt-3 mb-4 text-sm text-ink-2 tabular">
        {logs.length} bài · {sum.completedSets}/{totalSets} set xong · {formatNumber(sum.volumeKg)} kg
      </p>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-5">
        {logs.map((l) => (
          <ExerciseCard key={l.id} session={session} log={l} exercise={exercises.get(l.exercise_id)} data={data} />
        ))}
      </div>

      {logs.length === 0 && (
        <GlassCard>
          <EmptyState icon={Dumbbell} title="Thêm bài đầu tiên" body="Chọn các bài hôm nay sẽ tập. Nếu đã tập bài đó trước đây, số kg và reps lần trước sẽ được điền sẵn." />
        </GlassCard>
      )}

      <div className="mt-4 flex flex-col gap-3 md:flex-row">
        <Button size="lg" icon={<Plus size={18} />} className="md:flex-1" onClick={() => setPicking(true)}>
          Thêm bài tập
        </Button>
        <Button size="lg" variant="accent" icon={<Flag size={18} />} className="md:flex-1" disabled={busy} onClick={() => void finish()}>
          Kết thúc buổi tập
        </Button>
      </div>
      <button type="button" onClick={() => void cancel()} className="mt-3 min-h-11 w-full text-center text-[13px] text-ink-3 hover:text-ink">
        Huỷ buổi tập
      </button>
      {/* room for the floating rest timer + tab bar */}
      <div className="h-24" aria-hidden />

      <ExercisePicker open={picking} onClose={() => setPicking(false)} exercises={exercises} onPick={(ids) => void addExercises(session, ids)} />
    </>
  )
}

/* ---------------- Start screen + history ---------------- */

function WorkoutHome({ data, exercises, goalId }: { data: WorkoutData; exercises: Map<string, Exercise>; goalId: string | null }) {
  const toast = useToast()
  const { tz } = useToday()
  const done = data.sessions.filter((s) => s.session_status === 'completed').sort((a, b) => b.started_at.localeCompare(a.started_at))
  const last = done[0]
  const lastNames = last ? exercisesOf(last.id, data.exerciseLogs).map((l) => exerciseName(exercises.get(l.exercise_id))) : []

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn()
    } catch (err) {
      toast(`Không bắt đầu được: ${(err as Error).message}`, 'error')
    }
  }

  return (
    <>
      <PageHeader eyebrow="Tập luyện" title="Buổi tập" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] xl:gap-5">
        <GlassCard variant="hero" title="Hôm nay">
          <p className="mb-4 text-ink-2">Ghi từng set, đồng hồ nghỉ tự chạy sau mỗi set, và luôn thấy kết quả lần trước để tăng tạ đúng lúc.</p>
          <Button variant="accent" size="lg" className="w-full" icon={<Play size={18} />} onClick={() => void run(() => startSession(goalId))}>
            Bắt đầu buổi tập
          </Button>
          {last && (
            <Button size="lg" className="mt-3 w-full" icon={<RotateCcw size={18} />} onClick={() => void run(() => repeatSession(last, goalId))}>
              <span className="truncate">Lặp lại buổi {dayLabel(last.started_at, tz)}</span>
            </Button>
          )}
          {last && lastNames.length > 0 && <p className="mt-2 line-clamp-2 text-[12px] text-ink-3">{lastNames.join(' · ')}</p>}
        </GlassCard>

        <GlassCard title="Lịch sử" action={done.length ? <span className="text-[12px] text-ink-3">{done.length} buổi</span> : undefined}>
          {done.length === 0 ? (
            <EmptyState icon={History} title="Chưa có buổi tập nào" body="Bấm Bắt đầu buổi tập, thêm bài, ghi set. Kết thúc xong buổi tập sẽ hiện ở đây." />
          ) : (
            <ul className="flex flex-col gap-2">
              {done.slice(0, 30).map((s) => (
                <HistoryItem key={s.id} session={s} data={data} exercises={exercises} tz={tz} />
              ))}
            </ul>
          )}
        </GlassCard>
      </div>
    </>
  )
}

function dayLabel(iso: string, tz: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: tz })
}

function HistoryItem({ session, data, exercises, tz }: { session: WorkoutSession; data: WorkoutData; exercises: Map<string, Exercise>; tz: string }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const s = summarize(session, data)
  const logs = exercisesOf(session.id, data.exerciseLogs)

  async function remove() {
    if (!confirm(`Xoá buổi tập ${dayLabel(session.started_at, tz)}? Buổi này sẽ không còn trong lịch sử và so sánh "lần trước".`)) return
    await deleteSession(session)
    toast('Đã xoá buổi tập.')
  }

  return (
    <li className="rounded-2xl bg-white/4">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 px-3 text-left">
        <div className="flex-1">
          <p className="text-[15px] font-medium capitalize">{dayLabel(session.started_at, tz)}</p>
          <p className="text-[12px] text-ink-3 tabular">
            {s.durationMin != null ? `${s.durationMin} phút · ` : ''}
            {s.exercises} bài · {s.completedSets} set · {formatNumber(s.volumeKg)} kg
          </p>
        </div>
        <ChevronDown size={18} className={`text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="px-3 pb-3">
          <ul className="flex flex-col gap-1.5 text-sm">
            {logs.map((l) => (
              <li key={l.id} className="flex gap-3">
                <span className="min-w-0 flex-1 text-ink-2">{exerciseName(exercises.get(l.exercise_id))}</span>
                <span className="text-right text-ink tabular">
                  {setsOf(l.id, data.sets)
                    .filter((x) => x.is_completed)
                    .map((x) => formatSet(x))
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => void remove()} className="mt-3 flex min-h-11 items-center gap-1.5 text-[13px] text-danger">
            <Trash2 size={14} aria-hidden /> Xoá buổi này
          </button>
        </div>
      )}
    </li>
  )
}
