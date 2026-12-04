// Calorie / macro suggestion (Mifflin-St Jeor). A starting point the user can edit, not a prescription.
import type { GoalType, ISODate } from '../types/domain'

export type Sex = 'male' | 'female'

export interface SuggestInput {
  sex: Sex
  weightKg: number
  heightCm: number
  ageYears: number
  /** Training sessions per week (0–7) */
  trainingDays: number
  goalType: GoalType
}

export interface Suggestion {
  bmr: number
  tdee: number
  calorie_target: number
  protein_target_g: number
  carbs_target_g: number
  fat_target_g: number
}

/** Whole years between date of birth and `today` (both YYYY-MM-DD); null if invalid. */
export function ageOn(dob: ISODate | null | undefined, today: ISODate): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null
  const [y, m, d] = dob.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  const age = ty - y - (tm < m || (tm === m && td < d) ? 1 : 0)
  return age >= 0 && age < 130 ? age : null
}

export function activityFactor(trainingDays: number): number {
  if (trainingDays <= 1) return 1.2
  if (trainingDays <= 3) return 1.375
  if (trainingDays <= 5) return 1.55
  return 1.725
}

const CALORIE_FACTOR: Record<GoalType, number> = { cutting: 0.8, recomposition: 0.95, maintenance: 1, custom: 1, bulking: 1.1 }
const PROTEIN_PER_KG: Record<GoalType, number> = { cutting: 2.2, recomposition: 2, maintenance: 1.8, custom: 1.8, bulking: 1.8 }
const FAT_PER_KG = 0.8

/** Returns null when an input is missing or out of a sane range. */
export function suggestTargets(i: SuggestInput): Suggestion | null {
  const ok = i.weightKg >= 30 && i.weightKg <= 300 && i.heightCm >= 120 && i.heightCm <= 230 && i.ageYears >= 13 && i.ageYears <= 100
  if (!ok) return null
  const bmr = 10 * i.weightKg + 6.25 * i.heightCm - 5 * i.ageYears + (i.sex === 'male' ? 5 : -161)
  const tdee = bmr * activityFactor(i.trainingDays)
  const calories = Math.round((tdee * CALORIE_FACTOR[i.goalType]) / 10) * 10
  const protein = Math.round(i.weightKg * PROTEIN_PER_KG[i.goalType])
  const fat = Math.round(i.weightKg * FAT_PER_KG)
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))
  return { bmr: Math.round(bmr), tdee: Math.round(tdee), calorie_target: calories, protein_target_g: protein, carbs_target_g: carbs, fat_target_g: fat }
}
