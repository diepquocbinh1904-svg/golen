// Month calendar: what happened on each day (pure, easy to test).
import { addDays, localDate, weekdayIndex } from '../lib/dates'
import type { BodyLog, ISODate, ProgressPhoto, Weekday, WorkoutSession } from '../types/domain'
import type { NutritionData } from './meals'

const WEEKDAY_ORDER: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

export interface CalendarSources {
  sessions: WorkoutSession[]
  bodyLogs: BodyLog[]
  nutrition: NutritionData
  photos: ProgressPhoto[]
  trainingDays: Weekday[]
  today: ISODate
  tz: string
}

export interface DayInfo {
  date: ISODate
  inMonth: boolean
  isToday: boolean
  isFuture: boolean
  workouts: WorkoutSession[]
  scheduled: boolean
  /** Planned training day in the past with no finished workout (only from the first logged day on) */
  missed: boolean
  /** Planned rest day (not a training day) — never counted as missed */
  rest: boolean
  weighedIn: boolean
  meals: number
  waterMl: number
  photos: number
}

/** 'YYYY-MM' → the Monday-start weeks covering that month (5 or 6 rows of 7). */
export function monthGrid(month: string): ISODate[][] {
  const first = `${month}-01`
  const start = addDays(first, -weekdayIndex(first))
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  const weeks: ISODate[][] = []
  for (let d = start; d <= last; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)))
  return weeks
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + delta, 1))
  return t.toISOString().slice(0, 7)
}

export function monthTitle(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `Tháng ${m}, ${y}`
}

/** First day anything was logged; "missed" is never shown before the user started. */
export function firstActiveDay(s: Omit<CalendarSources, 'trainingDays' | 'today'>): ISODate | null {
  const stamps = [
    ...s.sessions.filter((x) => !x.deleted_at).map((x) => x.started_at),
    ...s.bodyLogs.filter((x) => !x.deleted_at).map((x) => x.recorded_at),
    ...s.nutrition.mealLogs.filter((x) => !x.deleted_at).map((x) => x.consumed_at),
  ]
  if (stamps.length === 0) return null
  return localDate(stamps.reduce((a, b) => (a < b ? a : b)), s.tz)
}

/** Index every source by local day once, then read days from it. */
export function buildDays(month: string, s: CalendarSources): DayInfo[][] {
  const by = <T>(rows: T[], at: (r: T) => string) => {
    const m = new Map<ISODate, T[]>()
    for (const r of rows) {
      const d = localDate(at(r), s.tz)
      m.set(d, [...(m.get(d) ?? []), r])
    }
    return m
  }
  const workouts = by(s.sessions.filter((x) => !x.deleted_at && x.session_status === 'completed'), (x) => x.started_at)
  const weigh = by(s.bodyLogs.filter((x) => !x.deleted_at), (x) => x.recorded_at)
  const liveItems = new Set(s.nutrition.items.filter((i) => !i.deleted_at).map((i) => i.meal_log_id))
  const meals = by(s.nutrition.mealLogs.filter((x) => !x.deleted_at && liveItems.has(x.id)), (x) => x.consumed_at)
  const water = by(s.nutrition.water.filter((x) => !x.deleted_at), (x) => x.consumed_at)
  const photos = by(s.photos.filter((x) => !x.deleted_at), (x) => x.captured_at)
  const since = firstActiveDay(s)
  const training = new Set(s.trainingDays)

  return monthGrid(month).map((week) =>
    week.map((date) => {
      const done = workouts.get(date) ?? []
      const scheduled = training.has(WEEKDAY_ORDER[weekdayIndex(date)])
      return {
        date,
        inMonth: date.startsWith(month),
        isToday: date === s.today,
        isFuture: date > s.today,
        workouts: done,
        scheduled,
        missed: scheduled && done.length === 0 && date < s.today && since != null && date >= since,
        rest: training.size > 0 && !scheduled,
        weighedIn: weigh.has(date),
        meals: new Set((meals.get(date) ?? []).map((l) => l.meal_type)).size,
        waterMl: (water.get(date) ?? []).reduce((a, w) => a + w.amount_ml, 0),
        photos: (photos.get(date) ?? []).length,
      }
    }),
  )
}

export interface MonthStats {
  workouts: number
  planned: number
  missed: number
  weighIns: number
  mealDays: number
}

/** Totals for the days of the month up to today. */
export function monthStats(weeks: DayInfo[][]): MonthStats {
  const days = weeks.flat().filter((d) => d.inMonth && !d.isFuture)
  return {
    workouts: days.reduce((a, d) => a + d.workouts.length, 0),
    planned: days.filter((d) => d.scheduled).length,
    missed: days.filter((d) => d.missed).length,
    weighIns: days.filter((d) => d.weighedIn).length,
    mealDays: days.filter((d) => d.meals > 0).length,
  }
}
