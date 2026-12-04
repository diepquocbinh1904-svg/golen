// Workout sessions: start, log sets, compare with last time, finish.
import { db } from '../data/localDb'
import { EXERCISE_SEED } from '../data/exerciseSeed'
import { getCurrentUserId, newOwnedBase, nowIso, saveChanges, type Change } from '../data/repository'
import type { Exercise, ExerciseLog, MuscleGroup, SetLog, WorkoutSession } from '../types/domain'

/* ---------------- Exercise library ---------------- */

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: 'Ngực',
  lats: 'Xô',
  'middle back': 'Lưng giữa',
  'lower back': 'Lưng dưới',
  traps: 'Cầu vai',
  shoulders: 'Vai',
  biceps: 'Tay trước',
  triceps: 'Tay sau',
  forearms: 'Cẳng tay',
  quadriceps: 'Đùi trước',
  hamstrings: 'Đùi sau',
  glutes: 'Mông',
  calves: 'Bắp chân',
  abdominals: 'Bụng',
}

/** Coarse filter chips for the picker */
export const MUSCLE_FILTERS: Array<{ value: string; label: string; muscles: MuscleGroup[] }> = [
  { value: 'chest', label: 'Ngực', muscles: ['chest'] },
  { value: 'back', label: 'Lưng', muscles: ['lats', 'middle back', 'lower back', 'traps'] },
  { value: 'shoulders', label: 'Vai', muscles: ['shoulders'] },
  { value: 'arms', label: 'Tay', muscles: ['biceps', 'triceps', 'forearms'] },
  { value: 'legs', label: 'Chân', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'] },
  { value: 'core', label: 'Bụng', muscles: ['abdominals'] },
]

const EPOCH = '2026-01-01T00:00:00.000Z'
export const SYSTEM_EXERCISES: Exercise[] = EXERCISE_SEED.map((e) => ({
  ...e,
  user_id: null,
  level: null,
  instructions: null,
  instructions_vi: null,
  image_url: null,
  is_custom: false,
  created_at: EPOCH,
  updated_at: EPOCH,
  deleted_at: null,
}))

export const exerciseName = (e: Pick<Exercise, 'name' | 'name_vi'> | undefined) => (e ? (e.name_vi ?? e.name) : 'Bài tập đã xoá')

/** Accent- and case-insensitive search over Vietnamese and English names. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export function searchExercises(list: Exercise[], query: string, filter: string | null): Exercise[] {
  const q = normalize(query)
  const muscles = filter ? MUSCLE_FILTERS.find((f) => f.value === filter)?.muscles : null
  return list.filter(
    (e) =>
      !e.deleted_at &&
      (!muscles || muscles.includes(e.primary_muscle)) &&
      (!q || normalize(`${e.name_vi ?? ''} ${e.name}`).includes(q)),
  )
}

/* ---------------- Pure calculations ---------------- */

export interface WorkoutData {
  sessions: WorkoutSession[]
  exerciseLogs: ExerciseLog[]
  sets: SetLog[]
}

const live = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at)

export function setsOf(exerciseLogId: string, sets: SetLog[]): SetLog[] {
  return live(sets)
    .filter((s) => s.exercise_log_id === exerciseLogId)
    .sort((a, b) => a.set_number - b.set_number)
}

export function exercisesOf(sessionId: string, logs: ExerciseLog[]): ExerciseLog[] {
  return live(logs)
    .filter((l) => l.workout_session_id === sessionId)
    .sort((a, b) => a.sort_order - b.sort_order)
}

/**
 * Completed sets of this exercise from the most recent *completed* session that started
 * before `before` — what "last time" means for progressive overload.
 */
export function previousSets(exerciseId: string, before: string, d: WorkoutData, excludeSessionId?: string): { session: WorkoutSession; sets: SetLog[] } | null {
  const sessions = live(d.sessions)
    .filter((s) => s.session_status === 'completed' && s.started_at < before && s.id !== excludeSessionId)
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
  for (const session of sessions) {
    for (const log of exercisesOf(session.id, d.exerciseLogs).filter((l) => l.exercise_id === exerciseId)) {
      const done = setsOf(log.id, d.sets).filter((s) => s.is_completed)
      if (done.length) return { session, sets: done }
    }
  }
  return null
}

/** Σ kg × reps over completed sets (bodyweight sets count 0). */
export function volumeKg(sets: SetLog[]): number {
  return live(sets)
    .filter((s) => s.is_completed)
    .reduce((sum, s) => sum + (s.weight_kg ?? 0) * (s.reps ?? 0), 0)
}

export interface SessionSummary {
  exercises: number
  completedSets: number
  volumeKg: number
  durationMin: number | null
}

export function summarize(session: WorkoutSession, d: WorkoutData): SessionSummary {
  const logs = exercisesOf(session.id, d.exerciseLogs)
  const sets = logs.flatMap((l) => setsOf(l.id, d.sets))
  const end = session.finished_at ? Date.parse(session.finished_at) : null
  return {
    exercises: logs.length,
    completedSets: sets.filter((s) => s.is_completed).length,
    volumeKg: volumeKg(sets),
    durationMin: end == null ? null : Math.max(0, Math.round((end - Date.parse(session.started_at)) / 60_000)),
  }
}

/** Best estimated 1RM (Epley) among completed sets, for "personal record" badges. */
export function estimated1RM(weight: number | null, reps: number | null): number | null {
  if (weight == null || reps == null || reps <= 0 || weight <= 0) return null
  return reps === 1 ? weight : weight * (1 + reps / 30)
}

/** Best estimated 1RM for this exercise in completed sessions before `before` (null if never done). */
export function bestE1RMBefore(exerciseId: string, before: string, d: WorkoutData): number | null {
  const done = new Set(live(d.sessions).filter((s) => s.session_status === 'completed' && s.started_at < before).map((s) => s.id))
  const logs = new Set(live(d.exerciseLogs).filter((l) => l.exercise_id === exerciseId && done.has(l.workout_session_id)).map((l) => l.id))
  let best: number | null = null
  for (const s of live(d.sets)) {
    if (!s.is_completed || !logs.has(s.exercise_log_id)) continue
    const e = estimated1RM(s.weight_kg, s.reps)
    if (e != null && (best == null || e > best)) best = e
  }
  return best
}

/** Default rest: longer for heavy compound lifts. */
export function defaultRestSeconds(e: Pick<Exercise, 'movement_type'> | undefined): number {
  return e?.movement_type === 'compound' ? 120 : 90
}

export function formatSet(s: Pick<SetLog, 'weight_kg' | 'reps'>): string {
  const kg = s.weight_kg == null ? null : s.weight_kg.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
  if (kg == null || s.weight_kg === 0) return s.reps == null ? '—' : `${s.reps} reps`
  return `${kg} kg × ${s.reps ?? '?'}`
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = h ? String(m).padStart(2, '0') : String(m)
  return `${h ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`
}

/** Validates a set before it is ticked as done. */
export function validateSet(weight: number | null, reps: number | null): string | null {
  if (reps == null || reps <= 0) return 'Nhập số reps.'
  if (reps > 200) return 'Số reps quá lớn.'
  if (weight != null && (weight < 0 || weight > 1000)) return 'Mức tạ không hợp lệ.'
  return null
}

/* ---------------- Writes (IndexedDB + sync queue) ---------------- */

function newSet(exerciseLogId: string, n: number, from?: Pick<SetLog, 'weight_kg' | 'reps'>): SetLog {
  return { ...newOwnedBase(), exercise_log_id: exerciseLogId, set_number: n, weight_kg: from?.weight_kg ?? null, reps: from?.reps ?? null, rpe: null, is_completed: false, rest_seconds: null }
}

async function loadAll(): Promise<WorkoutData> {
  const uid = getCurrentUserId()
  const [sessions, exerciseLogs, sets] = await Promise.all([
    db.workout_sessions.where('user_id').equals(uid).toArray(),
    db.exercise_logs.where('user_id').equals(uid).toArray(),
    db.set_logs.where('user_id').equals(uid).toArray(),
  ])
  return { sessions, exerciseLogs, sets }
}

export async function activeSession(): Promise<WorkoutSession | null> {
  const uid = getCurrentUserId()
  const rows = await db.workout_sessions.where('user_id').equals(uid).toArray()
  return rows.filter((s) => !s.deleted_at && s.session_status === 'in_progress').sort((a, b) => b.started_at.localeCompare(a.started_at))[0] ?? null
}

export async function startSession(goalPhaseId: string | null): Promise<WorkoutSession> {
  const existing = await activeSession()
  if (existing) return existing // one session at a time
  const s: WorkoutSession = { ...newOwnedBase(), workout_plan_id: null, goal_phase_id: goalPhaseId, started_at: nowIso(), finished_at: null, session_status: 'in_progress', notes: null }
  await saveChanges([{ table: 'workout_sessions', row: s }])
  return s
}

/** Changes that add an exercise with sets prefilled from last time (or `defaultSets` empty sets). */
function addExerciseChanges(session: WorkoutSession, exerciseId: string, sortOrder: number, d: WorkoutData, defaultSets = 3): Change[] {
  const log: ExerciseLog = { ...newOwnedBase(), workout_session_id: session.id, exercise_id: exerciseId, sort_order: sortOrder, is_completed: false, notes: null }
  const prev = previousSets(exerciseId, session.started_at, d, session.id)
  const template = prev ? prev.sets : Array.from({ length: defaultSets }, () => undefined)
  return [{ table: 'exercise_logs', row: log }, ...template.map((s, i) => ({ table: 'set_logs' as const, row: newSet(log.id, i + 1, s) }))]
}

export async function addExercises(session: WorkoutSession, exerciseIds: string[]): Promise<void> {
  const d = await loadAll()
  let order = exercisesOf(session.id, d.exerciseLogs).reduce((m, l) => Math.max(m, l.sort_order), -1) + 1
  await saveChanges(exerciseIds.flatMap((id) => addExerciseChanges(session, id, order++, d)))
}

/** Start a new session with the same exercises as a past one, sets prefilled from that time. */
export async function repeatSession(source: WorkoutSession, goalPhaseId: string | null): Promise<WorkoutSession> {
  const d = await loadAll()
  const ids = exercisesOf(source.id, d.exerciseLogs).map((l) => l.exercise_id)
  const s = await startSession(goalPhaseId)
  await addExercises(s, ids)
  return s
}

export async function addSet(log: ExerciseLog): Promise<void> {
  const sets = setsOf(log.id, await db.set_logs.where('exercise_log_id').equals(log.id).toArray())
  const last = sets[sets.length - 1]
  await saveChanges([{ table: 'set_logs', row: newSet(log.id, (last?.set_number ?? 0) + 1, last) }])
}

export async function updateSet(set: SetLog, patch: Partial<Pick<SetLog, 'weight_kg' | 'reps' | 'rpe' | 'is_completed' | 'rest_seconds'>>): Promise<void> {
  const latest = (await db.set_logs.get(set.id)) ?? set
  await saveChanges([{ table: 'set_logs', row: { ...latest, ...patch } }])
}

export async function removeSet(set: SetLog): Promise<void> {
  await saveChanges([{ table: 'set_logs', row: { ...set, deleted_at: nowIso() } }])
}

export async function removeExercise(log: ExerciseLog): Promise<void> {
  const sets = await db.set_logs.where('exercise_log_id').equals(log.id).toArray()
  const at = nowIso()
  await saveChanges([{ table: 'exercise_logs', row: { ...log, deleted_at: at } }, ...sets.filter((s) => !s.deleted_at).map((s) => ({ table: 'set_logs' as const, row: { ...s, deleted_at: at } }))])
}

/** Finish: empty sets (nothing typed, not ticked) are dropped so history only shows real work. */
export async function finishSession(session: WorkoutSession): Promise<void> {
  const d = await loadAll()
  const at = nowIso()
  const changes: Change[] = []
  for (const log of exercisesOf(session.id, d.exerciseLogs)) {
    const sets = setsOf(log.id, d.sets)
    for (const s of sets) if (!s.is_completed) changes.push({ table: 'set_logs', row: { ...s, deleted_at: at } })
    const anyDone = sets.some((s) => s.is_completed)
    changes.push({ table: 'exercise_logs', row: anyDone ? { ...log, is_completed: true } : { ...log, deleted_at: at } })
  }
  changes.push({ table: 'workout_sessions', row: { ...session, session_status: 'completed', finished_at: at } })
  await saveChanges(changes)
}

export async function cancelSession(session: WorkoutSession): Promise<void> {
  await saveChanges([{ table: 'workout_sessions', row: { ...session, session_status: 'cancelled', finished_at: nowIso() } }])
}

export async function deleteSession(session: WorkoutSession): Promise<void> {
  await saveChanges([{ table: 'workout_sessions', row: { ...session, deleted_at: nowIso() } }])
}

export async function createCustomExercise(input: { name: string; primary_muscle: MuscleGroup; equipment: string | null; movement_type: 'compound' | 'isolation' }): Promise<Exercise> {
  const base = newOwnedBase()
  const e: Exercise = {
    ...base,
    source_key: null,
    name: input.name.trim(),
    name_vi: input.name.trim(),
    primary_muscle: input.primary_muscle,
    secondary_muscles: [],
    equipment: input.equipment,
    movement_type: input.movement_type,
    level: null,
    instructions: null,
    instructions_vi: null,
    image_url: null,
    is_custom: true,
  }
  await saveChanges([{ table: 'exercises', row: e }])
  return e
}
