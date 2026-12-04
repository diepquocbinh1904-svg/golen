import { db } from '../data/localDb'
import { getCurrentUserId, newOwnedBase, saveChanges, type Change } from '../data/repository'
import { addDays, isValidIsoDate } from '../lib/dates'
import type { GoalPhase, GoalType, ISODate, NutritionGoal } from '../types/domain'

export const GOAL_TYPE_LABEL: Record<GoalType, string> = {
  recomposition: 'Recomp (giảm mỡ, tăng cơ)',
  bulking: 'Tăng cân / tăng cơ',
  cutting: 'Giảm mỡ',
  maintenance: 'Duy trì',
  custom: 'Tuỳ chỉnh',
}

export const GOAL_STATUS_LABEL: Record<GoalPhase['status'], string> = {
  planned: 'Dự kiến',
  active: 'Đang hoạt động',
  completed: 'Đã hoàn thành',
  archived: 'Lưu trữ',
}

export type GoalInput = Pick<
  GoalPhase,
  'name' | 'goal_type' | 'start_date' | 'end_date' | 'starting_weight_kg' | 'target_weight_kg' | 'target_body_fat_pct' | 'training_frequency' | 'notes'
>

export function validateGoal(g: GoalInput): Partial<Record<keyof GoalInput, string>> {
  const e: Partial<Record<keyof GoalInput, string>> = {}
  if (!g.name.trim()) e.name = 'Đặt tên cho giai đoạn.'
  if (!isValidIsoDate(g.start_date)) e.start_date = 'Ngày bắt đầu không hợp lệ.'
  if (g.end_date && !isValidIsoDate(g.end_date)) e.end_date = 'Ngày kết thúc không hợp lệ.'
  else if (g.end_date && g.end_date < g.start_date) e.end_date = 'Ngày kết thúc phải sau ngày bắt đầu.'
  return e
}

export async function listGoals(): Promise<GoalPhase[]> {
  const uid = getCurrentUserId()
  return (await db.goal_phases.where('user_id').equals(uid).toArray()).filter((g) => !g.deleted_at)
}

/** Changes that deactivate the current active goal (kept as history, never overwritten). */
async function closeActiveChanges(today: ISODate, exceptId?: string): Promise<Change[]> {
  const active = (await listGoals()).filter((g) => g.status === 'active' && g.id !== exceptId)
  return active.map((g) => {
    const end = g.end_date ?? (addDays(today, -1) >= g.start_date ? addDays(today, -1) : g.start_date)
    return { table: 'goal_phases', row: { ...g, status: 'completed', end_date: end } } as Change
  })
}

export async function createGoal(input: GoalInput, opts: { activate: boolean; today: ISODate }): Promise<GoalPhase> {
  const goal: GoalPhase = {
    ...newOwnedBase(),
    ...input,
    name: input.name.trim(),
    status: opts.activate ? 'active' : 'planned',
  }
  // previous active goal is closed first so "one active goal" holds at every step (also on the server)
  const changes = opts.activate ? await closeActiveChanges(opts.today) : []
  await saveChanges([...changes, { table: 'goal_phases', row: goal }])
  return goal
}

export async function updateGoal(goal: GoalPhase, input: GoalInput): Promise<void> {
  await saveChanges([{ table: 'goal_phases', row: { ...goal, ...input, name: input.name.trim() } }])
}

export async function activateGoal(goal: GoalPhase, today: ISODate): Promise<void> {
  const changes = await closeActiveChanges(today, goal.id)
  await saveChanges([...changes, { table: 'goal_phases', row: { ...goal, status: 'active', end_date: null } }])
}

export async function setGoalStatus(goal: GoalPhase, status: 'completed' | 'archived', today: ISODate): Promise<void> {
  await saveChanges([{ table: 'goal_phases', row: { ...goal, status, end_date: goal.end_date ?? (today >= goal.start_date ? today : goal.start_date) } }])
}

/* ---------------- Nutrition targets (versioned) ---------------- */

export type TargetInput = Pick<NutritionGoal, 'calorie_target' | 'protein_target_g' | 'carbs_target_g' | 'fat_target_g'>

/** Target effective on a given date, or null. */
export function targetOn(targets: NutritionGoal[], date: ISODate): NutritionGoal | null {
  return (
    targets
      .filter((t) => !t.deleted_at && t.effective_from <= date && (t.effective_to == null || t.effective_to >= date))
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0] ?? null
  )
}

/**
 * New targets start `from` (normally today). The previous open target is closed the day before,
 * so old days keep the targets that applied to them. Same-day edits correct the row in place.
 */
export async function setNutritionTarget(goalPhaseId: string | null, input: TargetInput, from: ISODate): Promise<void> {
  const uid = getCurrentUserId()
  const all = (await db.nutrition_goals.where('user_id').equals(uid).toArray()).filter((t) => !t.deleted_at)
  const current = targetOn(all, from)
  const changes: Change[] = []

  if (current && current.effective_from === from) {
    changes.push({ table: 'nutrition_goals', row: { ...current, ...input, goal_phase_id: goalPhaseId } })
  } else {
    if (current) changes.push({ table: 'nutrition_goals', row: { ...current, effective_to: addDays(from, -1) } })
    // a later target already scheduled? end the new one the day before it
    const next = all.filter((t) => t.effective_from > from).sort((a, b) => a.effective_from.localeCompare(b.effective_from))[0]
    changes.push({
      table: 'nutrition_goals',
      row: { ...newOwnedBase(), goal_phase_id: goalPhaseId, effective_from: from, effective_to: next ? addDays(next.effective_from, -1) : null, ...input },
    })
  }
  await saveChanges(changes)
}

export function validateTargets(raw: Record<keyof TargetInput, number | null>): Partial<Record<keyof TargetInput, string>> {
  const e: Partial<Record<keyof TargetInput, string>> = {}
  if (raw.calorie_target == null || raw.calorie_target <= 0 || raw.calorie_target >= 10000) e.calorie_target = 'Calo mục tiêu từ 1 đến 9999.'
  for (const k of ['protein_target_g', 'carbs_target_g', 'fat_target_g'] as const) {
    if (raw[k] == null || raw[k]! < 0) e[k] = 'Nhập số gram (≥ 0).'
  }
  if (!e.calorie_target && raw.protein_target_g != null && raw.carbs_target_g != null && raw.fat_target_g != null) {
    const kcal = raw.protein_target_g * 4 + raw.carbs_target_g * 4 + raw.fat_target_g * 9
    if (Math.abs(kcal - raw.calorie_target!) / raw.calorie_target! > 0.15)
      e.calorie_target = `Macro cộng lại ≈ ${Math.round(kcal)} kcal, lệch hơn 15% so với calo mục tiêu.`
  }
  return e
}
