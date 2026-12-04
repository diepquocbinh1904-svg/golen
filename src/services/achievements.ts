import { addDays, localDate } from '../lib/dates'
import { goalProgress } from '../lib/metrics'
import type { BodyLog, GoalPhase, ISODate } from '../types/domain'
import { weightSummary } from './bodyLogs'

/** Local days (YYYY-MM-DD) that have at least one weight entry. */
export function weighInDays(logs: BodyLog[], tz: string): Set<ISODate> {
  return new Set(logs.filter((l) => l.weight_kg != null).map((l) => localDate(l.recorded_at, tz)))
}

/** Consecutive weigh-in days ending today (or yesterday, so the streak survives until you log today). */
export function currentStreak(days: Set<ISODate>, today: ISODate): number {
  let n = 0
  for (let d = days.has(today) ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) n++
  return n
}

export function longestStreak(days: Set<ISODate>): number {
  let best = 0
  for (const d of days) {
    if (days.has(addDays(d, -1))) continue // only start counting at the first day of a run
    let n = 1
    while (days.has(addDays(d, n))) n++
    best = Math.max(best, n)
  }
  return best
}

/** Which way the weight should move for this goal: -1 down, +1 up, 0 unknown/maintain. */
export function goalDirection(goal: GoalPhase | null): -1 | 0 | 1 {
  if (!goal) return 0
  if (goal.starting_weight_kg != null && goal.target_weight_kg != null && goal.target_weight_kg !== goal.starting_weight_kg) {
    return goal.target_weight_kg < goal.starting_weight_kg ? -1 : 1
  }
  if (goal.goal_type === 'cutting') return -1
  if (goal.goal_type === 'bulking') return 1
  return 0
}

export type MilestoneIcon = 'scale' | 'flame' | 'trophy' | 'target' | 'calendar'

export interface Milestone {
  id: string
  title: string
  /** What it takes, shown under the title */
  detail: string
  icon: MilestoneIcon
  earned: boolean
  /** For locked milestones: how far along (e.g. 2 of 7) */
  progress?: { value: number; target: number; unit: string }
}

/** Milestones derived only from recorded data — nothing is awarded without a matching record. */
export function milestones(logs: BodyLog[], goal: GoalPhase | null, today: ISODate, tz: string): Milestone[] {
  const days = weighInDays(logs, tz)
  const total = days.size
  const best = longestStreak(days)
  const streakGoal = (id: string, n: number, icon: MilestoneIcon): Milestone => ({
    id,
    title: `Chuỗi ${n} ngày`,
    detail: `Ghi cân ${n} ngày liên tiếp`,
    icon,
    earned: best >= n,
    progress: { value: Math.min(currentStreak(days, today), n), target: n, unit: 'ngày' },
  })

  const list: Milestone[] = [
    { id: 'first', title: 'Bước đầu tiên', detail: 'Ghi lần cân đầu tiên', icon: 'scale', earned: total >= 1 },
    streakGoal('streak3', 3, 'flame'),
    streakGoal('streak7', 7, 'flame'),
    { id: 'days30', title: '30 ngày dữ liệu', detail: 'Ghi cân đủ 30 ngày', icon: 'calendar', earned: total >= 30, progress: { value: Math.min(total, 30), target: 30, unit: 'ngày' } },
  ]

  if (goal && goal.starting_weight_kg != null && goal.target_weight_kg != null) {
    const s = weightSummary(logs, today, tz)
    const current = s.avg7 ?? s.latest?.weight_kg ?? null
    const p = goalProgress(goal.starting_weight_kg, current, goal.target_weight_kg)
    const moved = current == null ? 0 : (current - goal.starting_weight_kg) * goalDirection(goal)
    list.push(
      {
        id: 'kg1',
        title: '1 kg đầu tiên',
        detail: 'Đi được 1 kg theo hướng mục tiêu (TB 7 ngày)',
        icon: 'target',
        earned: moved >= 1,
        progress: { value: Math.max(0, Math.round(moved * 10) / 10), target: 1, unit: 'kg' },
      },
      {
        id: 'half',
        title: 'Nửa chặng đường',
        detail: 'Đạt 50% mục tiêu cân nặng',
        icon: 'trophy',
        earned: p != null && p >= 0.5,
        progress: { value: Math.max(0, Math.round((p ?? 0) * 100)), target: 50, unit: '%' },
      },
    )
  }
  return list
}
