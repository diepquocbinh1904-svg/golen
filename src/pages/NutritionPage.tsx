import { useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { FoodPicker, type ManualEntry } from '../components/nutrition/FoodPicker'
import { MacroSummary, WaterTracker } from '../components/nutrition/NutritionSummary'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { GlassCard } from '../components/ui/GlassCard'
import { Sheet } from '../components/ui/Sheet'
import { useToast } from '../components/ui/toastContext'
import { useBodyLogs, useFoods, useGoals, useNutritionData, useNutritionTargets, useToday } from '../hooks/useData'
import { useJustOpened } from '../hooks/useJustOpened'
import { addDays } from '../lib/dates'
import { formatNumber } from '../lib/format'
import { parseNumber } from '../lib/validation'
import { targetOn } from '../services/goals'
import {
  addAiItems, addFoodItem, addManualItem, copyMeal, createCustomFood, dayMeals, dayWater, formatQuantity, MEAL_LABEL, recentFoods, removeItem, sumItems, updateItemQuantity, waterTarget, yesterdayOf, type DayMeal,
} from '../services/meals'
import type { Food, MealItem, MealType } from '../types/domain'

function dayTitle(date: string, today: string) {
  if (date === today) return 'Hôm nay'
  if (date === addDays(today, -1)) return 'Hôm qua'
  const [y, m, d] = date.split('-')
  return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' })
}

export function NutritionPage() {
  const { today, tz } = useToday()
  const data = useNutritionData()
  const foods = useFoods()
  const targets = useNutritionTargets()
  const logs = useBodyLogs()
  const goal = useGoals()?.find((g) => g.status === 'active') ?? null
  const toast = useToast()
  const [date, setDate] = useState(today)
  const [adding, setAdding] = useState<MealType | null>(null)
  const [editing, setEditing] = useState<MealItem | null>(null)

  if (!data || !foods || !targets) return <div className="surface h-48 animate-pulse rounded-card" aria-busy="true" aria-label="Đang tải" />

  const meals = dayMeals(data, date, tz)
  const totals = sumItems(meals.flatMap((m) => m.items))
  const target = targetOn(targets, date)
  const water = dayWater(data.water, date, tz)
  const weight = logs?.find((l) => l.weight_kg != null)?.weight_kg ?? null
  const yesterday = dayMeals(data, yesterdayOf(date), tz)
  const where = (mealType: MealType) => ({ date, today, tz, mealType, goalPhaseId: goal?.id ?? null })

  async function run(fn: () => Promise<unknown>, ok?: string) {
    try {
      await fn()
      if (ok) toast(ok)
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
      throw err
    }
  }

  async function addFood(food: Food, qty: number) {
    await run(() => addFoodItem(where(adding!), food, qty), `Đã thêm ${food.food_name}.`)
  }

  async function addManual(v: ManualEntry) {
    if (v.saveToLibrary) {
      await run(async () => {
        const f = await createCustomFood({ name: v.name, serving_quantity: 1, serving_unit: 'serving', calories: v.calories, protein_g: v.protein_g, carbs_g: v.carbs_g, fat_g: v.fat_g })
        await addFoodItem(where(adding!), f, 1)
      }, `Đã thêm và lưu "${v.name}" vào Món của tôi.`)
    } else {
      await run(() => addManualItem(where(adding!), v), `Đã thêm ${v.name}.`)
    }
  }

  async function addAi(items: Parameters<typeof addAiItems>[1]) {
    await run(() => addAiItems(where(adding!), items), `Đã thêm ${items.length} món (ước tính từ ảnh).`)
  }

  return (
    <>
      <PageHeader eyebrow="Dinh dưỡng" title="Ăn uống" />

      <div className="mb-4 flex items-center justify-between gap-2">
        <button type="button" aria-label="Ngày trước" onClick={() => setDate(addDays(date, -1))} className="pressable glass-chip grid size-11 place-items-center rounded-full"><ChevronLeft size={18} /></button>
        <button type="button" onClick={() => setDate(today)} className="min-h-11 flex-1 rounded-pill text-center font-medium first-letter:uppercase" aria-label="Về hôm nay">
          {dayTitle(date, today)}
        </button>
        <button type="button" aria-label="Ngày sau" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="pressable glass-chip grid size-11 place-items-center rounded-full disabled:opacity-30"><ChevronRight size={18} /></button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:gap-5">
        <GlassCard variant="hero" title="Calo & macro">
          <MacroSummary totals={totals} target={target} />
        </GlassCard>
        <GlassCard title="Nước">
          <WaterTracker total={water.total} target={waterTarget(weight)} logs={water.logs} date={date} today={today} tz={tz} />
          <p className="mt-2 text-[12px] text-ink-3">Mục tiêu ≈ 35 ml mỗi kg cân nặng{weight ? ` (${formatNumber(weight, 1)} kg)` : ''}. Uống thêm khi tập nặng hoặc trời nóng.</p>
        </GlassCard>

        {meals.map((m) => (
          <MealCard
            key={m.type}
            meal={m}
            yesterday={yesterday.find((y) => y.type === m.type)!}
            onAdd={() => setAdding(m.type)}
            onEdit={setEditing}
            onCopy={() => void run(async () => {
              const n = await copyMeal(data, yesterdayOf(date), where(m.type))
              toast(`Đã chép ${n} món từ ${MEAL_LABEL[m.type].toLowerCase()} hôm trước.`)
            })}
          />
        ))}
      </div>
      <p className="mt-4 text-[12px] text-ink-3">Giá trị dinh dưỡng trong thư viện là ước tính (bảng thành phần thực phẩm VN và USDA). Món ăn ngoài có thể chênh 20–30% tuỳ quán.</p>
      <div className="h-6 md:hidden" aria-hidden />

      <FoodPicker
        open={adding !== null}
        onClose={() => setAdding(null)}
        title={`Thêm vào ${adding ? MEAL_LABEL[adding].toLowerCase() : ''}`}
        foods={foods}
        recent={recentFoods(data.items, foods)}
        onAddFood={addFood}
        onAddManual={addManual}
        onAddAiItems={addAi}
      />
      <ItemSheet item={editing} onClose={() => setEditing(null)} />
    </>
  )
}

function MealCard({ meal, yesterday, onAdd, onEdit, onCopy }: { meal: DayMeal; yesterday: DayMeal; onAdd: () => void; onEdit: (i: MealItem) => void; onCopy: () => void }) {
  return (
    <GlassCard
      title={MEAL_LABEL[meal.type]}
      action={meal.items.length ? <span className="text-sm tabular"><b>{formatNumber(meal.totals.calories)}</b> <span className="text-ink-3">kcal</span></span> : undefined}
    >
      {meal.items.length > 0 && (
        <ul className="-mx-2 mb-2">
          {meal.items.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => onEdit(i)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-white/5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{i.food_name_snapshot}</span>
                  <span className="block text-[12px] text-ink-3 tabular">
                    {formatQuantity(i.quantity, i.quantity_unit)} · P {formatNumber(i.protein_g, 1)} · C {formatNumber(i.carbs_g, 1)} · F {formatNumber(i.fat_g, 1)}
                  </span>
                </span>
                <span className="shrink-0 text-sm tabular">{formatNumber(i.calories)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onAdd} className="pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-pill bg-white/8 text-sm font-medium">
          <Plus size={16} aria-hidden /> Thêm món
        </button>
        {meal.items.length === 0 && yesterday.items.length > 0 && (
          <button type="button" onClick={onCopy} className="pressable flex min-h-11 items-center justify-center gap-1.5 rounded-pill px-3 text-sm text-ink-2 hover:bg-white/5">
            <Copy size={14} aria-hidden /> Như hôm trước ({yesterday.items.length} món)
          </button>
        )}
      </div>
    </GlassCard>
  )
}

function ItemSheet({ item, onClose }: { item: MealItem | null; onClose: () => void }) {
  const toast = useToast()
  const [qty, setQty] = useState('')
  const [error, setError] = useState<string>()
  if (useJustOpened(item !== null)) {
    setQty(item ? String(item.quantity).replace('.', ',') : '')
    setError(undefined)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const q = parseNumber(qty)
    if (!item || typeof q !== 'number' || q <= 0 || q > 5000) return setError('Nhập số lượng lớn hơn 0.')
    try {
      await updateItemQuantity(item, q)
      toast('Đã cập nhật.')
      onClose()
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    }
  }

  async function remove() {
    if (!item) return
    await removeItem(item)
    toast(`Đã xoá ${item.food_name_snapshot}.`)
    onClose()
  }

  return (
    <Sheet open={item !== null} onClose={onClose} title={item?.food_name_snapshot ?? ''}>
      {item && (
        <form onSubmit={save} noValidate className="flex flex-col gap-4">
          <p className="text-sm text-ink-2 tabular">
            {formatNumber(item.calories)} kcal · P {formatNumber(item.protein_g, 1)}g · C {formatNumber(item.carbs_g, 1)}g · F {formatNumber(item.fat_g, 1)}g
            {item.is_estimated && <span className="text-ink-3"> · ước tính</span>}
          </p>
          <Field label="Số lượng" suffix={item.quantity_unit} inputMode="decimal" value={qty} error={error} hint="Calo và macro tự tính lại theo số lượng mới." onChange={(e) => { setQty(e.target.value); setError(undefined) }} />
          <div className="flex gap-2">
            <Button variant="ghost" size="lg" icon={<Trash2 size={18} />} className="text-danger" onClick={() => void remove()}>Xoá</Button>
            <Button type="submit" variant="primary" size="lg" className="flex-1">Lưu</Button>
          </div>
        </form>
      )}
    </Sheet>
  )
}
