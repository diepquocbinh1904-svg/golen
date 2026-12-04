import Dexie, { type EntityTable } from 'dexie'
import type { AiReport, BodyLog, Exercise, ExerciseLog, Food, GoalPhase, MealItem, MealLog, NutritionGoal, Profile, ProgressPhoto, SetLog, SyncTable, WaterLog, WorkoutSession } from '../types/domain'

/** Pending change waiting to be pushed to Supabase */
export interface OutboxItem {
  seq?: number
  table: SyncTable
  row_id: string
  queued_at: string
  attempts: number
  /** Last server error. Items with an error stay visible until resolved — never silently dropped. */
  error: string | null
  /** Permanent errors (validation/permission) stop retrying until the user acts */
  blocked: boolean
}

/** Image bytes for a progress photo, kept on this device only (the row syncs; the file is uploaded to Storage). */
export interface PhotoFile {
  id: string
  blob: Blob
  uploaded: boolean
}

export interface SyncMeta {
  table: SyncTable
  /** Highest server updated_at already pulled */
  last_pulled_at: string | null
}

/**
 * Local-first store (IndexedDB). The UI reads only from here, so the app works
 * with or without a connection; the sync engine mirrors it to Supabase.
 */
export class LocalDb extends Dexie {
  profiles!: EntityTable<Profile, 'id'>
  goal_phases!: EntityTable<GoalPhase, 'id'>
  nutrition_goals!: EntityTable<NutritionGoal, 'id'>
  body_logs!: EntityTable<BodyLog, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  workout_sessions!: EntityTable<WorkoutSession, 'id'>
  exercise_logs!: EntityTable<ExerciseLog, 'id'>
  set_logs!: EntityTable<SetLog, 'id'>
  food_database!: EntityTable<Food, 'id'>
  meal_logs!: EntityTable<MealLog, 'id'>
  meal_items!: EntityTable<MealItem, 'id'>
  water_logs!: EntityTable<WaterLog, 'id'>
  progress_photos!: EntityTable<ProgressPhoto, 'id'>
  photo_files!: EntityTable<PhotoFile, 'id'>
  ai_reports!: EntityTable<AiReport, 'id'>
  outbox!: EntityTable<OutboxItem, 'seq'>
  sync_meta!: EntityTable<SyncMeta, 'table'>

  constructor() {
    super('gym-tracker')
    this.version(1).stores({
      profiles: 'id',
      goal_phases: 'id, user_id, status, start_date',
      nutrition_goals: 'id, user_id, effective_from',
      body_logs: 'id, user_id, recorded_at',
      outbox: '++seq, [table+row_id], table',
      sync_meta: 'table',
    })
    // Sprint 3: workouts. Only custom exercises live here; system ones ship with the app.
    this.version(2).stores({
      exercises: 'id, user_id',
      workout_sessions: 'id, user_id, started_at, session_status',
      exercise_logs: 'id, user_id, workout_session_id, exercise_id',
      set_logs: 'id, user_id, exercise_log_id',
    })
    // Sprint 4: nutrition. Only custom foods live here; system ones ship with the app.
    this.version(3).stores({
      food_database: 'id, user_id',
      meal_logs: 'id, user_id, consumed_at',
      meal_items: 'id, user_id, meal_log_id',
      water_logs: 'id, user_id, consumed_at',
    })
    // Sprint 5: progress photos. photo_files is a local cache, never synced as a table.
    this.version(4).stores({
      progress_photos: 'id, user_id, captured_at',
      photo_files: 'id',
    })
    // Sprint 6: AI Coach reports
    this.version(5).stores({
      ai_reports: 'id, user_id, created_at',
    })
  }
}

export const db = new LocalDb()

/** Every table holding the user's synced rows, parents before children. */
export const SYNC_TABLES: SyncTable[] = [
  'profiles', 'goal_phases', 'nutrition_goals', 'body_logs',
  'exercises', 'workout_sessions', 'exercise_logs', 'set_logs',
  'food_database', 'meal_logs', 'meal_items', 'water_logs',
  'progress_photos', 'ai_reports',
]
/** Same, without profiles (keyed by user id instead of owning a user_id column). */
export const OWNED_TABLES = SYNC_TABLES.filter((t) => t !== 'profiles') as Array<Exclude<SyncTable, 'profiles'>>

/** Ask the browser not to evict our data (important on iOS). Best effort. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
