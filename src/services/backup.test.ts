import { describe, expect, it } from 'vitest'
import { goal, log, target } from '../test/fixtures'
import { LOCAL_USER_ID } from '../data/repository'
import { defaultProfile } from './profile'
import { buildBackup, parseBackup, planRestore, type Backup } from './backup'

const sample = (owner = 'u1'): Backup => {
  const g = goal({ id: 'g1', updated_at: '2026-12-01T00:00:00Z' })
  return buildBackup(owner, {
    profiles: [{ ...defaultProfile(owner), height_cm: 175, updated_at: '2026-12-01T00:00:00Z' }],
    goal_phases: [g],
    nutrition_goals: [target('2026-12-01', null, { id: 't1', goal_phase_id: 'g1', updated_at: '2026-12-01T00:00:00Z' })],
    body_logs: [log('2026-12-03T00:00:00Z', 70, { id: 'b1', updated_at: '2026-12-03T00:00:00Z' })],
    exercises: [],
    workout_sessions: [],
    exercise_logs: [],
    set_logs: [],
    food_database: [],
    meal_logs: [],
    meal_items: [],
    water_logs: [],
  })
}

describe('parseBackup', () => {
  it('round-trips a built backup', () => {
    const b = sample()
    expect(parseBackup(JSON.stringify(b))).toEqual(b)
  })

  it('rejects files that are not Golen backups', () => {
    expect(() => parseBackup('not json')).toThrow('File không phải JSON hợp lệ.')
    expect(() => parseBackup('{"app":"other"}')).toThrow('Đây không phải file sao lưu của Golen.')
    expect(() => parseBackup(JSON.stringify({ ...sample(), version: 3 }))).toThrow(/phiên bản khác/)
    const broken = sample()
    ;(broken.tables.body_logs as unknown[]).push({ weight_kg: 70 })
    expect(() => parseBackup(JSON.stringify(broken))).toThrow('File sao lưu có dòng dữ liệu bị hỏng.')
  })
})

it('version-1 files (no workout tables) still load', () => {
  const v1 = JSON.parse(JSON.stringify(sample())) as Record<string, unknown> & { tables: Record<string, unknown> }
  v1.version = 1
  for (const t of ['exercises', 'workout_sessions', 'exercise_logs', 'set_logs', 'food_database', 'meal_logs', 'meal_items', 'water_logs']) delete v1.tables[t]
  expect(parseBackup(JSON.stringify(v1)).tables.set_logs).toEqual([])
})

describe('planRestore', () => {
  const none = () => undefined

  it('adds everything into an empty device, owned by the current account', () => {
    const p = planRestore(sample('u1'), 'u1', none)
    expect(p).toMatchObject({ added: 4, updated: 0, skipped: 0 })
    expect(p.changes.map((c) => c.table)).toEqual(['profiles', 'goal_phases', 'nutrition_goals', 'body_logs'])
    expect(p.changes[0].row.id).toBe('u1')
    expect(p.changes.slice(1).every((c) => 'user_id' in c.row && c.row.user_id === 'u1')).toBe(true)
  })

  it('never overwrites a newer local row', () => {
    const local = (t: string, id: string) => (t === 'body_logs' && id === 'b1' ? '2026-12-04T00:00:00Z' : t === 'goal_phases' ? '2026-11-01T00:00:00Z' : undefined)
    const p = planRestore(sample('u1'), 'u1', local)
    expect(p).toMatchObject({ added: 2, updated: 1, skipped: 1 })
    expect(p.changes.find((c) => c.table === 'body_logs')).toBeUndefined()
  })

  it('local (not signed in) backups keep their ids', () => {
    const p = planRestore(sample(LOCAL_USER_ID), 'u2', none)
    expect(p.changes.find((c) => c.table === 'body_logs')?.row.id).toBe('b1')
  })

  it("another account's backup gets fresh ids and keeps the goal link", () => {
    let n = 0
    const p = planRestore(sample('u1'), 'u2', none, () => `new-${++n}`)
    const g = p.changes.find((c) => c.table === 'goal_phases')!.row
    const t = p.changes.find((c) => c.table === 'nutrition_goals')!.row as { id: string; goal_phase_id: string; user_id: string }
    expect(g.id).toMatch(/^new-/)
    expect(t.id).toMatch(/^new-/)
    expect(t.goal_phase_id).toBe(g.id)
    expect(t.user_id).toBe('u2')
  })
})
