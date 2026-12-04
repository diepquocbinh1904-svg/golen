import { db } from '../data/localDb'
import { getCurrentUserId, nowIso, saveRow } from '../data/repository'
import type { Profile } from '../types/domain'

export const DEVICE_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh'

export function defaultProfile(id: string): Profile {
  const now = nowIso()
  return {
    id,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    display_name: null,
    date_of_birth: null,
    height_cm: null,
    experience_level: null,
    training_experience: null,
    training_days: [],
    training_environment: null,
    gym_equipment: [],
    dietary_preferences: null,
    health_conditions: null,
    injuries: null,
    timezone: DEVICE_TIMEZONE,
    preferred_weight_unit: 'kg',
    preferred_energy_unit: 'kcal',
  }
}

export async function saveProfile(patch: Partial<Omit<Profile, 'id' | 'created_at'>>): Promise<void> {
  const id = getCurrentUserId()
  const existing = (await db.profiles.get(id)) ?? defaultProfile(id)
  await saveRow('profiles', { ...existing, ...patch, id })
}

export const EQUIPMENT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'barbell', label: 'Thanh đòn (barbell)' },
  { value: 'dumbbell', label: 'Tạ đơn' },
  { value: 'kettlebells', label: 'Kettlebell' },
  { value: 'cable', label: 'Máy cáp' },
  { value: 'machine', label: 'Máy tập' },
  { value: 'smith', label: 'Smith machine' },
  { value: 'bench', label: 'Ghế tập' },
  { value: 'pullup_bar', label: 'Xà đơn' },
  { value: 'bands', label: 'Dây kháng lực' },
  { value: 'e-z curl bar', label: 'Thanh EZ' },
  { value: 'medicine ball', label: 'Bóng tạ' },
  { value: 'cardio', label: 'Máy cardio' },
  { value: 'body only', label: 'Chỉ trọng lượng cơ thể' },
]

export const WEEKDAYS: Array<{ value: Profile['training_days'][number]; label: string }> = [
  { value: 'mon', label: 'T2' },
  { value: 'tue', label: 'T3' },
  { value: 'wed', label: 'T4' },
  { value: 'thu', label: 'T5' },
  { value: 'fri', label: 'T6' },
  { value: 'sat', label: 'T7' },
  { value: 'sun', label: 'CN' },
]
