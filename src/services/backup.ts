// Full JSON backup / restore of the user's own data (profile, goals, nutrition targets, body logs).
import { db } from '../data/localDb'
import { getCurrentUserId, LOCAL_USER_ID, saveChanges, type Change } from '../data/repository'
import type { SyncTable, SyncTableRow } from '../types/domain'

export const BACKUP_TABLES = [
  'profiles', 'goal_phases', 'nutrition_goals', 'body_logs',
  'exercises', 'workout_sessions', 'exercise_logs', 'set_logs',
  'food_database', 'meal_logs', 'meal_items', 'water_logs',
] as const satisfies readonly SyncTable[]
/** Tables added after version 1; older files simply have none of them. */
const LATER_TABLES = new Set<string>(BACKUP_TABLES.slice(4))

export interface Backup {
  app: 'golen'
  version: 1 | 2
  exported_at: string
  /** Account the data came from (LOCAL_USER_ID when exported without signing in) */
  owner: string
  tables: { [T in (typeof BACKUP_TABLES)[number]]: SyncTableRow[T][] }
}

export function buildBackup(owner: string, tables: Backup['tables'], now = new Date()): Backup {
  return { app: 'golen', version: 2, exported_at: now.toISOString(), owner, tables }
}

/** Parse and sanity-check a backup file. Throws an Error with a Vietnamese message. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('File không phải JSON hợp lệ.')
  }
  const b = raw as Partial<Backup> | null
  if (!b || typeof b !== 'object' || b.app !== 'golen') throw new Error('Đây không phải file sao lưu của Golen.')
  if (b.version !== 1 && b.version !== 2) throw new Error('File sao lưu được tạo từ phiên bản khác, chưa hỗ trợ.')
  if (!b.tables || typeof b.tables !== 'object') throw new Error('File sao lưu bị thiếu dữ liệu.')
  const tables = b.tables as Record<string, unknown>
  for (const t of BACKUP_TABLES) {
    if (tables[t] === undefined && LATER_TABLES.has(t)) tables[t] = []
    const rows = tables[t]
    if (!Array.isArray(rows)) throw new Error('File sao lưu bị thiếu dữ liệu.')
    for (const r of rows) {
      if (!r || typeof r !== 'object' || typeof (r as { id?: unknown }).id !== 'string' || typeof (r as { updated_at?: unknown }).updated_at !== 'string') {
        throw new Error('File sao lưu có dòng dữ liệu bị hỏng.')
      }
    }
  }
  return { ...(b as Backup), owner: typeof b.owner === 'string' ? b.owner : LOCAL_USER_ID }
}

export interface RestorePlan {
  changes: Change[]
  added: number
  updated: number
  skipped: number
}

/**
 * Merge a backup into the current account.
 * - Rows are re-owned by `uid`; the profile becomes this account's profile.
 * - A local row that is the same age or newer wins (restoring never overwrites newer edits).
 * - A backup from a different real account gets fresh ids (ids are global on the server).
 */
export function planRestore(b: Backup, uid: string, localUpdatedAt: (table: SyncTable, id: string) => string | undefined, newId: () => string = () => crypto.randomUUID()): RestorePlan {
  const foreign = b.owner !== uid && b.owner !== LOCAL_USER_ID
  // One id map for every table, so foreign keys follow their parents
  const ids = new Map<string, string>()
  const remap = (id: string) => {
    if (!foreign) return id
    if (!ids.has(id)) ids.set(id, newId())
    return ids.get(id)!
  }
  /** Foreign key: remapped only if its parent row was remapped (system exercises keep their id). */
  const ref = (id: string | null) => (id == null ? null : (ids.get(id) ?? id))
  const plan: RestorePlan = { changes: [], added: 0, updated: 0, skipped: 0 }

  const push = <T extends SyncTable>(table: T, row: SyncTableRow[T]) => {
    const local = localUpdatedAt(table, row.id)
    if (local != null && local >= row.updated_at) {
      plan.skipped++
      return
    }
    if (local == null) plan.added++
    else plan.updated++
    plan.changes.push({ table, row } as Change)
  }

  // Newest profile in the file becomes this account's profile
  const profile = [...b.tables.profiles].sort((x, y) => y.updated_at.localeCompare(x.updated_at))[0]
  if (profile) push('profiles', { ...profile, id: uid })

  // Parents before children: the server checks foreign keys in queue order
  for (const g of b.tables.goal_phases) push('goal_phases', { ...g, id: remap(g.id), user_id: uid })
  for (const t of b.tables.nutrition_goals) push('nutrition_goals', { ...t, id: remap(t.id), user_id: uid, goal_phase_id: ref(t.goal_phase_id) })
  for (const l of b.tables.body_logs) push('body_logs', { ...l, id: remap(l.id), user_id: uid })
  for (const e of b.tables.exercises.filter((x) => x.user_id != null)) push('exercises', { ...e, id: remap(e.id), user_id: uid })
  for (const s of b.tables.workout_sessions) push('workout_sessions', { ...s, id: remap(s.id), user_id: uid, goal_phase_id: ref(s.goal_phase_id), workout_plan_id: null })
  for (const l of b.tables.exercise_logs) push('exercise_logs', { ...l, id: remap(l.id), user_id: uid, workout_session_id: ref(l.workout_session_id)!, exercise_id: ref(l.exercise_id)! })
  for (const s of b.tables.set_logs) push('set_logs', { ...s, id: remap(s.id), user_id: uid, exercise_log_id: ref(s.exercise_log_id)! })
  for (const f of b.tables.food_database.filter((x) => x.user_id != null)) push('food_database', { ...f, id: remap(f.id), user_id: uid })
  for (const m of b.tables.meal_logs) push('meal_logs', { ...m, id: remap(m.id), user_id: uid, goal_phase_id: ref(m.goal_phase_id) })
  for (const i of b.tables.meal_items) push('meal_items', { ...i, id: remap(i.id), user_id: uid, meal_log_id: ref(i.meal_log_id)!, food_id: ref(i.food_id) })
  for (const w of b.tables.water_logs) push('water_logs', { ...w, id: remap(w.id), user_id: uid })
  return plan
}

/* ---------------- IndexedDB wrappers ---------------- */

export async function exportBackup(): Promise<Backup> {
  const uid = getCurrentUserId()
  const own = <T extends Exclude<(typeof BACKUP_TABLES)[number], 'profiles'>>(t: T) => db.table(t).where('user_id').equals(uid).toArray() as Promise<Backup['tables'][T]>
  const [profile, goal_phases, nutrition_goals, body_logs, exercises, workout_sessions, exercise_logs, set_logs, food_database, meal_logs, meal_items, water_logs] = await Promise.all([
    db.profiles.get(uid),
    own('goal_phases'),
    own('nutrition_goals'),
    own('body_logs'),
    own('exercises'),
    own('workout_sessions'),
    own('exercise_logs'),
    own('set_logs'),
    own('food_database'),
    own('meal_logs'),
    own('meal_items'),
    own('water_logs'),
  ])
  return buildBackup(uid, {
    profiles: profile ? [profile] : [], goal_phases, nutrition_goals, body_logs,
    exercises, workout_sessions, exercise_logs, set_logs,
    food_database, meal_logs, meal_items, water_logs,
  })
}

export async function restoreBackup(b: Backup): Promise<Omit<RestorePlan, 'changes'>> {
  const uid = getCurrentUserId()
  const local = new Map<string, string>()
  for (const t of BACKUP_TABLES) {
    const rows: Array<{ id: string; updated_at: string }> = await db.table(t).toArray()
    for (const r of rows) local.set(`${t}:${r.id}`, r.updated_at)
  }
  const { changes, ...counts } = planRestore(b, uid, (t, id) => local.get(`${t}:${id}`))
  if (changes.length) await saveChanges(changes)
  return counts
}

export function backupFileName(today: string): string {
  return `golen-sao-luu-${today}.json`
}
