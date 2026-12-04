import { describe, expect, it } from 'vitest'
import type { ExerciseLog, SetLog, WorkoutSession } from '../types/domain'
import { EXERCISE_SEED } from '../data/exerciseSeed'
import {
  defaultRestSeconds, estimated1RM, formatDuration, formatSet, normalize, previousSets, searchExercises, summarize, SYSTEM_EXERCISES, validateSet, volumeKg, type WorkoutData,
} from './workouts'

let n = 0
const base = () => ({ id: `w${++n}`, user_id: 'u1', created_at: '', updated_at: '', deleted_at: null })
const session = (started_at: string, x: Partial<WorkoutSession> = {}): WorkoutSession => ({
  ...base(), workout_plan_id: null, goal_phase_id: null, started_at, finished_at: null, session_status: 'completed', notes: null, ...x,
})
const exLog = (s: WorkoutSession, exercise_id: string, sort_order = 0): ExerciseLog => ({ ...base(), workout_session_id: s.id, exercise_id, sort_order, is_completed: true, notes: null })
const set = (l: ExerciseLog, set_number: number, weight_kg: number | null, reps: number | null, is_completed = true): SetLog => ({
  ...base(), exercise_log_id: l.id, set_number, weight_kg, reps, rpe: null, is_completed, rest_seconds: null,
})

describe('exercise library', () => {
  it('has unique ids and Vietnamese names', () => {
    expect(new Set(EXERCISE_SEED.map((e) => e.id)).size).toBe(EXERCISE_SEED.length)
    expect(EXERCISE_SEED.every((e) => e.name_vi)).toBe(true)
  })

  it('search ignores accents and case, filters by muscle group', () => {
    expect(normalize('Đẩy Ngực')).toBe('day nguc')
    const r = searchExercises(SYSTEM_EXERCISES, 'day nguc', null)
    expect(r.length).toBeGreaterThan(3)
    expect(r.every((e) => normalize(e.name_vi!).includes('day nguc'))).toBe(true)
    expect(searchExercises(SYSTEM_EXERCISES, 'squat', null).map((e) => e.name)).toContain('Barbell Back Squat')
    expect(searchExercises(SYSTEM_EXERCISES, '', 'legs').every((e) => ['quadriceps', 'hamstrings', 'glutes', 'calves'].includes(e.primary_muscle))).toBe(true)
  })
})

describe('previousSets', () => {
  const bench = 'bench'
  const old = session('2026-11-20T10:00:00Z')
  const last = session('2026-11-27T10:00:00Z')
  const cancelled = session('2026-11-30T10:00:00Z', { session_status: 'cancelled' })
  const now = session('2026-12-04T10:00:00Z', { session_status: 'in_progress' })
  const lOld = exLog(old, bench)
  const lLast = exLog(last, bench)
  const lCancel = exLog(cancelled, bench)
  const lNow = exLog(now, bench)
  const d: WorkoutData = {
    sessions: [old, last, cancelled, now],
    exerciseLogs: [lOld, lLast, lCancel, lNow],
    sets: [
      set(lOld, 1, 50, 8),
      set(lLast, 2, 60, 6),
      set(lLast, 1, 60, 8),
      set(lLast, 3, 60, 5, false), // not completed: not part of "last time"
      set(lCancel, 1, 100, 1),
      set(lNow, 1, 62.5, 8),
    ],
  }

  it('returns completed sets of the latest completed session, in order', () => {
    const p = previousSets(bench, now.started_at, d, now.id)!
    expect(p.session.id).toBe(last.id)
    expect(p.sets.map((s) => [s.set_number, s.weight_kg, s.reps])).toEqual([[1, 60, 8], [2, 60, 6]])
  })

  it('ignores cancelled sessions and other exercises', () => {
    expect(previousSets('squat', now.started_at, d)).toBeNull()
    expect(previousSets(bench, last.started_at, d)!.session.id).toBe(old.id)
  })

  it('summarize counts only completed work', () => {
    const s = summarize({ ...last, finished_at: '2026-11-27T11:05:00Z' }, d)
    expect(s).toEqual({ exercises: 1, completedSets: 2, volumeKg: 60 * 8 + 60 * 6, durationMin: 65 })
  })
})

describe('set helpers', () => {
  it('volume ignores unfinished and bodyweight sets', () => {
    const l = exLog(session('2026-12-01T00:00:00Z'), 'x')
    expect(volumeKg([set(l, 1, 100, 5), set(l, 2, null, 12), set(l, 3, 100, 5, false)])).toBe(500)
  })

  it('estimated1RM (Epley)', () => {
    expect(estimated1RM(100, 1)).toBe(100)
    expect(estimated1RM(100, 5)).toBeCloseTo(116.67, 1)
    expect(estimated1RM(null, 5)).toBeNull()
  })

  it('validateSet', () => {
    expect(validateSet(60, 8)).toBeNull()
    expect(validateSet(null, 12)).toBeNull() // bodyweight
    expect(validateSet(60, null)).toBe('Nhập số reps.')
    expect(validateSet(-5, 8)).toBe('Mức tạ không hợp lệ.')
  })

  it('formatting', () => {
    expect(formatSet({ weight_kg: 62.5, reps: 8 })).toBe('62,5 kg × 8')
    expect(formatSet({ weight_kg: null, reps: 12 })).toBe('12 reps')
    expect(formatDuration(95)).toBe('1:35')
    expect(formatDuration(3725)).toBe('1:02:05')
    expect(defaultRestSeconds({ movement_type: 'compound' })).toBe(120)
    expect(defaultRestSeconds({ movement_type: 'isolation' })).toBe(90)
  })
})

describe('bestE1RMBefore', async () => {
  const { bestE1RMBefore } = await import('./workouts')
  it('takes the best completed set from earlier completed sessions', () => {
    const a = session('2026-11-01T00:00:00Z')
    const b = session('2026-11-08T00:00:00Z', { session_status: 'cancelled' })
    const la = exLog(a, 'sq')
    const lb = exLog(b, 'sq')
    const d: WorkoutData = { sessions: [a, b], exerciseLogs: [la, lb], sets: [set(la, 1, 100, 5), set(la, 2, 110, 1), set(lb, 1, 200, 1)] }
    expect(bestE1RMBefore('sq', '2026-12-01T00:00:00Z', d)).toBeCloseTo(116.67, 1)
    expect(bestE1RMBefore('sq', '2026-10-01T00:00:00Z', d)).toBeNull()
  })
})
