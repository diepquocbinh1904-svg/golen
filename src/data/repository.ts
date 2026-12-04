import { db } from './localDb'
import type { OwnedRow, SyncTable, SyncTableRow } from '../types/domain'

/** Owner id used before the user signs in. Rewritten to the real auth uid at sign-in. */
export const LOCAL_USER_ID = 'local-user'

let currentUserId = LOCAL_USER_ID
const listeners = new Set<() => void>()

export function getCurrentUserId(): string {
  return currentUserId
}
export function setCurrentUserId(id: string) {
  currentUserId = id
}

/** Called after every local write so the sync engine can push soon. */
export function onLocalChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function newOwnedBase(): OwnedRow {
  const now = nowIso()
  return { id: crypto.randomUUID(), user_id: currentUserId, created_at: now, updated_at: now, deleted_at: null }
}

export interface Change<T extends SyncTable = SyncTable> {
  table: T
  row: SyncTableRow[T]
}

const tables = () => [db.profiles, db.goal_phases, db.nutrition_goals, db.body_logs, db.outbox]

/**
 * Write rows locally and queue them for sync — atomically.
 * Either every change is stored and queued, or none is.
 */
export async function saveChanges(changes: Change[]): Promise<void> {
  const stamp = nowIso()
  await db.transaction('rw', tables(), async () => {
    for (const { table, row } of changes) {
      const stamped = { ...row, updated_at: stamp }
      await db.table(table).put(stamped)
      const existing = await db.outbox.where('[table+row_id]').equals([table, row.id]).first()
      if (existing) {
        // keep its queue position (ordering matters for constraints); a new edit clears old errors
        await db.outbox.update(existing.seq!, { error: null, blocked: false })
      } else {
        await db.outbox.add({ table, row_id: row.id, queued_at: stamp, attempts: 0, error: null, blocked: false })
      }
    }
  })
  listeners.forEach((fn) => fn())
}

export function saveRow<T extends SyncTable>(table: T, row: SyncTableRow[T]): Promise<void> {
  return saveChanges([{ table, row }])
}

/** Soft delete — history is never hard-deleted. */
export async function softDelete(table: Exclude<SyncTable, 'profiles'>, id: string): Promise<void> {
  const row = await db.table(table).get(id)
  if (!row) return
  await saveRow(table, { ...row, deleted_at: nowIso() })
}
