// Domain types mirroring supabase/migrations (Master Spec Document 03 + Addendum 01).
// Field names stay snake_case so rows map 1:1 between IndexedDB and Postgres.

export type UUID = string
/** Calendar date in the user's timezone, YYYY-MM-DD */
export type ISODate = string
/** TIMESTAMPTZ as ISO string */
export type ISODateTime = string

/** Columns every synced row has */
export interface SyncedRow {
  id: UUID
  created_at: ISODateTime
  updated_at: ISODateTime
  deleted_at: ISODateTime | null
}

export interface OwnedRow extends SyncedRow {
  user_id: UUID
}

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced'
export type TrainingEnvironment = 'commercial_gym' | 'home_gym' | 'outdoor' | 'mixed'
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export interface Profile extends SyncedRow {
  display_name: string | null
  date_of_birth: ISODate | null
  height_cm: number | null
  experience_level: ExperienceLevel | null
  training_experience: string | null
  training_days: Weekday[]
  training_environment: TrainingEnvironment | null
  gym_equipment: string[]
  dietary_preferences: string | null
  health_conditions: string | null
  injuries: string | null
  timezone: string
  preferred_weight_unit: 'kg' | 'lb'
  preferred_energy_unit: 'kcal' | 'kj'
}

export type GoalType = 'recomposition' | 'bulking' | 'cutting' | 'maintenance' | 'custom'
export type GoalStatus = 'planned' | 'active' | 'completed' | 'archived'

export interface GoalPhase extends OwnedRow {
  name: string
  goal_type: GoalType
  start_date: ISODate
  end_date: ISODate | null
  starting_weight_kg: number | null
  target_weight_kg: number | null
  target_body_fat_pct: number | null
  training_frequency: number | null
  status: GoalStatus
  notes: string | null
}

export interface NutritionGoal extends OwnedRow {
  goal_phase_id: UUID | null
  effective_from: ISODate
  /** inclusive */
  effective_to: ISODate | null
  calorie_target: number
  protein_target_g: number
  carbs_target_g: number
  fat_target_g: number
}

export type BodyFatMethod = 'smart_scale' | 'skinfold' | 'dexa' | 'other' | 'unknown'

export interface BodyLog extends OwnedRow {
  recorded_at: ISODateTime
  weight_kg: number | null
  body_fat_pct: number | null
  body_fat_method: BodyFatMethod | null
  waist_cm: number | null
  chest_cm: number | null
  arm_cm: number | null
  thigh_cm: number | null
  hip_cm: number | null
  custom_measurements: Record<string, number>
  notes: string | null
}

export interface MacroTotals {
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

export type DayStatus = 'completed' | 'logged_only' | 'planned_rest' | 'missed' | 'future' | 'empty'

/** Tables synced in the current sprint */
export type SyncTable = 'profiles' | 'goal_phases' | 'nutrition_goals' | 'body_logs'

export interface SyncTableRow {
  profiles: Profile
  goal_phases: GoalPhase
  nutrition_goals: NutritionGoal
  body_logs: BodyLog
}
