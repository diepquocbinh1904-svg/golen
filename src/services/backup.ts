// Full JSON backup / restore of the user's own data (profile, goals, nutrition targets, body logs).
import { db } from '../data/localDb'
import { getCurrentUserId, LOCAL_USER_ID, saveChanges, type Change } from '../data/repository'
import type { SyncTable, SyncTableRow } from '../types/domain'

export const BACKUP_TABLES = ['profiles', 'goal_phases', 'nutrition_goals', 'body_logs'] as const satisfies readonly SyncTable[]

export interface Backup {
  app: 'golen'
  version: 1
  exported_at: string
  /** Account the data came from (LOCAL_USER_ID when exported without signing in) */
  owner: string
  tables: { [T in (typeof BACKUP_TABLES)[number]]: SyncTableRow[T][] }
}

export function buildBackup(owner: string, tables: Backup['tables'], now = new Date()): Backup {
  return { app: 'golen', version: 1, exported_at: now.toISOString(), owner, tables }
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
  if (b.version !== 1) throw new Error('File sao lưu được tạo từ phiên bản khác, chưa hỗ trợ.')
  if (!b.tables || typeof b.tables !== 'object') throw new Error('File sao lưu bị thiếu dữ liệu.')
  for (const t of BACKUP_TABLES) {
    const rows = (b.tables as Record<string, unknown>)[t]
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
  const goalIds = new Map<string, string>()
  const remap = (id: string) => (foreign ? newId() : id)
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

  for (const g of b.tables.goal_phases) {
    const id = remap(g.id)
    goalIds.set(g.id, id)
    push('goal_phases', { ...g, id, user_id: uid })
  }
  // goal_phases before nutrition_goals: the server checks the foreign key in queue order
  for (const t of b.tables.nutrition_goals) {
    const goal_phase_id = t.goal_phase_id == null ? null : (goalIds.get(t.goal_phase_id) ?? t.goal_phase_id)
    push('nutrition_goals', { ...t, id: remap(t.id), user_id: uid, goal_phase_id })
  }
  for (const l of b.tables.body_logs) push('body_logs', { ...l, id: remap(l.id), user_id: uid })
  return plan
}

/* ---------------- IndexedDB wrappers ---------------- */

export async function exportBackup(): Promise<Backup> {
  const uid = getCurrentUserId()
  const [profile, goal_phases, nutrition_goals, body_logs] = await Promise.all([
    db.profiles.get(uid),
    db.goal_phases.where('user_id').equals(uid).toArray(),
    db.nutrition_goals.where('user_id').equals(uid).toArray(),
    db.body_logs.where('user_id').equals(uid).toArray(),
  ])
  return buildBackup(uid, { profiles: profile ? [profile] : [], goal_phases, nutrition_goals, body_logs })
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
