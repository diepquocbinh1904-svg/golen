import { describe, expect, it } from 'vitest'
import { FOOD_SEED } from '../data/foodSeed'
import type { MealItem, MealLog, WaterLog } from '../types/domain'
import { dayMeals, dayTotals, dayWater, recentFoods, scaleFood, searchFoods, SYSTEM_FOODS, sumItems, unitLabel, validateManual, waterTarget, type NutritionData } from './meals'

const TZ = 'Asia/Ho_Chi_Minh'
let n = 0
const base = (created_at = '2026-12-04T00:00:00Z') => ({ id: `m${++n}`, user_id: 'u1', created_at, updated_at: created_at, deleted_at: null as string | null })
const meal = (meal_type: MealLog['meal_type'], consumed_at: string): MealLog => ({ ...base(), goal_phase_id: null, meal_type, consumed_at, notes: null, entry_method: 'database' })
const item = (log: MealLog, calories: number, p: number, c: number, f: number, x: Partial<MealItem> = {}): MealItem => ({
  ...base(), meal_log_id: log.id, food_id: null, food_name_snapshot: 'x', quantity: 1, quantity_unit: 'phần', calories, protein_g: p, carbs_g: c, fat_g: f, is_estimated: true, ai_confidence: null, ...x,
})
const water = (consumed_at: string, amount_ml: number): WaterLog => ({ ...base(), consumed_at, amount_ml })

describe('food library', () => {
  it('has unique ids and sane values', () => {
    expect(new Set(FOOD_SEED.map((f) => f.id)).size).toBe(FOOD_SEED.length)
    for (const f of FOOD_SEED) {
      expect(f.serving_quantity).toBeGreaterThan(0)
      // macros should roughly explain the calories (alcohol in beer is the known exception)
      if (f.key !== 'bia') expect(Math.abs(f.protein_g * 4 + f.carbs_g * 4 + f.fat_g * 9 - f.calories) / Math.max(f.calories, 40)).toBeLessThan(0.25)
    }
  })

  it('search is accent-insensitive and filters by category', () => {
    expect(searchFoods(SYSTEM_FOODS, 'uc ga', null).map((f) => f.food_name)).toContain('Ức gà (chín, bỏ da)')
    expect(searchFoods(SYSTEM_FOODS, 'pho', 'dish').map((f) => f.food_name)).toEqual(['Phở bò'])
    expect(unitLabel(SYSTEM_FOODS.find((f) => f.food_name === 'Trứng gà')!)).toBe('quả')
  })
})

describe('calculations', () => {
  it('scaleFood scales by the serving size', () => {
    const rice = SYSTEM_FOODS.find((f) => f.food_name === 'Cơm trắng')!
    expect(scaleFood(rice, 250)).toEqual({ calories: 325, protein_g: 6.8, carbs_g: 70.5, fat_g: 0.8 })
    const egg = SYSTEM_FOODS.find((f) => f.food_name === 'Trứng gà')!
    expect(scaleFood(egg, 3).protein_g).toBe(18.9)
  })

  it('dayMeals groups by local day and meal, merging duplicate logs', () => {
    const b1 = meal('breakfast', '2026-12-04T00:30:00Z') // 07:30 VN
    const b2 = meal('breakfast', '2026-12-04T01:00:00Z')
    const lateDinnerYesterday = meal('dinner', '2026-12-03T16:30:00Z') // 23:30 Dec 3 VN
    const deleted = item(b1, 999, 0, 0, 0, { deleted_at: '2026-12-04T02:00:00Z' })
    const d: NutritionData = {
      mealLogs: [b1, b2, lateDinnerYesterday],
      items: [item(b1, 300, 20, 30, 10), item(b2, 100, 5, 10, 3), item(lateDinnerYesterday, 500, 30, 50, 20), deleted],
      water: [],
    }
    const day = dayMeals(d, '2026-12-04', TZ)
    expect(day.map((m) => m.type)).toEqual(['breakfast', 'lunch', 'dinner', 'snack'])
    expect(day[0].items).toHaveLength(2)
    expect(day[0].totals).toEqual({ calories: 400, protein_g: 25, carbs_g: 40, fat_g: 13 })
    expect(day[2].items).toHaveLength(0)
    expect(dayTotals(d, '2026-12-03', TZ).calories).toBe(500)
  })

  it('sumItems avoids float noise', () => {
    expect(sumItems([{ calories: 1, protein_g: 0.1, carbs_g: 0.2, fat_g: 0 }, { calories: 1, protein_g: 0.2, carbs_g: 0.1, fat_g: 0 }]).protein_g).toBe(0.3)
  })

  it('water totals per local day and target', () => {
    const w = [water('2026-12-04T01:00:00Z', 250), water('2026-12-04T05:00:00Z', 500), water('2026-12-03T10:00:00Z', 250)]
    expect(dayWater(w, '2026-12-04', TZ).total).toBe(750)
    expect(waterTarget(80)).toBe(2800)
    expect(waterTarget(null)).toBe(2000)
    expect(waterTarget(30)).toBe(1500)
    expect(waterTarget(150)).toBe(4000)
  })

  it('recentFoods: newest first, distinct, last quantity', () => {
    const rice = SYSTEM_FOODS.find((f) => f.food_name === 'Cơm trắng')!
    const egg = SYSTEM_FOODS.find((f) => f.food_name === 'Trứng gà')!
    const foods = new Map([rice, egg].map((f) => [f.id, f]))
    const l = meal('lunch', '2026-12-04T05:00:00Z')
    const items = [
      { ...item(l, 0, 0, 0, 0, { food_id: rice.id, quantity: 200 }), created_at: '2026-12-01T00:00:00Z' },
      { ...item(l, 0, 0, 0, 0, { food_id: egg.id, quantity: 2 }), created_at: '2026-12-02T00:00:00Z' },
      { ...item(l, 0, 0, 0, 0, { food_id: rice.id, quantity: 150 }), created_at: '2026-12-03T00:00:00Z' },
    ]
    expect(recentFoods(items, foods).map((r) => [r.food.food_name, r.quantity])).toEqual([['Cơm trắng', 150], ['Trứng gà', 2]])
  })

  it('validateManual', () => {
    expect(validateManual({ name: 'Bún', calories: 400, protein_g: null, carbs_g: null, fat_g: null })).toEqual({})
    expect(validateManual({ name: ' ', calories: null, protein_g: -1, carbs_g: 0, fat_g: 0 })).toEqual({ name: 'Nhập tên món.', calories: 'Nhập số calo.', macros: 'Gram macro từ 0 đến 500.' })
  })
})

describe('AI food photo', async () => {
  const { sanitizeItems, rescaleItem } = await import('./foodPhoto')
  it('drops junk and clamps values', () => {
    const items = sanitizeItems([
      { name: ' Cơm trắng ', quantity: 1, unit: 'bát', calories: 260.4, protein_g: 5.44, carbs_g: 57, fat_g: 0.5, confidence: 0.83 },
      { name: '', quantity: 1, unit: 'x', calories: 10, protein_g: 0, carbs_g: 0, fat_g: 0, confidence: 1 },
      { name: 'Lạ', quantity: 0, unit: 'g', calories: 10, protein_g: 0, carbs_g: 0, fat_g: 0, confidence: 1 },
      { name: 'Âm', quantity: 100, unit: '', calories: -5, protein_g: 900, carbs_g: 'x', fat_g: 1, confidence: 7 },
    ])
    expect(items).toEqual([
      { name: 'Cơm trắng', quantity: 1, unit: 'bát', calories: 260, protein_g: 5.4, carbs_g: 57, fat_g: 0.5, confidence: 0.83 },
      { name: 'Âm', quantity: 100, unit: 'phần', calories: 0, protein_g: 500, carbs_g: 0, fat_g: 1, confidence: 1 },
    ])
    expect(sanitizeItems('nope')).toEqual([])
  })
  it('scales macros with the portion', () => {
    const base = { name: 'Cơm', quantity: 1, unit: 'bát', calories: 260, protein_g: 5.4, carbs_g: 57, fat_g: 0.5, confidence: 0.8 }
    expect(rescaleItem(base, 1.5)).toMatchObject({ quantity: 1.5, calories: 390, protein_g: 8.1, carbs_g: 85.5, fat_g: 0.8 })
  })
})
