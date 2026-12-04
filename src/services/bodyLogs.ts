import { newOwnedBase, saveRow, softDelete } from '../data/repository'
import { average } from '../lib/metrics'
import { addDays, localDate } from '../lib/dates'
import type { BodyFatMethod, BodyLog, ISODate } from '../types/domain'

export const BODY_FAT_METHOD_LABEL: Record<BodyFatMethod, string> = {
  smart_scale: 'Cân thông minh',
  skinfold: 'Kẹp mỡ (skinfold)',
  dexa: 'DEXA',
  other: 'Khác',
  unknown: 'Không rõ',
}

export type BodyLogInput = Pick<BodyLog, 'recorded_at' | 'weight_kg' | 'body_fat_pct' | 'body_fat_method' | 'waist_cm' | 'chest_cm' | 'arm_cm' | 'thigh_cm' | 'hip_cm' | 'notes'>

export function validateBodyLog(i: BodyLogInput): string | null {
  const any = [i.weight_kg, i.body_fat_pct, i.waist_cm, i.chest_cm, i.arm_cm, i.thigh_cm, i.hip_cm].some((v) => v != null)
  if (!any) return 'Nhập ít nhất một chỉ số.'
  if (Number.isNaN(Date.parse(i.recorded_at))) return 'Thời gian không hợp lệ.'
  if (Date.parse(i.recorded_at) > Date.now() + 5 * 60_000) return 'Thời gian ghi không được ở tương lai.'
  if (i.body_fat_pct != null && !i.body_fat_method) return 'Chọn phương pháp đo body fat.'
  return null
}

export async function createBodyLog(input: BodyLogInput): Promise<BodyLog> {
  const row: BodyLog = { ...newOwnedBase(), custom_measurements: {}, ...input }
  await saveRow('body_logs', row)
  return row
}

export async function updateBodyLog(existing: BodyLog, input: BodyLogInput): Promise<void> {
  await saveRow('body_logs', { ...existing, ...input })
}

export const deleteBodyLog = (id: string) => softDelete('body_logs', id)

/* ---------------- Derived views (shared by dashboard + progress) ---------------- */

/** Latest weight per calendar day for the `days` days ending today. Missing days stay null. */
export function dailyWeights(logs: BodyLog[], today: ISODate, days: number, tz: string): Array<{ date: ISODate; value: number | null }> {
  const byDay = new Map<ISODate, BodyLog>()
  for (const l of logs) {
    if (l.weight_kg == null || l.deleted_at) continue
    const d = localDate(l.recorded_at, tz)
    const prev = byDay.get(d)
    if (!prev || prev.recorded_at < l.recorded_at) byDay.set(d, l)
  }
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1)
    return { date, value: byDay.get(date)?.weight_kg ?? null }
  })
}

export interface WeightSummary {
  latest: BodyLog | null
  avg7: number | null
  avgPrev7: number | null
  /** avg of last 7 days minus avg of the 7 days before (trend, not single readings) */
  change7: number | null
  daysLogged7: number
}

export function weightSummary(logs: BodyLog[], today: ISODate, tz: string): WeightSummary {
  const live = logs.filter((l) => !l.deleted_at && l.weight_kg != null).sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))
  const d14 = dailyWeights(live, today, 14, tz)
  const last7 = d14.slice(7).map((d) => d.value)
  const prev7 = d14.slice(0, 7).map((d) => d.value)
  const avg7 = average(last7)
  const avgPrev7 = average(prev7)
  return {
    latest: live[0] ?? null,
    avg7,
    avgPrev7,
    change7: avg7 != null && avgPrev7 != null ? avg7 - avgPrev7 : null,
    daysLogged7: last7.filter((v) => v != null).length,
  }
}
