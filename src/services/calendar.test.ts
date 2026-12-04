import { describe, expect, it } from 'vitest'
import { logsOn } from '../test/fixtures'
import type { ProgressPhoto, WorkoutSession } from '../types/domain'
import { buildDays, monthGrid, monthStats, shiftMonth, type CalendarSources } from './calendar'
import { comparePair, fitSize, groupByDay } from './photos'

const TZ = 'Asia/Ho_Chi_Minh'
let n = 0
const base = () => ({ id: `c${++n}`, user_id: 'u1', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', deleted_at: null as string | null })
const session = (started_at: string, session_status: WorkoutSession['session_status'] = 'completed'): WorkoutSession => ({
  ...base(), workout_plan_id: null, goal_phase_id: null, started_at, finished_at: started_at, session_status, notes: null,
})
const photo = (captured_at: string, photo_category: ProgressPhoto['photo_category'] = 'front', x: Partial<ProgressPhoto> = {}): ProgressPhoto => ({
  ...base(), goal_phase_id: null, storage_path: 'pending/x.jpg', captured_at, photo_category, notes: null, ...x,
})
const src = (x: Partial<CalendarSources> = {}): CalendarSources => ({
  sessions: [], bodyLogs: [], nutrition: { mealLogs: [], items: [], water: [] }, photos: [], trainingDays: ['mon', 'wed', 'fri'], today: '2026-12-10', tz: TZ, ...x,
})
const day = (weeks: ReturnType<typeof buildDays>, date: string) => weeks.flat().find((d) => d.date === date)!

describe('month grid', () => {
  it('starts on Monday and covers the whole month', () => {
    const g = monthGrid('2026-12') // 1 Dec 2026 is a Tuesday
    expect(g[0][0]).toBe('2026-11-30')
    expect(g.flat()).toContain('2026-12-31')
    expect(g.every((w) => w.length === 7)).toBe(true)
  })
  it('shifts across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })
})

describe('calendar days', () => {
  it('marks workouts, missed planned days and rest days', () => {
    const weeks = buildDays('2026-12', src({
      sessions: [session('2026-12-02T10:00:00Z'), session('2026-12-04T10:00:00Z', 'cancelled')],
      bodyLogs: logsOn(['2026-12-01']),
    }))
    expect(day(weeks, '2026-12-02').workouts).toHaveLength(1) // Wed, done
    expect(day(weeks, '2026-12-04').missed).toBe(true) // Fri, only a cancelled session
    expect(day(weeks, '2026-12-03').rest).toBe(true) // Thu is not a training day
    expect(day(weeks, '2026-12-03').missed).toBe(false)
    expect(day(weeks, '2026-12-01').weighedIn).toBe(true)
    expect(day(weeks, '2026-11-30').missed).toBe(false) // before the first logged day
    expect(day(weeks, '2026-12-14').missed).toBe(false) // future
  })

  it('uses the local day (late evening UTC is the next day in Vietnam)', () => {
    const weeks = buildDays('2026-12', src({ sessions: [session('2026-12-06T18:00:00Z')] }))
    expect(day(weeks, '2026-12-07').workouts).toHaveLength(1)
  })

  it('counts month stats up to today only', () => {
    const weeks = buildDays('2026-12', src({ sessions: [session('2026-12-02T10:00:00Z')], bodyLogs: logsOn(['2026-12-01', '2026-12-02']) }))
    const s = monthStats(weeks)
    expect(s.workouts).toBe(1)
    expect(s.weighIns).toBe(2)
    expect(s.planned).toBe(4) // 2, 4, 7, 9 Dec
    expect(s.missed).toBe(3)
  })
})

describe('progress photos', () => {
  it('fits inside the box without upscaling', () => {
    expect(fitSize(4032, 3024, 1440)).toEqual({ width: 1440, height: 1080 })
    expect(fitSize(800, 600, 1440)).toEqual({ width: 800, height: 600 })
  })
  it('groups by local day and finds a before/after pair', () => {
    const a = photo('2026-11-01T01:00:00Z')
    const b = photo('2026-12-01T01:00:00Z')
    const c = photo('2026-12-01T02:00:00Z', 'side')
    const gone = photo('2026-12-05T01:00:00Z', 'front', { deleted_at: '2026-12-06T00:00:00Z' })
    expect(groupByDay([a, b, c, gone], TZ).map((g) => [g.date, g.photos.length])).toEqual([['2026-12-01', 2], ['2026-11-01', 1]])
    expect(comparePair([a, b, c, gone], 'front')).toEqual({ before: a, after: b })
    expect(comparePair([a, b, c], 'side')).toBeNull()
  })
})
