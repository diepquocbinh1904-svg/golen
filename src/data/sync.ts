import { supabase } from '../integrations/supabase'
import type { ProgressPhoto } from '../types/domain'
import { db, OWNED_TABLES, SYNC_TABLES, type OutboxItem } from './localDb'
import { getCurrentUserId, LOCAL_USER_ID, onLocalChange } from './repository'

const PAGE = 1000

export type SyncState = 'local' | 'offline' | 'idle' | 'syncing' | 'error'

export interface SyncStatus {
  state: SyncState
  pending: number
  failed: OutboxItem[]
  lastSyncedAt: string | null
  lastError: string | null
}

let status: SyncStatus = { state: 'local', pending: 0, failed: [], lastSyncedAt: null, lastError: null }
const subs = new Set<() => void>()

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch }
  subs.forEach((fn) => fn())
}
export const syncStore = {
  subscribe(fn: () => void) {
    subs.add(fn)
    return () => subs.delete(fn)
  },
  get: () => status,
}

async function refreshCounts() {
  const all = await db.outbox.toArray()
  setStatus({ pending: all.filter((i) => !i.blocked).length, failed: all.filter((i) => i.blocked) })
}

function isSignedIn() {
  return supabase !== null && getCurrentUserId() !== LOCAL_USER_ID
}

/** Network / server-side transient failures are retried; anything else needs the user. */
function isTransient(err: { code?: string; message?: string; status?: number } | null): boolean {
  if (!err) return false
  if (!navigator.onLine) return true
  if (err.status != null && (err.status === 0 || err.status >= 500 || err.status === 408 || err.status === 429)) return true
  return /fetch|network|timeout|Failed to fetch|Load failed/i.test(err.message ?? '')
}

function friendlyError(err: { code?: string; message?: string }): string {
  switch (err.code) {
    case '23505':
      return 'Trùng dữ liệu (ví dụ: hai mục tiêu cùng đang hoạt động).'
    case '23P01':
      return 'Hai giai đoạn mục tiêu dinh dưỡng bị chồng ngày.'
    case '23514':
      return 'Giá trị không hợp lệ theo quy tắc dữ liệu.'
    case '23503':
      return 'Máy chủ thiếu dữ liệu liên quan (ví dụ: thư viện bài tập hoặc món ăn chưa được cài trên Supabase).'
    case '42501':
      return 'Không có quyền ghi dữ liệu này.'
    default:
      return err.message ?? 'Lỗi không xác định'
  }
}

async function push(): Promise<boolean> {
  const items = await db.outbox.orderBy('seq').toArray()
  for (const item of items) {
    if (item.blocked) continue
    const row = await db.table(item.table).get(item.row_id)
    if (!row) {
      await db.outbox.delete(item.seq!)
      continue
    }
    let upsertRow = row
    if (item.table === 'progress_photos') {
      const prepared = await preparePhoto(row)
      if ('error' in prepared) {
        const e = prepared.error
        if (isTransient(e)) {
          await db.outbox.update(item.seq!, { attempts: item.attempts + 1, error: e.message ?? 'Tải ảnh thất bại' })
          setStatus({ lastError: e.message ?? 'Tải ảnh thất bại' })
          return false
        }
        await db.outbox.update(item.seq!, { attempts: item.attempts + 1, error: `Không tải được ảnh: ${e.message}`, blocked: true })
        continue
      }
      upsertRow = prepared.row
    }
    const { error, status: httpStatus } = await supabase!.from(item.table).upsert(upsertRow)
    if (!error) {
      // only drop the queue entry if the row was not edited again meanwhile
      const latest = await db.table(item.table).get(item.row_id)
      if (latest?.updated_at === row.updated_at) await db.outbox.delete(item.seq!)
      continue
    }
    const e = { ...error, status: httpStatus }
    if (isTransient(e)) {
      await db.outbox.update(item.seq!, { attempts: item.attempts + 1, error: friendlyError(e) })
      setStatus({ lastError: friendlyError(e) })
      return false // stop: keep order, retry later
    }
    await db.outbox.update(item.seq!, { attempts: item.attempts + 1, error: friendlyError(e), blocked: true })
  }
  return true
}

export const PHOTO_BUCKET = 'progress-photos'
export const photoPath = (uid: string, id: string) => `${uid}/${id}.jpg`

/** Upload the image before its row, and point the row at the owner's folder. */
async function preparePhoto(row: ProgressPhoto): Promise<{ row: ProgressPhoto } | { error: { message?: string; status?: number } }> {
  const path = photoPath(getCurrentUserId(), row.id)
  const bucket = supabase!.storage.from(PHOTO_BUCKET)
  if (row.deleted_at) {
    if (!row.storage_path.startsWith('pending/')) await bucket.remove([row.storage_path]) // best effort
    await db.photo_files.delete(row.id)
    return { row }
  }
  const file = await db.photo_files.get(row.id)
  if (file && !file.uploaded) {
    const { error } = await bucket.upload(path, file.blob, { upsert: true, contentType: 'image/jpeg' })
    if (error) return { error: { message: error.message, status: Number((error as { statusCode?: string }).statusCode) || undefined } }
    await db.photo_files.update(row.id, { uploaded: true })
  }
  if (row.storage_path === path) return { row }
  // same updated_at on purpose: this is not a user edit
  await db.progress_photos.update(row.id, { storage_path: path })
  return { row: { ...row, storage_path: path } }
}

async function pull(): Promise<void> {
  for (const table of SYNC_TABLES) {
    const meta = await db.sync_meta.get(table)
    let cursor = meta?.last_pulled_at ?? null
    for (;;) {
      let q = supabase!.from(table).select('*').order('updated_at', { ascending: true }).limit(PAGE)
      if (table === 'exercises' || table === 'food_database') q = q.not('user_id', 'is', null) // system libraries ship with the app
      if (cursor) q = q.gte('updated_at', cursor) // gte: rows sharing the cursor timestamp are re-read (idempotent)
      const { data, error } = await q
      if (error) throw error
      if (!data || data.length === 0) break
      const pendingIds = new Set(
        (await db.outbox.where('table').equals(table).toArray()).map((i) => i.row_id),
      )
      await db.table(table).bulkPut(data.filter((r) => !pendingIds.has(r.id))) // unsynced local edits win
      const last = data[data.length - 1].updated_at as string
      if (last === cursor) break
      cursor = last
      if (data.length < PAGE) break
    }
    if (cursor) await db.sync_meta.put({ table, last_pulled_at: cursor })
  }
}

let running: Promise<void> | null = null

export function syncNow(): Promise<void> {
  if (running) return running
  running = (async () => {
    await refreshCounts()
    if (!isSignedIn()) {
      setStatus({ state: 'local' })
      return
    }
    if (!navigator.onLine) {
      setStatus({ state: 'offline' })
      return
    }
    setStatus({ state: 'syncing' })
    try {
      const pushedAll = await push()
      await pull()
      await refreshCounts()
      setStatus({
        state: pushedAll && status.failed.length === 0 ? 'idle' : 'error',
        lastSyncedAt: new Date().toISOString(),
        lastError: pushedAll ? null : status.lastError,
      })
    } catch (err) {
      const e = err as { message?: string }
      await refreshCounts()
      setStatus({ state: navigator.onLine ? 'error' : 'offline', lastError: e.message ?? 'Đồng bộ thất bại' })
    }
  })().finally(() => {
    running = null
  })
  return running
}

/** Re-queue a blocked item after the user has fixed or accepted it. */
export async function retryFailed(): Promise<void> {
  await db.outbox.toCollection().modify({ blocked: false, error: null })
  await syncNow()
}

/** Discard local changes that the server rejected, then reload server truth. */
export async function discardFailed(): Promise<void> {
  const failed = await db.outbox.filter((i) => i.blocked).toArray()
  await db.transaction('rw', [db.outbox, db.sync_meta], async () => {
    await db.outbox.bulkDelete(failed.map((i) => i.seq!))
    await db.sync_meta.clear() // full re-pull restores server versions of those rows
  })
  await syncNow()
}

let started = false
/** Start background sync triggers once. */
export function startSyncEngine() {
  if (started) return
  started = true
  let timer: number | undefined
  const soon = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void syncNow(), 800)
  }
  onLocalChange(soon)
  window.addEventListener('online', soon)
  window.addEventListener('offline', () => setStatus({ state: isSignedIn() ? 'offline' : 'local' }))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && soon())
  window.setInterval(() => void syncNow(), 60_000)
  void syncNow()
}

/**
 * First sign-in on this device: re-own rows created in local-only mode and queue them,
 * so nothing logged before signing in is lost.
 */
export async function adoptLocalData(uid: string): Promise<void> {
  await db.transaction('rw', [...SYNC_TABLES.map((t) => db.table(t)), db.outbox], async () => {
    for (const t of OWNED_TABLES) {
      const rows = await db.table(t).where('user_id').equals(LOCAL_USER_ID).toArray()
      for (const r of rows) {
        await db.table(t).put({ ...r, user_id: uid })
        const q = await db.outbox.where('[table+row_id]').equals([t, r.id]).first()
        if (!q) await db.outbox.add({ table: t, row_id: r.id, queued_at: new Date().toISOString(), attempts: 0, error: null, blocked: false })
      }
    }
    const localProfile = await db.profiles.get(LOCAL_USER_ID)
    if (localProfile) {
      await db.profiles.delete(LOCAL_USER_ID)
      await db.profiles.put({ ...localProfile, id: uid })
      await db.outbox.where('[table+row_id]').equals(['profiles', LOCAL_USER_ID]).delete()
      await db.outbox.add({ table: 'profiles', row_id: uid, queued_at: new Date().toISOString(), attempts: 0, error: null, blocked: false })
    }
  })
}

/** Remove all local data (used on sign-out so another account never sees it). */
export async function clearLocalData(): Promise<void> {
  await db.transaction('rw', [...SYNC_TABLES.map((t) => db.table(t)), db.outbox, db.sync_meta, db.photo_files], async () => {
    await Promise.all([...SYNC_TABLES.map((t) => db.table(t).clear()), db.outbox.clear(), db.sync_meta.clear(), db.photo_files.clear()])
  })
  await refreshCounts()
}
