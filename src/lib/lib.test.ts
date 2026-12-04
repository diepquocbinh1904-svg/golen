import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, fromDateTimeLocalValue, isValidIsoDate, localDate, toDateTimeLocalValue, weekdayIndex } from './dates'
import { average, clampPct, completionRate, goalProgress, ratio } from './metrics'
import { activityFactor, ageOn, suggestTargets } from './nutrition'
import { validateTargets } from '../services/goals'

describe('metrics', () => {
  it('ratio needs a positive target', () => {
    expect(ratio(50, 100)).toBe(0.5)
    expect(ratio(50, 0)).toBeNull()
    expect(ratio(50, null)).toBeNull()
    expect(ratio(-5, 10)).toBe(0)
  })

  it('clampPct stays within 0..100', () => {
    expect(clampPct(0.42)).toBeCloseTo(42)
    expect(clampPct(1.7)).toBe(100)
    expect(clampPct(-1)).toBe(0)
    expect(clampPct(null)).toBe(0)
    expect(clampPct(Number.NaN)).toBe(0)
  })

  it('goalProgress works for loss and gain', () => {
    expect(goalProgress(80, 77, 74)).toBeCloseTo(0.5)
    expect(goalProgress(60, 63, 66)).toBeCloseTo(0.5)
    expect(goalProgress(80, 82, 74)).toBeLessThan(0) // moved the wrong way
    expect(goalProgress(80, 77, 80)).toBeNull()
    expect(goalProgress(null, 77, 74)).toBeNull()
  })

  it('average skips missing values instead of filling them', () => {
    expect(average([70, null, 72])).toBe(71)
    expect(average([null, null])).toBeNull()
    expect(average([])).toBeNull()
  })

  it('completionRate', () => {
    expect(completionRate(3, 4)).toBe(0.75)
    expect(completionRate(1, 0)).toBeNull()
  })
})

describe('dates', () => {
  it('localDate uses the user timezone', () => {
    // 20:00 UTC on Dec 3 is already Dec 4 in Vietnam (UTC+7)
    expect(localDate('2026-12-03T20:00:00Z', 'Asia/Ho_Chi_Minh')).toBe('2026-12-04')
    expect(localDate('2026-12-03T20:00:00Z', 'UTC')).toBe('2026-12-03')
  })

  it('addDays crosses months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-12-01', '2026-12-04')).toBe(3)
  })

  it('weekdayIndex is Monday = 0', () => {
    expect(weekdayIndex('2026-11-30')).toBe(0) // Monday
    expect(weekdayIndex('2026-12-06')).toBe(6) // Sunday
  })

  it('isValidIsoDate rejects impossible dates', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true)
    expect(isValidIsoDate('2026-02-30')).toBe(false)
    expect(isValidIsoDate('04/12/2026')).toBe(false)
  })

  it('datetime-local round-trips in the user timezone', () => {
    const tz = 'Asia/Ho_Chi_Minh'
    const local = toDateTimeLocalValue('2026-12-04T00:30:00Z', tz)
    expect(local).toBe('2026-12-04T07:30')
    expect(new Date(fromDateTimeLocalValue(local, tz)!).toISOString()).toBe('2026-12-04T00:30:00.000Z')
  })
})

describe('nutrition suggestion', () => {
  it('ageOn counts whole years', () => {
    expect(ageOn('2000-12-05', '2026-12-04')).toBe(25)
    expect(ageOn('2000-12-04', '2026-12-04')).toBe(26)
    expect(ageOn(null, '2026-12-04')).toBeNull()
    expect(ageOn('bad', '2026-12-04')).toBeNull()
  })

  it('activity factor grows with training days', () => {
    expect(activityFactor(0)).toBe(1.2)
    expect(activityFactor(3)).toBe(1.375)
    expect(activityFactor(5)).toBe(1.55)
    expect(activityFactor(7)).toBe(1.725)
  })

  it('Mifflin-St Jeor BMR and TDEE', () => {
    const s = suggestTargets({ sex: 'male', weightKg: 80, heightCm: 175, ageYears: 30, trainingDays: 4, goalType: 'maintenance' })!
    expect(s.bmr).toBe(1749) // 800 + 1093.75 - 150 + 5
    expect(s.tdee).toBe(Math.round(1748.75 * 1.55))
    expect(s.calorie_target).toBe(2710)
  })

  it('cutting eats less and more protein than bulking', () => {
    const base = { sex: 'female' as const, weightKg: 60, heightCm: 162, ageYears: 28, trainingDays: 3 }
    const cut = suggestTargets({ ...base, goalType: 'cutting' })!
    const bulk = suggestTargets({ ...base, goalType: 'bulking' })!
    expect(cut.calorie_target).toBeLessThan(bulk.calorie_target)
    expect(cut.protein_target_g).toBeGreaterThan(bulk.protein_target_g)
  })

  it('suggested macros always pass the target validator', () => {
    for (const goalType of ['cutting', 'recomposition', 'maintenance', 'bulking'] as const) {
      for (const sex of ['male', 'female'] as const) {
        const s = suggestTargets({ sex, weightKg: 70, heightCm: 170, ageYears: 25, trainingDays: 4, goalType })!
        expect(validateTargets(s)).toEqual({})
      }
    }
  })

  it('refuses out-of-range input', () => {
    expect(suggestTargets({ sex: 'male', weightKg: 0, heightCm: 175, ageYears: 30, trainingDays: 4, goalType: 'cutting' })).toBeNull()
    expect(suggestTargets({ sex: 'male', weightKg: 80, heightCm: 175, ageYears: 8, trainingDays: 4, goalType: 'cutting' })).toBeNull()
  })
})
