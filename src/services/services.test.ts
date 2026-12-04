import { describe, expect, it, vi } from 'vitest'
import { goal, log, logsOn, target } from '../test/fixtures'
import { currentStreak, goalDirection, longestStreak, milestones, weighInDays } from './achievements'
import { dailyWeights, validateBodyLog, weightSummary, type BodyLogInput } from './bodyLogs'
import { targetOn, validateGoal, validateTargets, type GoalInput } from './goals'

const TZ = 'Asia/Ho_Chi_Minh'
const TODAY = '2026-12-04'

describe('bodyLogs', () => {
  const input = (x: Partial<BodyLogInput>): BodyLogInput => ({
    recorded_at: '2026-12-04T00:00:00Z',
    weight_kg: null,
    body_fat_pct: null,
    body_fat_method: null,
    waist_cm: null,
    chest_cm: null,
    arm_cm: null,
    thigh_cm: null,
    hip_cm: null,
    notes: null,
    ...x,
  })

  it('validateBodyLog', () => {
    vi.useFakeTimers({ now: new Date('2026-12-04T01:00:00Z') })
    expect(validateBodyLog(input({}))).toBe('Nhập ít nhất một chỉ số.')
    expect(validateBodyLog(input({ weight_kg: 70 }))).toBeNull()
    expect(validateBodyLog(input({ weight_kg: 70, recorded_at: 'nope' }))).toBe('Thời gian không hợp lệ.')
    expect(validateBodyLog(input({ weight_kg: 70, recorded_at: '2026-12-04T02:00:00Z' }))).toBe('Thời gian ghi không được ở tương lai.')
    expect(validateBodyLog(input({ body_fat_pct: 18 }))).toBe('Chọn phương pháp đo body fat.')
    expect(validateBodyLog(input({ body_fat_pct: 18, body_fat_method: 'smart_scale' }))).toBeNull()
    vi.useRealTimers()
  })

  it('dailyWeights keeps the latest reading per local day and leaves gaps null', () => {
    const logs = [log('2026-12-03T23:00:00Z', 71), log('2026-12-04T05:00:00Z', 70.4), log('2026-12-02T01:00:00Z', 72)]
    // 23:00Z Dec 3 is 06:00 Dec 4 in Vietnam; 05:00Z (12:00 local) is later the same day
    expect(dailyWeights(logs, TODAY, 3, TZ)).toEqual([
      { date: '2026-12-02', value: 72 },
      { date: '2026-12-03', value: null },
      { date: '2026-12-04', value: 70.4 },
    ])
  })

  it('dailyWeights ignores deleted logs', () => {
    const logs = [log('2026-12-04T01:00:00Z', 70, { deleted_at: '2026-12-04T02:00:00Z' })]
    expect(dailyWeights(logs, TODAY, 1, TZ)[0].value).toBeNull()
  })

  it('weightSummary compares 7-day averages', () => {
    const logs = [
      ...['2026-11-21', '2026-11-23', '2026-11-25'].map((d) => log(`${d}T01:00:00Z`, 72)),
      ...['2026-11-28', '2026-12-01', '2026-12-04'].map((d) => log(`${d}T01:00:00Z`, 71)),
    ]
    const s = weightSummary(logs, TODAY, TZ)
    expect(s.avg7).toBe(71)
    expect(s.avgPrev7).toBe(72)
    expect(s.change7).toBe(-1)
    expect(s.daysLogged7).toBe(3)
    expect(s.latest?.recorded_at).toBe('2026-12-04T01:00:00Z')
  })

  it('weightSummary with no data', () => {
    expect(weightSummary([], TODAY, TZ)).toEqual({ latest: null, avg7: null, avgPrev7: null, change7: null, daysLogged7: 0 })
  })
})

describe('goals', () => {
  const g = (x: Partial<GoalInput>): GoalInput => ({
    name: 'Cut',
    goal_type: 'cutting',
    start_date: '2026-12-01',
    end_date: null,
    starting_weight_kg: null,
    target_weight_kg: null,
    target_body_fat_pct: null,
    training_frequency: null,
    notes: null,
    ...x,
  })

  it('validateGoal', () => {
    expect(validateGoal(g({}))).toEqual({})
    expect(validateGoal(g({ name: '  ' })).name).toBe('Đặt tên cho giai đoạn.')
    expect(validateGoal(g({ start_date: '2026-13-01' })).start_date).toBe('Ngày bắt đầu không hợp lệ.')
    expect(validateGoal(g({ end_date: '2026-11-30' })).end_date).toBe('Ngày kết thúc phải sau ngày bắt đầu.')
  })

  it('targetOn picks the target covering the date', () => {
    const old = target('2026-11-01', '2026-11-30', { calorie_target: 2200 })
    const now = target('2026-12-01', null, { calorie_target: 2000 })
    expect(targetOn([old, now], '2026-11-15')?.calorie_target).toBe(2200)
    expect(targetOn([old, now], '2026-12-04')?.calorie_target).toBe(2000)
    expect(targetOn([old, now], '2026-10-01')).toBeNull()
    expect(targetOn([{ ...now, deleted_at: '2026-12-02T00:00:00Z' }], '2026-12-04')).toBeNull()
  })

  it('validateTargets checks ranges and macro/calorie consistency', () => {
    expect(validateTargets({ calorie_target: 2000, protein_target_g: 150, carbs_target_g: 200, fat_target_g: 67 })).toEqual({})
    expect(validateTargets({ calorie_target: 0, protein_target_g: 150, carbs_target_g: 200, fat_target_g: 67 }).calorie_target).toBeDefined()
    expect(validateTargets({ calorie_target: 2000, protein_target_g: -1, carbs_target_g: 200, fat_target_g: 67 }).protein_target_g).toBeDefined()
    expect(validateTargets({ calorie_target: 3000, protein_target_g: 150, carbs_target_g: 200, fat_target_g: 67 }).calorie_target).toMatch(/lệch hơn 15%/)
  })
})

describe('achievements', () => {
  const days = (list: string[]) => new Set(list)

  it('weighInDays only counts weight entries, by local day', () => {
    const logs = [log('2026-12-03T20:00:00Z', 70), log('2026-12-02T01:00:00Z', null, { waist_cm: 80 })]
    expect([...weighInDays(logs, TZ)]).toEqual(['2026-12-04'])
  })

  it('currentStreak survives until today is logged', () => {
    expect(currentStreak(days(['2026-12-02', '2026-12-03', '2026-12-04']), TODAY)).toBe(3)
    expect(currentStreak(days(['2026-12-02', '2026-12-03']), TODAY)).toBe(2)
    expect(currentStreak(days(['2026-12-01', '2026-12-02']), TODAY)).toBe(0)
    expect(currentStreak(days([]), TODAY)).toBe(0)
  })

  it('longestStreak finds the longest run', () => {
    expect(longestStreak(days(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-10', '2026-11-11']))).toBe(3)
    expect(longestStreak(days([]))).toBe(0)
  })

  it('goalDirection prefers the weights, falls back to goal type', () => {
    expect(goalDirection(goal({ starting_weight_kg: 80, target_weight_kg: 74 }))).toBe(-1)
    expect(goalDirection(goal({ starting_weight_kg: 60, target_weight_kg: 66 }))).toBe(1)
    expect(goalDirection(goal({ starting_weight_kg: null, target_weight_kg: null, goal_type: 'bulking' }))).toBe(1)
    expect(goalDirection(goal({ starting_weight_kg: null, target_weight_kg: null, goal_type: 'maintenance' }))).toBe(0)
    expect(goalDirection(null)).toBe(0)
  })

  it('milestones are only earned from recorded data', () => {
    const none = milestones([], null, TODAY, TZ)
    expect(none.map((m) => m.id)).toEqual(['first', 'streak3', 'streak7', 'days30'])
    expect(none.every((m) => !m.earned)).toBe(true)

    const three = milestones(logsOn(['2026-12-02', '2026-12-03', '2026-12-04']), null, TODAY, TZ)
    const byId = Object.fromEntries(three.map((m) => [m.id, m]))
    expect(byId.first.earned).toBe(true)
    expect(byId.streak3.earned).toBe(true)
    expect(byId.streak7.earned).toBe(false)
    expect(byId.streak7.progress).toEqual({ value: 3, target: 7, unit: 'ngày' })
  })

  it('weight milestones follow the goal direction', () => {
    const recent = ['2026-11-28', '2026-11-30', '2026-12-02', '2026-12-04']
    const cut = goal({ starting_weight_kg: 80, target_weight_kg: 74 })
    const atHalf = Object.fromEntries(milestones(logsOn(recent, 77), cut, TODAY, TZ).map((m) => [m.id, m]))
    expect(atHalf.kg1.earned).toBe(true)
    expect(atHalf.half.earned).toBe(true)

    const wrongWay = Object.fromEntries(milestones(logsOn(recent, 81), cut, TODAY, TZ).map((m) => [m.id, m]))
    expect(wrongWay.kg1.earned).toBe(false)
    expect(wrongWay.kg1.progress?.value).toBe(0)
    expect(wrongWay.half.earned).toBe(false)
  })
})

describe('onboarding', async () => {
  const { goalFromWeights, shouldOnboard } = await import('./onboarding')
  const { defaultProfile } = await import('./profile')
  const fresh = { profile: defaultProfile('u1'), logs: [], goals: [], synced: true, dismissed: false }

  it('shows only to a brand-new, synced, not-dismissed user', () => {
    expect(shouldOnboard(fresh)).toBe(true)
    expect(shouldOnboard({ ...fresh, dismissed: true })).toBe(false)
    expect(shouldOnboard({ ...fresh, synced: false })).toBe(false)
    expect(shouldOnboard({ ...fresh, logs: undefined })).toBe(false)
    expect(shouldOnboard({ ...fresh, profile: { ...fresh.profile, display_name: 'Bình' } })).toBe(false)
    expect(shouldOnboard({ ...fresh, logs: logsOn(['2026-12-01']) })).toBe(false)
    expect(shouldOnboard({ ...fresh, goals: [goal()] })).toBe(false)
  })

  it('goalFromWeights picks the direction', () => {
    expect(goalFromWeights(80, 74).goal_type).toBe('cutting')
    expect(goalFromWeights(60, 66).goal_type).toBe('bulking')
    expect(goalFromWeights(70, 70.2).goal_type).toBe('maintenance')
    expect(goalFromWeights(null, 70).goal_type).toBe('maintenance')
  })
})
