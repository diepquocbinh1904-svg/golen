import { useState } from 'react'
import { Check, Minus, Plus, Trash2, Trophy } from 'lucide-react'
import { cn } from '../../lib/cn'
import { parseNumber } from '../../lib/validation'
import {
  addSet, bestE1RMBefore, defaultRestSeconds, estimated1RM, exerciseName, formatSet, MUSCLE_LABEL, previousSets, removeExercise, removeSet, setsOf, updateSet, validateSet, type WorkoutData,
} from '../../services/workouts'
import type { Exercise, ExerciseLog, SetLog, WorkoutSession } from '../../types/domain'
import { IconButton } from '../ui/Button'
import { useToast } from '../ui/toastContext'
import { finishRest, restTimer } from './restTimerStore'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
const num = (n: number | null) => (n == null ? '' : String(n).replace('.', ','))

export function ExerciseCard({ session, log, exercise, data }: { session: WorkoutSession; log: ExerciseLog; exercise: Exercise | undefined; data: WorkoutData }) {
  const toast = useToast()
  const sets = setsOf(log.id, data.sets)
  const prev = previousSets(log.exercise_id, session.started_at, data, session.id)
  const best = bestE1RMBefore(log.exercise_id, session.started_at, data)
  const rest = defaultRestSeconds(exercise)

  async function remove() {
    if (!confirm(`Bỏ "${exerciseName(exercise)}" khỏi buổi tập này?`)) return
    await removeExercise(log)
  }

  return (
    <section className="surface rounded-card p-4" aria-label={exerciseName(exercise)}>
      <header className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg leading-snug font-semibold">{exerciseName(exercise)}</h3>
          <p className="mt-0.5 text-[12px] text-ink-3">
            {exercise ? MUSCLE_LABEL[exercise.primary_muscle] : ''} · nghỉ {rest / 60 >= 1 ? `${rest / 60} phút` : `${rest}s`}
            {prev ? ` · lần trước ${shortDate(prev.session.started_at)}` : ' · lần đầu tập bài này'}
          </p>
        </div>
        <IconButton label={`Bỏ bài ${exerciseName(exercise)}`} onClick={() => void remove()} className="size-10 bg-transparent">
          <Trash2 size={16} />
        </IconButton>
      </header>

      <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_4.5rem_3.75rem_2.75rem] items-center gap-x-2 gap-y-2 text-[12px] text-ink-3">
        <span className="text-center">Set</span>
        <span>Lần trước</span>
        <span className="text-center">kg</span>
        <span className="text-center">Reps</span>
        <span>
          <span className="sr-only">Xong</span>
        </span>
        {sets.map((s) => (
          <SetRow key={s.id} set={s} prev={prev?.sets.find((p) => p.set_number === s.set_number)} best={best} rest={rest} onError={(m) => toast(m, 'error')} onPR={(m) => toast(m)} />
        ))}
      </div>

      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => void addSet(log)} className="pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-pill bg-white/8 text-sm font-medium">
          <Plus size={16} aria-hidden /> Thêm set
        </button>
        {sets.length > 0 && (
          <button
            type="button"
            onClick={() => void removeSet(sets[sets.length - 1])}
            aria-label="Xoá set cuối"
            className="pressable flex min-h-11 items-center justify-center gap-1.5 rounded-pill px-4 text-sm text-ink-3 hover:bg-white/5"
          >
            <Minus size={16} aria-hidden /> Xoá set
          </button>
        )}
      </div>
    </section>
  )
}

function SetRow({ set, prev, best, rest, onError, onPR }: { set: SetLog; prev?: SetLog; best: number | null; rest: number; onError: (m: string) => void; onPR: (m: string) => void }) {
  const [kg, setKg] = useState(num(set.weight_kg))
  const [reps, setReps] = useState(num(set.reps))
  const e1rm = set.is_completed ? estimated1RM(set.weight_kg, set.reps) : null
  const isPR = e1rm != null && best != null && e1rm > best

  const parsed = () => {
    const w = parseNumber(kg)
    const r = parseNumber(reps)
    return { w: w === undefined ? NaN : w, r: r === undefined ? NaN : r }
  }

  async function commit() {
    const { w, r } = parsed()
    if (Number.isNaN(w) || Number.isNaN(r)) return
    if (w !== set.weight_kg || r !== set.reps) await updateSet(set, { weight_kg: w, reps: r == null ? null : Math.round(r) })
  }

  async function toggle() {
    if (set.is_completed) {
      if (restTimer.get()?.setId === set.id) restTimer.stop()
      return updateSet(set, { is_completed: false })
    }
    // empty fields take last time's numbers, so "same as last time" is one tap
    const { w: w0, r: r0 } = parsed()
    const w = kg.trim() === '' && prev ? prev.weight_kg : w0
    const r = reps.trim() === '' && prev ? prev.reps : r0
    if (Number.isNaN(w) || Number.isNaN(r)) return onError('Số kg / reps phải là số.')
    const err = validateSet(w, r)
    if (err) return onError(err)
    setKg(num(w))
    setReps(num(r))
    if (restTimer.get()) void finishRest() // previous set's rest ends now
    restTimer.start(set.id, rest) // inside the tap, so iOS allows the end beep
    await updateSet(set, { weight_kg: w, reps: Math.round(r!), is_completed: true })
    const e = estimated1RM(w, r)
    if (e != null && best != null && e > best) onPR(`Kỷ lục mới! ${formatSet({ weight_kg: w, reps: r })} (1RM ước tính ${Math.round(e)} kg)`)
  }

  const input = 'h-11 w-full rounded-xl border bg-navy-900/60 text-center text-base text-ink tabular outline-none focus:border-accent placeholder:text-ink-3/70'
  return (
    <>
      <span className={cn('grid size-7 place-items-center justify-self-center rounded-full text-[13px] font-semibold tabular', set.is_completed ? 'bg-success/20 text-success' : 'bg-white/8 text-ink-2')}>
        {set.set_number}
      </span>
      <span className="flex min-w-0 items-center gap-1 truncate text-[13px] text-ink-2 tabular">
        {prev ? formatSet(prev) : '—'}
        {isPR && <Trophy size={14} className="shrink-0 text-warning" aria-label="Kỷ lục mới" />}
      </span>
      <input
        aria-label={`Set ${set.set_number}: kg`}
        inputMode="decimal"
        value={kg}
        placeholder={prev?.weight_kg != null ? num(prev.weight_kg) : 'kg'}
        onChange={(e) => setKg(e.target.value)}
        onBlur={() => void commit()}
        className={cn(input, set.is_completed ? 'border-success/40' : 'border-white/12')}
      />
      <input
        aria-label={`Set ${set.set_number}: reps`}
        inputMode="numeric"
        value={reps}
        placeholder={prev?.reps != null ? String(prev.reps) : 'reps'}
        onChange={(e) => setReps(e.target.value)}
        onBlur={() => void commit()}
        className={cn(input, set.is_completed ? 'border-success/40' : 'border-white/12')}
      />
      <button
        type="button"
        aria-pressed={set.is_completed}
        aria-label={set.is_completed ? `Bỏ đánh dấu set ${set.set_number}` : `Xong set ${set.set_number}`}
        onClick={() => void toggle()}
        className={cn('pressable grid size-11 place-items-center rounded-xl border', set.is_completed ? 'border-success bg-success text-navy-950' : 'border-white/15 bg-white/5 text-ink-3')}
      >
        <Check size={18} strokeWidth={3} />
      </button>
    </>
  )
}
