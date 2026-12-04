import { describe, expect, it } from 'vitest'
import { goal, logsOn, target } from '../test/fixtures'
import type { ExerciseLog, MealItem, MealLog, SetLog, WorkoutSession } from '../types/domain'
import { buildSnapshot } from './aiCoach'
import { defaultProfile } from './profile'
import { SYSTEM_EXERCISES } from './workouts'

const TZ = 'Asia/Ho_Chi_Minh'
let n = 0
const base = () => ({ id: `a${++n}`, user_id: 'u1', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', deleted_at: null as string | null })

describe('AI snapshot', () => {
  it('summarises only the windows the advisors need', () => {
    const ex = SYSTEM_EXERCISES[0]
    const s: WorkoutSession = { ...base(), workout_plan_id: null, goal_phase_id: null, started_at: '2026-12-02T10:00:00Z', finished_at: '2026-12-02T11:00:00Z', session_status: 'completed', notes: null }
    const old: WorkoutSession = { ...s, id: 'old', started_at: '2026-10-01T10:00:00Z' }
    const l: ExerciseLog = { ...base(), workout_session_id: s.id, exercise_id: ex.id, sort_order: 0, is_completed: true, notes: null }
    const set: SetLog = { ...base(), exercise_log_id: l.id, set_number: 1, weight_kg: 60, reps: 8, rpe: null, rest_seconds: null, is_completed: true, set_type: 'working' } as SetLog
    const meal: MealLog = { ...base(), goal_phase_id: null, meal_type: 'lunch', consumed_at: '2026-12-03T05:00:00Z', notes: null, entry_method: 'database' }
    const item: MealItem = { ...base(), meal_log_id: meal.id, food_id: null, food_name_snapshot: 'Cơm', quantity: 1, quantity_unit: 'đĩa', calories: 650, protein_g: 30, carbs_g: 80, fat_g: 22, is_estimated: true, ai_confidence: null }

    const snap = buildSnapshot({
      profile: { ...defaultProfile('u1'), date_of_birth: '1996-04-19', height_cm: 175, training_days: ['mon', 'wed', 'fri'], injuries: 'Đau gối trái' },
      sex: 'male',
      goal: goal(),
      targets: [target('2026-11-01', null)],
      bodyLogs: logsOn(['2026-12-01', '2026-12-03', '2026-10-01'], 82),
      workouts: { sessions: [s, old], exerciseLogs: [l], sets: [set] },
      exercises: new Map([[ex.id, ex]]),
      nutrition: { mealLogs: [meal], items: [item], water: [] },
      today: '2026-12-04',
      tz: TZ,
    })

    expect(snap.profile.age).toBe(30)
    expect(snap.profile.injuries).toBe('Đau gối trái')
    expect(snap.weight_last_28_days.map((w) => w.date)).toEqual(['2026-12-01', '2026-12-03'])
    expect(snap.workouts_last_28_days).toHaveLength(1)
    expect(snap.workouts_last_28_days[0].exercises[0].sets).toEqual(['60 kg × 8'])
    expect(snap.workouts_last_28_days[0].duration_min).toBe(60)
    expect(snap.nutrition_last_14_days).toEqual([{ date: '2026-12-03', kcal: 650, protein_g: 30, carbs_g: 80, fat_g: 22, meals_logged: 1, water_ml: 0 }])
    expect(snap.coverage).toEqual({ weigh_in_days_of_28: 2, meal_days_of_14: 1, workouts_in_28: 1 })
    expect(snap.daily_targets).not.toBeNull()
  })
})
