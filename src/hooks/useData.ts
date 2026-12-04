import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { useAuth } from '../app/authContext'
import { db } from '../data/localDb'
import { LOCAL_USER_ID } from '../data/repository'
import { syncStore } from '../data/sync'
import { localDate } from '../lib/dates'
import { defaultProfile } from '../services/profile'
import type { BodyLog, GoalPhase, NutritionGoal, Profile } from '../types/domain'
import { useNow } from './useToday'

export function useUserId(): string {
  const { user } = useAuth()
  return user?.id ?? LOCAL_USER_ID
}

/** undefined while loading */
export function useProfile(): Profile | undefined {
  const uid = useUserId()
  return useLiveQuery(async () => (await db.profiles.get(uid)) ?? defaultProfile(uid), [uid])
}

/** Today's calendar date in the profile timezone; rolls over at midnight. */
export function useToday(): { now: Date; today: string; tz: string } {
  const profile = useProfile()
  const now = useNow()
  const tz = profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  return { now, today: localDate(now, tz), tz }
}

export function useGoals(): GoalPhase[] | undefined {
  const uid = useUserId()
  return useLiveQuery(
    async () =>
      (await db.goal_phases.where('user_id').equals(uid).toArray())
        .filter((g) => !g.deleted_at)
        .sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [uid],
  )
}

export function useNutritionTargets(): NutritionGoal[] | undefined {
  const uid = useUserId()
  return useLiveQuery(
    async () => (await db.nutrition_goals.where('user_id').equals(uid).toArray()).filter((t) => !t.deleted_at),
    [uid],
  )
}

export function useBodyLogs(): BodyLog[] | undefined {
  const uid = useUserId()
  return useLiveQuery(
    async () =>
      (await db.body_logs.where('user_id').equals(uid).toArray())
        .filter((l) => !l.deleted_at)
        .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at)),
    [uid],
  )
}

export function useSyncStatus() {
  return useSyncExternalStore(syncStore.subscribe, syncStore.get)
}
