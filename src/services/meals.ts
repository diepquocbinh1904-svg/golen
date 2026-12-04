// Meal diary + water: log foods with nutrition snapshots, daily totals vs targets.
import { db } from '../data/localDb'
import { FOOD_SEED, FOOD_SOURCE, type FoodCategory } from '../data/foodSeed'
import { getCurrentUserId, newOwnedBase, nowIso, saveChanges, type Change } from '../data/repository'
import { addDays, fromDateTimeLocalValue, localDate } from '../lib/dates'
import { normalize } from '../lib/text'
import type { Food, ISODate, MacroTotals, MealItem, MealLog, MealType, ServingUnit, WaterLog } from '../types/domain'

/* ---------------- Library ---------------- */

export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack']
export const MEAL_LABEL: Record<MealType, string> = { breakfast: 'Bữa sáng', lunch: 'Bữa trưa', dinner: 'Bữa tối', snack: 'Bữa phụ' }

export const CATEGORY_LABEL: Record<FoodCategory, string> = {
  dish: 'Món Việt',
  carbs: 'Tinh bột',
  protein: 'Đạm',
  dairy: 'Sữa',
  produce: 'Rau & trái cây',
  fats: 'Hạt & dầu',
  drinks: 'Đồ uống',
}

const EPOCH = '2026-01-01T00:00:00.000Z'
const META = new Map(FOOD_SEED.map((f) => [f.id, { category: f.category, unit_label: f.unit_label }]))

export const SYSTEM_FOODS: Food[] = FOOD_SEED.map((f) => ({
  id: f.id,
  user_id: null,
  food_name: f.food_name,
  brand: null,
  serving_quantity: f.serving_quantity,
  serving_unit: f.serving_unit,
  calories: f.calories,
  protein_g: f.protein_g,
  carbs_g: f.carbs_g,
  fat_g: f.fat_g,
  data_source: FOOD_SOURCE,
  verification_status: 'unverified',
  created_at: EPOCH,
  updated_at: EPOCH,
  deleted_at: null,
}))

const DEFAULT_UNIT_LABEL: Record<ServingUnit, string> = { g: 'g', ml: 'ml', piece: 'cái', serving: 'phần' }

export const unitLabel = (f: Pick<Food, 'id' | 'serving_unit'>) => META.get(f.id)?.unit_label ?? DEFAULT_UNIT_LABEL[f.serving_unit]
export const foodCategory = (f: Pick<Food, 'id' | 'user_id'>): FoodCategory | 'custom' => META.get(f.id)?.category ?? 'custom'
/** Weighed foods (g/ml) step by 10s; counted ones (quả, tô…) by halves. */
export const isWeighed = (f: Pick<Food, 'serving_unit'>) => f.serving_unit === 'g' || f.serving_unit === 'ml'

export function searchFoods(list: Food[], query: string, category: string | null): Food[] {
  const q = normalize(query)
  return list.filter(
    (f) =>
      !f.deleted_at &&
      (!category || foodCategory(f) === category) &&
      (!q || normalize(`${f.food_name} ${f.brand ?? ''}`).includes(q)),
  )
}

/* ---------------- Pure calculations ---------------- */

const r1 = (n: number) => Math.round(n * 10) / 10

/** Nutrition for `quantity` (in the food's unit), rounded for display and storage. */
export function scaleFood(f: Pick<Food, 'serving_quantity' | 'calories' | 'protein_g' | 'carbs_g' | 'fat_g'>, quantity: number): MacroTotals {
  const k = quantity / f.serving_quantity
  return { calories: Math.round(f.calories * k), protein_g: r1(f.protein_g * k), carbs_g: r1(f.carbs_g * k), fat_g: r1(f.fat_g * k) }
}

export function sumItems(items: Array<Pick<MealItem, 'calories' | 'protein_g' | 'carbs_g' | 'fat_g'>>): MacroTotals {
  const t = items.reduce(
    (a, i) => ({ calories: a.calories + i.calories, protein_g: a.protein_g + i.protein_g, carbs_g: a.carbs_g + i.carbs_g, fat_g: a.fat_g + i.fat_g }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  )
  return { calories: Math.round(t.calories), protein_g: r1(t.protein_g), carbs_g: r1(t.carbs_g), fat_g: r1(t.fat_g) }
}

export interface NutritionData {
  mealLogs: MealLog[]
  items: MealItem[]
  water: WaterLog[]
}

export interface DayMeal {
  type: MealType
  logs: MealLog[]
  items: MealItem[]
  totals: MacroTotals
}

/** The day's diary by meal. Several logs of the same meal (e.g. two devices) are merged. */
export function dayMeals(d: NutritionData, date: ISODate, tz: string): DayMeal[] {
  const logs = d.mealLogs.filter((l) => !l.deleted_at && localDate(l.consumed_at, tz) === date)
  return MEAL_TYPES.map((type) => {
    const mine = logs.filter((l) => l.meal_type === type)
    const ids = new Set(mine.map((l) => l.id))
    const items = d.items.filter((i) => !i.deleted_at && ids.has(i.meal_log_id)).sort((a, b) => a.created_at.localeCompare(b.created_at))
    return { type, logs: mine, items, totals: sumItems(items) }
  })
}

export function dayTotals(d: NutritionData, date: ISODate, tz: string): MacroTotals {
  return sumItems(dayMeals(d, date, tz).flatMap((m) => m.items))
}

export function dayWater(water: WaterLog[], date: ISODate, tz: string): { total: number; logs: WaterLog[] } {
  const logs = water.filter((w) => !w.deleted_at && localDate(w.consumed_at, tz) === date).sort((a, b) => a.consumed_at.localeCompare(b.consumed_at))
  return { total: logs.reduce((s, w) => s + w.amount_ml, 0), logs }
}

/** ~35 ml per kg body weight, rounded to 50 ml, kept within 1.5–4 L. 2 L when weight is unknown. */
export function waterTarget(weightKg: number | null | undefined): number {
  if (weightKg == null || weightKg <= 0) return 2000
  return Math.min(4000, Math.max(1500, Math.round((weightKg * 35) / 50) * 50))
}

/** Foods logged most recently (distinct), with the quantity used last time. */
export function recentFoods(items: MealItem[], foods: Map<string, Food>, limit = 8): Array<{ food: Food; quantity: number }> {
  const out: Array<{ food: Food; quantity: number }> = []
  const seen = new Set<string>()
  for (const i of [...items].filter((x) => !x.deleted_at && x.food_id).sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const food = foods.get(i.food_id!)
    if (!food || seen.has(food.id)) continue
    seen.add(food.id)
    out.push({ food, quantity: i.quantity })
    if (out.length >= limit) break
  }
  return out
}

export function validateManual(v: { name: string; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null }): Partial<Record<'name' | 'calories' | 'macros', string>> {
  const e: Partial<Record<'name' | 'calories' | 'macros', string>> = {}
  if (!v.name.trim()) e.name = 'Nhập tên món.'
  if (v.calories == null) e.calories = 'Nhập số calo.'
  else if (v.calories < 0 || v.calories > 5000) e.calories = 'Calo từ 0 đến 5000.'
  if ([v.protein_g, v.carbs_g, v.fat_g].some((x) => x != null && (x < 0 || x > 500))) e.macros = 'Gram macro từ 0 đến 500.'
  return e
}

export function formatQuantity(quantity: number, unit: string): string {
  const n = quantity.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
  return `${n} ${unit}`
}

/* ---------------- Writes ---------------- */

/** Logs for today get the current time; past days get noon local time. */
export function consumedAtFor(date: ISODate, today: ISODate, tz: string): string {
  return date === today ? nowIso() : (fromDateTimeLocalValue(`${date}T12:00`, tz) ?? nowIso())
}

interface Where {
  date: ISODate
  today: ISODate
  tz: string
  mealType: MealType
  goalPhaseId: string | null
}

async function mealLogFor(w: Where, method: MealLog['entry_method']): Promise<{ log: MealLog; changes: Change[] }> {
  const uid = getCurrentUserId()
  const existing = (await db.meal_logs.where('user_id').equals(uid).toArray())
    .filter((l) => !l.deleted_at && l.meal_type === w.mealType && localDate(l.consumed_at, w.tz) === w.date)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0]
  if (existing) return { log: existing, changes: [] }
  const log: MealLog = { ...newOwnedBase(), goal_phase_id: w.goalPhaseId, meal_type: w.mealType, consumed_at: consumedAtFor(w.date, w.today, w.tz), notes: null, entry_method: method }
  return { log, changes: [{ table: 'meal_logs', row: log }] }
}

export async function addFoodItem(w: Where, food: Food, quantity: number): Promise<void> {
  const { log, changes } = await mealLogFor(w, 'database')
  const item: MealItem = {
    ...newOwnedBase(),
    meal_log_id: log.id,
    food_id: food.id,
    food_name_snapshot: food.food_name,
    quantity,
    quantity_unit: unitLabel(food),
    ...scaleFood(food, quantity),
    is_estimated: food.verification_status !== 'verified' && food.verification_status !== 'user_created',
    ai_confidence: null,
  }
  await saveChanges([...changes, { table: 'meal_items', row: item }])
}

export async function addManualItem(w: Where, v: { name: string; calories: number; protein_g: number; carbs_g: number; fat_g: number }): Promise<void> {
  const { log, changes } = await mealLogFor(w, 'manual')
  const item: MealItem = {
    ...newOwnedBase(),
    meal_log_id: log.id,
    food_id: null,
    food_name_snapshot: v.name.trim(),
    quantity: 1,
    quantity_unit: 'phần',
    calories: Math.round(v.calories),
    protein_g: r1(v.protein_g),
    carbs_g: r1(v.carbs_g),
    fat_g: r1(v.fat_g),
    is_estimated: false,
    ai_confidence: null,
  }
  await saveChanges([...changes, { table: 'meal_items', row: item }])
}

/** Items estimated by AI from a photo, after the user reviewed them. Always marked as estimates. */
export async function addAiItems(w: Where, items: Array<{ name: string; quantity: number; unit: string; calories: number; protein_g: number; carbs_g: number; fat_g: number; confidence: number }>): Promise<void> {
  if (items.length === 0) return
  const { log, changes } = await mealLogFor(w, 'ai_photo')
  const rows: Change[] = items.map((v) => ({
    table: 'meal_items',
    row: {
      ...newOwnedBase(),
      meal_log_id: log.id,
      food_id: null,
      food_name_snapshot: v.name.trim(),
      quantity: v.quantity,
      quantity_unit: v.unit,
      calories: Math.round(v.calories),
      protein_g: r1(v.protein_g),
      carbs_g: r1(v.carbs_g),
      fat_g: r1(v.fat_g),
      is_estimated: true,
      ai_confidence: Math.min(1, Math.max(0, v.confidence)),
    } satisfies MealItem,
  }))
  await saveChanges([...changes, ...rows])
}

/** Rescales the item's own snapshot, so it stays right even if the food changes later. */
export async function updateItemQuantity(item: MealItem, quantity: number): Promise<void> {
  const k = quantity / item.quantity
  await saveChanges([
    {
      table: 'meal_items',
      row: { ...item, quantity, calories: Math.round(item.calories * k), protein_g: r1(item.protein_g * k), carbs_g: r1(item.carbs_g * k), fat_g: r1(item.fat_g * k) },
    },
  ])
}

export async function removeItem(item: MealItem): Promise<void> {
  await saveChanges([{ table: 'meal_items', row: { ...item, deleted_at: nowIso() } }])
}

/** Copy a meal from another day ("ăn lại như hôm qua"). Returns how many items were copied. */
export async function copyMeal(d: NutritionData, from: ISODate, w: Where): Promise<number> {
  const source = dayMeals(d, from, w.tz).find((m) => m.type === w.mealType)
  if (!source?.items.length) return 0
  const { log, changes } = await mealLogFor(w, 'database')
  const copies = source.items.map((i) => ({ table: 'meal_items' as const, row: { ...i, ...newOwnedBase(), meal_log_id: log.id } }))
  await saveChanges([...changes, ...copies])
  return copies.length
}

export const yesterdayOf = (date: ISODate) => addDays(date, -1)

export async function addWater(amountMl: number, date: ISODate, today: ISODate, tz: string): Promise<void> {
  const w: WaterLog = { ...newOwnedBase(), consumed_at: consumedAtFor(date, today, tz), amount_ml: amountMl }
  await saveChanges([{ table: 'water_logs', row: w }])
}

export async function removeWater(w: WaterLog): Promise<void> {
  await saveChanges([{ table: 'water_logs', row: { ...w, deleted_at: nowIso() } }])
}

export async function createCustomFood(v: { name: string; serving_quantity: number; serving_unit: ServingUnit; calories: number; protein_g: number; carbs_g: number; fat_g: number }): Promise<Food> {
  const f: Food = {
    ...newOwnedBase(),
    food_name: v.name.trim(),
    brand: null,
    serving_quantity: v.serving_quantity,
    serving_unit: v.serving_unit,
    calories: v.calories,
    protein_g: v.protein_g,
    carbs_g: v.carbs_g,
    fat_g: v.fat_g,
    data_source: 'Bạn tự nhập',
    verification_status: 'user_created',
  }
  await saveChanges([{ table: 'food_database', row: f }])
  return f
}
