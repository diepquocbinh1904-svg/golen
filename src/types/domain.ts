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

/* ---------------- Workout (Sprint 3) ---------------- */

export type MuscleGroup =
  | 'chest' | 'lats' | 'middle back' | 'lower back' | 'traps' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'quadriceps' | 'hamstrings' | 'glutes' | 'calves' | 'abdominals'

/** System exercises have user_id null and ship with the app; custom ones are owned and synced. */
export interface Exercise extends SyncedRow {
  user_id: UUID | null
  source_key: string | null
  name: string
  name_vi: string | null
  primary_muscle: MuscleGroup
  secondary_muscles: MuscleGroup[]
  equipment: string | null
  movement_type: 'compound' | 'isolation' | null
  level: string | null
  instructions: string | null
  instructions_vi: string | null
  image_url: string | null
  is_custom: boolean
}

export type SessionStatus = 'in_progress' | 'completed' | 'cancelled'

export interface WorkoutSession extends OwnedRow {
  workout_plan_id: UUID | null
  goal_phase_id: UUID | null
  started_at: ISODateTime
  finished_at: ISODateTime | null
  session_status: SessionStatus
  notes: string | null
}

export interface ExerciseLog extends OwnedRow {
  workout_session_id: UUID
  exercise_id: UUID
  sort_order: number
  is_completed: boolean
  notes: string | null
}

export interface SetLog extends OwnedRow {
  exercise_log_id: UUID
  set_number: number
  weight_kg: number | null
  reps: number | null
  rpe: number | null
  is_completed: boolean
  /** Rest actually taken after this set */
  rest_seconds: number | null
}

/* ---------------- Nutrition (Sprint 4) ---------------- */

export type ServingUnit = 'g' | 'ml' | 'piece' | 'serving'

/** System foods have user_id null and ship with the app; custom ones are owned and synced. */
export interface Food extends SyncedRow {
  user_id: UUID | null
  food_name: string
  brand: string | null
  serving_quantity: number
  serving_unit: ServingUnit
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  data_source: string
  verification_status: 'verified' | 'unverified' | 'user_created'
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface MealLog extends OwnedRow {
  goal_phase_id: UUID | null
  meal_type: MealType
  consumed_at: ISODateTime
  notes: string | null
  entry_method: 'database' | 'manual' | 'ai_photo'
}

/** Nutrition values are a snapshot taken when logged. */
export interface MealItem extends OwnedRow {
  meal_log_id: UUID
  food_id: UUID | null
  food_name_snapshot: string
  quantity: number
  quantity_unit: string
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  is_estimated: boolean
  ai_confidence: number | null
}

export interface WaterLog extends OwnedRow {
  consumed_at: ISODateTime
  amount_ml: number
}

/* ---------------- Progress photos (Sprint 5) ---------------- */
export type PhotoCategory = 'front' | 'side' | 'back' | 'other'

export interface ProgressPhoto extends OwnedRow {
  goal_phase_id: UUID | null
  /** "<user_id>/<id>.jpg" in the private progress-photos bucket ("pending/…" until uploaded) */
  storage_path: string
  captured_at: ISODateTime
  photo_category: PhotoCategory | null
  notes: string | null
}

/* ---------------- AI Coach (Sprint 6) ---------------- */
export type AdvisorRole = 'nutrition' | 'health' | 'coach' | 'general'
export type RecommendationStatus = 'pending' | 'accepted' | 'dismissed'

export interface AiRecommendation {
  title: string
  detail: string
  kind: 'nutrition_target' | 'nutrition' | 'training' | 'habit' | 'health' | 'other'
  proposed_targets: { calorie_target: number; protein_target_g: number; carbs_target_g: number; fat_target_g: number } | null
  status: RecommendationStatus
}

export interface AiAnalysis {
  summary: string
  observations: Array<{ text: string; evidence: string }>
  confidence: 'low' | 'medium' | 'high'
  missing_data: string[]
  red_flags: string[]
  next_review: string
  question: string | null
}

export interface AiReport extends OwnedRow {
  report_type: 'advisor'
  advisor_role: AdvisorRole
  period_start: ISODate
  period_end: ISODate
  input_snapshot: unknown
  analysis: AiAnalysis
  recommendations: AiRecommendation[]
  data_coverage: Record<string, number>
  model_name: string | null
}

/** Tables synced so far */
export type SyncTable =
  | 'profiles' | 'goal_phases' | 'nutrition_goals' | 'body_logs'
  | 'exercises' | 'workout_sessions' | 'exercise_logs' | 'set_logs'
  | 'food_database' | 'meal_logs' | 'meal_items' | 'water_logs'
  | 'progress_photos' | 'ai_reports'

export interface SyncTableRow {
  profiles: Profile
  goal_phases: GoalPhase
  nutrition_goals: NutritionGoal
  body_logs: BodyLog
  exercises: Exercise
  workout_sessions: WorkoutSession
  exercise_logs: ExerciseLog
  set_logs: SetLog
  food_database: Food
  meal_logs: MealLog
  meal_items: MealItem
  water_logs: WaterLog
  progress_photos: ProgressPhoto
  ai_reports: AiReport
}
