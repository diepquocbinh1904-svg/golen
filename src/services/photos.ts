// Progress photos: rows sync like any table; image bytes live in IndexedDB and a private Storage bucket.
import { db } from '../data/localDb'
import { newOwnedBase, saveRow, softDelete } from '../data/repository'
import { PHOTO_BUCKET } from '../data/sync'
import { supabase } from '../integrations/supabase'
import { localDate } from '../lib/dates'
import type { ISODate, PhotoCategory, ProgressPhoto } from '../types/domain'

export const PHOTO_CATEGORIES: Array<{ value: PhotoCategory; label: string }> = [
  { value: 'front', label: 'Trước' },
  { value: 'side', label: 'Nghiêng' },
  { value: 'back', label: 'Sau' },
  { value: 'other', label: 'Khác' },
]
export const PHOTO_CATEGORY_LABEL = Object.fromEntries(PHOTO_CATEGORIES.map((c) => [c.value, c.label])) as Record<PhotoCategory, string>

/* ---------------- Pure ---------------- */

/** Fit inside max×max keeping the aspect ratio; never upscale. */
export function fitSize(w: number, h: number, max: number): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h))
  return { width: Math.round(w * k), height: Math.round(h * k) }
}

export function livePhotos(photos: ProgressPhoto[]): ProgressPhoto[] {
  return photos.filter((p) => !p.deleted_at).sort((a, b) => b.captured_at.localeCompare(a.captured_at))
}

/** Newest first, grouped by local day. */
export function groupByDay(photos: ProgressPhoto[], tz: string): Array<{ date: ISODate; photos: ProgressPhoto[] }> {
  const groups = new Map<ISODate, ProgressPhoto[]>()
  for (const p of livePhotos(photos)) {
    const d = localDate(p.captured_at, tz)
    groups.set(d, [...(groups.get(d) ?? []), p])
  }
  return [...groups].map(([date, photos]) => ({ date, photos }))
}

/** Oldest and newest photo of one pose, for a before/after view. null until there are two. */
export function comparePair(photos: ProgressPhoto[], category: PhotoCategory): { before: ProgressPhoto; after: ProgressPhoto } | null {
  const list = livePhotos(photos).filter((p) => (p.photo_category ?? 'other') === category)
  if (list.length < 2) return null
  return { before: list[list.length - 1], after: list[0] }
}

/* ---------------- Image handling ---------------- */

/** Shrink to ≤1440 px JPEG (~200–400 KB) so photos stay light on the phone and in Storage. */
export async function compressImage(file: Blob, max = 1440, quality = 0.82): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const { width, height } = fitSize(bmp.width, bmp.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, width, height)
  bmp.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không đọc được ảnh.'))), 'image/jpeg', quality))
}

/** Local copy first; otherwise download from the private bucket and cache it. */
export async function loadPhotoBlob(p: ProgressPhoto): Promise<Blob | null> {
  const local = await db.photo_files.get(p.id)
  if (local) return local.blob
  if (!supabase || p.storage_path.startsWith('pending/')) return null
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).download(p.storage_path)
  if (error || !data) return null
  await db.photo_files.put({ id: p.id, blob: data, uploaded: true })
  return data
}

/* ---------------- Writes ---------------- */

export async function addPhoto(input: { file: Blob; category: PhotoCategory; capturedAt: string; goalPhaseId: string | null; notes: string | null }): Promise<ProgressPhoto> {
  const blob = await compressImage(input.file)
  const base = newOwnedBase()
  const row: ProgressPhoto = {
    ...base,
    goal_phase_id: input.goalPhaseId,
    storage_path: `pending/${base.id}.jpg`,
    captured_at: input.capturedAt,
    photo_category: input.category,
    notes: input.notes?.trim() || null,
  }
  await db.photo_files.put({ id: row.id, blob, uploaded: false })
  await saveRow('progress_photos', row)
  return row
}

export const deletePhoto = (p: ProgressPhoto) => softDelete('progress_photos', p.id)
