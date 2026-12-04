import type { BodyLog, GoalPhase, NutritionGoal } from '../types/domain'

let n = 0
const base = () => ({ id: `id-${++n}`, user_id: 'u1', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', deleted_at: null })

export function log(recorded_at: string, weight_kg: number | null, extra: Partial<BodyLog> = {}): BodyLog {
  return {
    ...base(),
    recorded_at,
    weight_kg,
    body_fat_pct: null,
    body_fat_method: null,
    waist_cm: null,
    chest_cm: null,
    arm_cm: null,
    thigh_cm: null,
    hip_cm: null,
    custom_measurements: {},
    notes: null,
    ...extra,
  }
}

/** One weigh-in at 07:00 UTC for each date. */
export const logsOn = (dates: string[], kg = 70) => dates.map((d) => log(`${d}T07:00:00Z`, kg))

export function goal(extra: Partial<GoalPhase> = {}): GoalPhase {
  return {
    ...base(),
    name: 'Giảm mỡ',
    goal_type: 'cutting',
    start_date: '2026-11-01',
    end_date: null,
    starting_weight_kg: 80,
    target_weight_kg: 74,
    target_body_fat_pct: null,
    training_frequency: 4,
    status: 'active',
    notes: null,
    ...extra,
  }
}

export function target(effective_from: string, effective_to: string | null, extra: Partial<NutritionGoal> = {}): NutritionGoal {
  return { ...base(), goal_phase_id: null, effective_from, effective_to, calorie_target: 2000, protein_target_g: 150, carbs_target_g: 200, fat_target_g: 67, ...extra }
}
