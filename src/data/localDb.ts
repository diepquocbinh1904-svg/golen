import Dexie, { type EntityTable } from 'dexie'
import type { BodyLog, GoalPhase, NutritionGoal, Profile, SyncTable } from '../types/domain'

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
  }
}

export const db = new LocalDb()

/** Ask the browser not to evict our data (important on iOS). Best effort. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
