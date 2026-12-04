// 30-second first-run setup: name → weight now / goal → training days.
import type { BodyLog, GoalPhase, GoalType, ISODate, Profile, Weekday } from '../types/domain'
import { createBodyLog } from './bodyLogs'
import { createGoal } from './goals'
import { saveProfile } from './profile'

export const ONBOARDED_KEY = 'golen.onboarded'

/**
 * Show only to a brand-new user: nothing recorded yet, and (when signed in) after the first
 * sync finished, so an existing account on a new device never sees it.
 */
export function shouldOnboard(x: { profile: Profile | undefined; logs: BodyLog[] | undefined; goals: GoalPhase[] | undefined; synced: boolean; dismissed: boolean }): boolean {
  if (x.dismissed || !x.synced || !x.profile || !x.logs || !x.goals) return false
  return !x.profile.display_name && x.logs.length === 0 && x.goals.length === 0
}

/** Goal implied by the two weights. */
export function goalFromWeights(current: number | null, target: number | null): { goal_type: GoalType; name: string } {
  if (current == null || target == null || Math.abs(current - target) < 0.5) return { goal_type: 'maintenance', name: 'Giữ cân, lên form' }
  return target < current ? { goal_type: 'cutting', name: 'Giảm mỡ' } : { goal_type: 'bulking', name: 'Tăng cơ' }
}

export interface OnboardingAnswers {
  name: string
  weight: number | null
  target: number | null
  days: Weekday[]
}

export async function completeOnboarding(a: OnboardingAnswers, today: ISODate): Promise<void> {
  await saveProfile({ display_name: a.name.trim() || null, training_days: a.days })
  if (a.weight != null) {
    await createBodyLog({
      recorded_at: new Date().toISOString(),
      weight_kg: a.weight,
      body_fat_pct: null,
      body_fat_method: null,
      waist_cm: null,
      chest_cm: null,
      arm_cm: null,
      thigh_cm: null,
      hip_cm: null,
      notes: null,
    })
  }
  if (a.weight != null || a.target != null) {
    const g = goalFromWeights(a.weight, a.target)
    await createGoal(
      {
        ...g,
        start_date: today,
        end_date: null,
        starting_weight_kg: a.weight,
        target_weight_kg: a.target,
        target_body_fat_pct: null,
        training_frequency: a.days.length || null,
        notes: null,
      },
      { activate: true, today },
    )
  }
  localStorage.setItem(ONBOARDED_KEY, '1')
}
