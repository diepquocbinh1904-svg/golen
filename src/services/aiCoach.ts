// AI Coach: build a compact snapshot of the user's own data, ask the ai-coach Edge Function,
// keep the report locally (synced), and apply recommendations only when the user agrees.
import { newOwnedBase, saveRow } from '../data/repository'
import { supabase } from '../integrations/supabase'
import { addDays, localDate } from '../lib/dates'
import { ageOn, type Sex } from '../lib/nutrition'
import type { AdvisorRole, AiAnalysis, AiRecommendation, AiReport, BodyLog, Exercise, GoalPhase, ISODate, NutritionGoal, Profile } from '../types/domain'
import { dailyWeights } from './bodyLogs'
import { setNutritionTarget, targetOn } from './goals'
import { dayMeals, dayWater, sumItems, type NutritionData } from './meals'
import { exerciseName, exercisesOf, formatSet, MUSCLE_LABEL, setsOf, summarize, type WorkoutData } from './workouts'

export const ADVISORS: Array<{ role: AdvisorRole; title: string; blurb: string }> = [
  { role: 'general', title: 'Báo cáo tuần', blurb: 'Cả đội cùng tóm tắt tuần qua và ưu tiên cho tuần tới.' },
  { role: 'nutrition', title: 'Chuyên gia dinh dưỡng', blurb: 'Calo, macro, độ đều đặn, gợi ý món theo mục tiêu.' },
  { role: 'coach', title: 'Huấn luyện viên', blurb: 'Giáo án theo thiết bị, số buổi/tuần và tiến bộ thật.' },
  { role: 'health', title: 'Sức khoẻ & bệnh nền', blurb: 'Điều chỉnh theo bệnh nền/chấn thương bạn khai. Không phải bác sĩ.' },
]
export const ADVISOR_TITLE = Object.fromEntries(ADVISORS.map((a) => [a.role, a.title])) as Record<AdvisorRole, string>
export const CONFIDENCE_LABEL: Record<AiAnalysis['confidence'], string> = { low: 'Tin cậy thấp', medium: 'Tin cậy vừa', high: 'Tin cậy cao' }

const WINDOW = 28
const NUTRITION_WINDOW = 14

export interface SnapshotInput {
  profile: Profile
  sex: Sex | null
  goal: GoalPhase | null
  targets: NutritionGoal[]
  bodyLogs: BodyLog[]
  workouts: WorkoutData
  exercises: Map<string, Exercise>
  nutrition: NutritionData
  today: ISODate
  tz: string
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Only what the advisors need, rounded and in plain units. Pure. */
export function buildSnapshot(i: SnapshotInput) {
  const p = i.profile
  const target = targetOn(i.targets, i.today)
  const weights = dailyWeights(i.bodyLogs, i.today, WINDOW, i.tz).filter((d) => d.value != null).map((d) => ({ date: d.date, kg: r1(d.value!) }))

  const nutrition = Array.from({ length: NUTRITION_WINDOW }, (_, k) => addDays(i.today, -k))
    .map((date) => {
      const meals = dayMeals(i.nutrition, date, i.tz).filter((m) => m.items.length > 0)
      const t = sumItems(meals.flatMap((m) => m.items))
      return { date, kcal: t.calories, protein_g: Math.round(t.protein_g), carbs_g: Math.round(t.carbs_g), fat_g: Math.round(t.fat_g), meals_logged: meals.length, water_ml: dayWater(i.nutrition.water, date, i.tz).total }
    })
    .filter((d) => d.meals_logged > 0 || d.water_ml > 0)
    .reverse()

  const from = addDays(i.today, -(WINDOW - 1))
  const sessions = i.workouts.sessions
    .filter((s) => !s.deleted_at && s.session_status === 'completed' && localDate(s.started_at, i.tz) >= from)
    .sort((a, b) => a.started_at.localeCompare(b.started_at))
  const workouts = sessions.map((s) => ({
    date: localDate(s.started_at, i.tz),
    duration_min: summarize(s, i.workouts).durationMin,
    exercises: exercisesOf(s.id, i.workouts.exerciseLogs).map((l) => {
      const e = i.exercises.get(l.exercise_id)
      return {
        name: exerciseName(e),
        muscle: e ? MUSCLE_LABEL[e.primary_muscle] : null,
        sets: setsOf(l.id, i.workouts.sets).filter((x) => x.is_completed).map(formatSet),
      }
    }),
  }))

  return {
    today: i.today,
    profile: {
      age: ageOn(p.date_of_birth, i.today),
      sex: i.sex,
      height_cm: p.height_cm,
      experience_level: p.experience_level,
      training_days_per_week: p.training_days.length,
      training_days: p.training_days,
      training_environment: p.training_environment,
      gym_equipment: p.gym_equipment,
      dietary_preferences: p.dietary_preferences,
      health_conditions: p.health_conditions,
      injuries: p.injuries,
    },
    goal: i.goal && {
      name: i.goal.name,
      type: i.goal.goal_type,
      start_date: i.goal.start_date,
      end_date: i.goal.end_date,
      starting_weight_kg: i.goal.starting_weight_kg,
      target_weight_kg: i.goal.target_weight_kg,
      training_frequency: i.goal.training_frequency,
    },
    daily_targets: target && { kcal: target.calorie_target, protein_g: target.protein_target_g, carbs_g: target.carbs_target_g, fat_g: target.fat_target_g },
    weight_last_28_days: weights,
    nutrition_last_14_days: nutrition,
    workouts_last_28_days: workouts,
    coverage: { weigh_in_days_of_28: weights.length, meal_days_of_14: nutrition.filter((d) => d.meals_logged > 0).length, workouts_in_28: workouts.length },
    notes: 'Giá trị dinh dưỡng là ước tính từ thư viện món hoặc người dùng nhập tay.',
  }
}
export type Snapshot = ReturnType<typeof buildSnapshot>

/* ---------------- Calling the server ---------------- */

interface ServerReply {
  analysis: Omit<AiAnalysis, 'question'> & { recommendations: Array<Omit<AiRecommendation, 'status'>> }
  model: string
}

export async function errorMessage(err: unknown): Promise<string> {
  const ctx = (err as { context?: Response }).context
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json()
      if (body?.error) return body.error as string
    } catch {
      /* not JSON */
    }
    if (ctx.status === 404) return 'Máy chủ chưa cài AI Coach (Edge Function ai-coach).'
  }
  return (err as Error).message ?? 'Không kết nối được AI Coach.'
}

/** Ask one advisor. Throws an Error with a Vietnamese message. */
export async function requestReport(role: AdvisorRole, snapshot: Snapshot, question: string | null, goalPhaseId: string | null): Promise<AiReport> {
  if (!supabase) throw new Error('App chưa kết nối máy chủ.')
  if (!navigator.onLine) throw new Error('AI Coach cần mạng. Dữ liệu của bạn vẫn an toàn trên máy.')
  const { data, error } = await supabase.functions.invoke<ServerReply>('ai-coach', { body: { role, snapshot, question: question || undefined } })
  if (error || !data) throw new Error(await errorMessage(error))
  const { recommendations, ...rest } = data.analysis
  const report: AiReport = {
    ...newOwnedBase(),
    report_type: 'advisor',
    advisor_role: role,
    period_start: addDays(snapshot.today, -(WINDOW - 1)),
    period_end: snapshot.today,
    input_snapshot: { ...snapshot, goal_phase_id: goalPhaseId },
    analysis: { ...rest, question: question || null },
    recommendations: recommendations.map((r) => ({ ...r, status: 'pending' })),
    data_coverage: snapshot.coverage,
    model_name: data.model,
  }
  await saveRow('ai_reports', report)
  return report
}

/** Nothing changes until the user says yes; a calorie/macro proposal becomes the new target from today. */
export async function decideRecommendation(report: AiReport, index: number, accept: boolean, opts: { goalPhaseId: string | null; today: ISODate }): Promise<void> {
  const rec = report.recommendations[index]
  if (!rec || rec.status !== 'pending') return
  if (accept && rec.kind === 'nutrition_target' && rec.proposed_targets) {
    await setNutritionTarget(opts.goalPhaseId, rec.proposed_targets, opts.today)
  }
  const recommendations = report.recommendations.map((r, i) => (i === index ? { ...r, status: accept ? 'accepted' : 'dismissed' } as AiRecommendation : r))
  await saveRow('ai_reports', { ...report, recommendations })
}
