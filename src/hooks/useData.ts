import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useAuth } from '../app/authContext'
import { db } from '../data/localDb'
import { LOCAL_USER_ID } from '../data/repository'
import { syncStore } from '../data/sync'
import { localDate } from '../lib/dates'
import { defaultProfile } from '../services/profile'
import { SYSTEM_FOODS, type NutritionData } from '../services/meals'
import { SYSTEM_EXERCISES, type WorkoutData } from '../services/workouts'
import { loadPhotoBlob } from '../services/photos'
import type { AiReport, BodyLog, Exercise, Food, GoalPhase, NutritionGoal, Profile, ProgressPhoto } from '../types/domain'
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

/** All of the user's workout rows (live). Personal-scale data, so loaded whole. */
export function useWorkoutData(): WorkoutData | undefined {
  const uid = useUserId()
  return useLiveQuery(async () => {
    const [sessions, exerciseLogs, sets] = await Promise.all([
      db.workout_sessions.where('user_id').equals(uid).toArray(),
      db.exercise_logs.where('user_id').equals(uid).toArray(),
      db.set_logs.where('user_id').equals(uid).toArray(),
    ])
    return { sessions: sessions.filter((s) => !s.deleted_at), exerciseLogs, sets }
  }, [uid])
}

/** System library + the user's custom exercises, by id. */
export function useExercises(): Map<string, Exercise> | undefined {
  const uid = useUserId()
  return useLiveQuery(async () => {
    const custom = (await db.exercises.where('user_id').equals(uid).toArray()).filter((e) => !e.deleted_at)
    return new Map([...SYSTEM_EXERCISES, ...custom].map((e) => [e.id, e]))
  }, [uid])
}

/** All of the user's meal and water rows (live). */
export function useNutritionData(): NutritionData | undefined {
  const uid = useUserId()
  return useLiveQuery(async () => {
    const [mealLogs, items, water] = await Promise.all([
      db.meal_logs.where('user_id').equals(uid).toArray(),
      db.meal_items.where('user_id').equals(uid).toArray(),
      db.water_logs.where('user_id').equals(uid).toArray(),
    ])
    return { mealLogs, items, water }
  }, [uid])
}

/** System food library + the user's custom foods, by id. */
export function useFoods(): Map<string, Food> | undefined {
  const uid = useUserId()
  return useLiveQuery(async () => {
    const custom = (await db.food_database.where('user_id').equals(uid).toArray()).filter((f) => !f.deleted_at)
    return new Map([...custom, ...SYSTEM_FOODS].map((f) => [f.id, f]))
  }, [uid])
}

/** The user's progress photos, newest first (live). */
export function useProgressPhotos(): ProgressPhoto[] | undefined {
  const uid = useUserId()
  return useLiveQuery(
    async () => (await db.progress_photos.where('user_id').equals(uid).toArray()).filter((p) => !p.deleted_at).sort((a, b) => b.captured_at.localeCompare(a.captured_at)),
    [uid],
  )
}

/** Object URL for a photo (local copy or private download). undefined = loading, null = unavailable. */
export function usePhotoUrl(photo: ProgressPhoto | null): string | null | undefined {
  const [state, setState] = useState<{ id: string; url: string | null } | null>(null)
  const id = photo?.id
  useEffect(() => {
    if (!photo) return
    let url: string | null = null
    let alive = true
    void loadPhotoBlob(photo).then((blob) => {
      if (!alive) return
      url = blob ? URL.createObjectURL(blob) : null
      setState({ id: photo.id, url })
    })
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the photo or its file location changes
  }, [id, photo?.storage_path])
  if (!photo) return null
  return state?.id === photo.id ? state.url : undefined
}

/** AI Coach reports, newest first (live). */
export function useAiReports(): AiReport[] | undefined {
  const uid = useUserId()
  return useLiveQuery(
    async () => (await db.ai_reports.where('user_id').equals(uid).toArray()).filter((r) => !r.deleted_at).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [uid],
  )
}
