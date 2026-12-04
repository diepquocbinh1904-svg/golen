import { useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, Camera, Clock, Minus, PenLine, Plus, Search } from 'lucide-react'
import { useAuth } from '../../app/authContext'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import type { AiFoodItem } from '../../services/foodPhoto'
import { PhotoEstimate } from './PhotoEstimate'
import { useJustOpened } from '../../hooks/useJustOpened'
import { cn } from '../../lib/cn'
import { formatNumber } from '../../lib/format'
import { parseNumber } from '../../lib/validation'
import { CATEGORY_LABEL, foodCategory, formatQuantity, isWeighed, scaleFood, searchFoods, unitLabel, validateManual } from '../../services/meals'
import type { Food } from '../../types/domain'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Sheet } from '../ui/Sheet'

export interface ManualEntry {
  name: string
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  saveToLibrary: boolean
}

interface Props {
  open: boolean
  onClose: () => void
  title: string
  foods: Map<string, Food>
  recent: Array<{ food: Food; quantity: number }>
  onAddFood: (food: Food, quantity: number) => Promise<void>
  onAddManual: (v: ManualEntry) => Promise<void>
  onAddAiItems: (items: AiFoodItem[]) => Promise<void>
}

const CATEGORIES = [...Object.entries(CATEGORY_LABEL), ['custom', 'Món của tôi']] as Array<[string, string]>

export function FoodPicker({ open, onClose, title, foods, recent, onAddFood, onAddManual, onAddAiItems }: Props) {
  const [mode, setMode] = useState<'list' | 'qty' | 'manual' | 'photo'>('list')
  const { status } = useAuth()
  const online = useOnlineStatus()
  const photoBlocked = status !== 'signed_in' ? 'Ước tính từ ảnh chạy trên máy chủ nên cần đăng nhập tài khoản.' : !online ? 'Đang offline. Ước tính từ ảnh cần mạng; bạn vẫn có thể nhập tay.' : null
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [food, setFood] = useState<Food | null>(null)
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const [manual, setManual] = useState({ name: '', kcal: '', p: '', c: '', f: '', save: false })
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})

  if (useJustOpened(open)) {
    setMode('list')
    setQuery('')
    setCategory(null)
    setFood(null)
    setErrors({})
    setManual({ name: '', kcal: '', p: '', c: '', f: '', save: false })
  }

  const list = useMemo(() => searchFoods([...foods.values()], query, category).sort((a, b) => a.food_name.localeCompare(b.food_name, 'vi')), [foods, query, category])
  const showRecent = !query && !category && recent.length > 0

  function pick(f: Food, quantity?: number) {
    setFood(f)
    setQty(String(quantity ?? f.serving_quantity).replace('.', ','))
    setErrors({})
    setMode('qty')
  }

  const q = parseNumber(qty)
  const qtyValid = typeof q === 'number' && q > 0 && q <= 5000
  const preview = food && qtyValid ? scaleFood(food, q) : null
  const step = food && isWeighed(food) ? 10 : 0.5
  const bump = (d: number) => setQty(String(Math.max(step, Math.round(((qtyValid ? q : 0) + d) * 10) / 10)).replace('.', ','))

  async function submitQty(e: FormEvent) {
    e.preventDefault()
    if (!food || !qtyValid) return setErrors({ qty: 'Nhập số lượng lớn hơn 0.' })
    setBusy(true)
    try {
      await onAddFood(food, q)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function submitManual(e: FormEvent) {
    e.preventDefault()
    const num = (s: string) => {
      const v = parseNumber(s)
      return v === undefined ? -1 : v
    }
    const v = { name: manual.name, calories: num(manual.kcal), protein_g: num(manual.p), carbs_g: num(manual.c), fat_g: num(manual.f) }
    const errs = validateManual(v)
    if (Object.keys(errs).length) return setErrors(errs)
    setBusy(true)
    try {
      await onAddManual({ name: v.name, calories: v.calories!, protein_g: v.protein_g ?? 0, carbs_g: v.carbs_g ?? 0, fat_g: v.fat_g ?? 0, saveToLibrary: manual.save })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {mode === 'list' && (
        <div className="flex flex-col gap-3">
          <label className="flex min-h-12 items-center gap-2 rounded-2xl border border-white/12 bg-navy-900/60 px-3 focus-within:border-accent">
            <Search size={18} className="text-ink-3" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm: cơm, ức gà, phở…"
              aria-label="Tìm món ăn"
              className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3"
            />
          </label>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Lọc theo nhóm">
            {CATEGORIES.map(([v, l]) => (
              <button
                key={v}
                type="button"
                aria-pressed={category === v}
                onClick={() => setCategory(category === v ? null : v)}
                className={cn('min-h-10 shrink-0 rounded-pill border px-3.5 text-sm', category === v ? 'border-accent/60 bg-accent/20 text-ink' : 'border-white/12 bg-white/5 text-ink-2')}
              >
                {l}
              </button>
            ))}
          </div>

          <ul className="-mx-2 max-h-[46dvh] overflow-y-auto md:max-h-[50vh]">
            {showRecent && (
              <>
                <li className="flex items-center gap-1.5 px-2 pt-1 pb-1 text-[12px] font-medium tracking-wide text-ink-3 uppercase"><Clock size={12} aria-hidden /> Gần đây</li>
                {recent.map((r) => (
                  <FoodRow key={`r-${r.food.id}`} food={r.food} quantity={r.quantity} onClick={() => pick(r.food, r.quantity)} />
                ))}
                <li className="px-2 pt-3 pb-1 text-[12px] font-medium tracking-wide text-ink-3 uppercase">Tất cả món</li>
              </>
            )}
            {list.map((f) => (
              <FoodRow key={f.id} food={f} onClick={() => pick(f)} />
            ))}
            {list.length === 0 && <li className="px-2 py-6 text-center text-sm text-ink-3">Không thấy món này. Bấm "Chụp ảnh (AI)" hoặc "Nhập tay" bên dưới.</li>}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" icon={<Camera size={18} />} onClick={() => setMode('photo')}>
              Chụp ảnh (AI)
            </Button>
            <Button size="lg" icon={<PenLine size={18} />} onClick={() => { setManual((m) => ({ ...m, name: query })); setErrors({}); setMode('manual') }}>
              Nhập tay
            </Button>
          </div>
        </div>
      )}

      {mode === 'qty' && food && (
        <form onSubmit={submitQty} noValidate className="flex flex-col gap-4">
          <button type="button" onClick={() => setMode('list')} className="-mt-1 flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-2">
            <ArrowLeft size={16} aria-hidden /> Chọn món khác
          </button>
          <div>
            <p className="font-display text-xl font-semibold">{food.food_name}</p>
            <p className="text-[12px] text-ink-3">
              Mỗi {formatQuantity(food.serving_quantity, unitLabel(food))}: {formatNumber(food.calories)} kcal · P {food.protein_g}g · C {food.carbs_g}g · F {food.fat_g}g
              {food.verification_status === 'unverified' && ' · giá trị ước tính'}
            </p>
          </div>
          <div className="flex items-end gap-2">
            <button type="button" aria-label="Giảm" onClick={() => bump(-step)} className="pressable grid size-12 shrink-0 place-items-center rounded-full bg-white/8"><Minus size={18} /></button>
            <div className="flex-1">
              <Field label="Số lượng" suffix={unitLabel(food)} inputMode="decimal" value={qty} error={errors.qty} onChange={(e) => { setQty(e.target.value); setErrors({}) }} />
            </div>
            <button type="button" aria-label="Tăng" onClick={() => bump(step)} className="pressable grid size-12 shrink-0 place-items-center rounded-full bg-white/8"><Plus size={18} /></button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(isWeighed(food) ? [50, 100, 150, 200, 300] : [0.5, 1, 2, 3]).map((v) => (
              <button key={v} type="button" onClick={() => setQty(String(v).replace('.', ','))} className="min-h-10 rounded-pill border border-white/12 bg-white/5 px-3.5 text-sm text-ink-2">
                {formatQuantity(v, unitLabel(food))}
              </button>
            ))}
          </div>
          {preview && (
            <div className="rounded-2xl bg-accent/10 px-4 py-3 text-sm">
              <b className="font-display text-2xl tabular">{formatNumber(preview.calories)}</b> <span className="text-ink-3">kcal</span>
              <span className="ml-3 text-ink-2 tabular">P {preview.protein_g}g · C {preview.carbs_g}g · F {preview.fat_g}g</span>
            </div>
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || !qtyValid}>Thêm</Button>
        </form>
      )}

      {mode === 'photo' && (
        <PhotoEstimate
          available={photoBlocked}
          onBack={() => setMode('list')}
          onAdd={async (items) => {
            await onAddAiItems(items)
            onClose()
          }}
        />
      )}

      {mode === 'manual' && (
        <form onSubmit={submitManual} noValidate className="flex flex-col gap-4">
          <button type="button" onClick={() => setMode('list')} className="-mt-1 flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-2">
            <ArrowLeft size={16} aria-hidden /> Quay lại thư viện
          </button>
          <Field label="Tên món" value={manual.name} error={errors.name} placeholder="Ví dụ: Bánh bao nhân thịt" onChange={(e) => { setManual({ ...manual, name: e.target.value }); setErrors({}) }} />
          <Field label="Calo" suffix="kcal" inputMode="decimal" value={manual.kcal} error={errors.calories} hint="Xem trên bao bì, hoặc ước lượng." onChange={(e) => { setManual({ ...manual, kcal: e.target.value }); setErrors({}) }} />
          <div className="grid grid-cols-3 gap-3">
            <Field label="Protein" suffix="g" inputMode="decimal" value={manual.p} onChange={(e) => setManual({ ...manual, p: e.target.value })} />
            <Field label="Carbs" suffix="g" inputMode="decimal" value={manual.c} onChange={(e) => setManual({ ...manual, c: e.target.value })} />
            <Field label="Fat" suffix="g" inputMode="decimal" value={manual.f} onChange={(e) => setManual({ ...manual, f: e.target.value })} />
          </div>
          {errors.macros && <p role="alert" className="-mt-2 text-sm text-danger">{errors.macros}</p>}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink-2">
            <input type="checkbox" checked={manual.save} onChange={(e) => setManual({ ...manual, save: e.target.checked })} className="size-5 accent-[var(--color-accent)]" />
            Lưu vào "Món của tôi" để lần sau chọn nhanh
          </label>
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>Thêm</Button>
        </form>
      )}
    </Sheet>
  )
}

function FoodRow({ food, quantity, onClick }: { food: Food; quantity?: number; onClick: () => void }) {
  const cat = foodCategory(food)
  const kcal = quantity == null ? food.calories : scaleFood(food, quantity).calories
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-white/5">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] leading-snug">{food.food_name}</span>
          <span className="block text-[12px] text-ink-3">
            {formatQuantity(quantity ?? food.serving_quantity, unitLabel(food))} · {cat === 'custom' ? 'món của bạn' : CATEGORY_LABEL[cat]}
          </span>
        </span>
        <span className="shrink-0 text-right text-sm tabular">
          <b>{formatNumber(kcal)}</b>
          <span className="text-[12px] text-ink-3"> kcal</span>
        </span>
        <Plus size={18} className="shrink-0 text-accent-bright" aria-hidden />
      </button>
    </li>
  )
}
