// "Chụp ảnh món ăn": photo → AI estimate (ai-coach Edge Function, mode food_photo) → user edits → saved as estimates.
import { supabase } from '../integrations/supabase'
import { errorMessage } from './aiCoach'
import { compressImage } from './photos'

export interface AiFoodItem {
  name: string
  quantity: number
  unit: string
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  /** 0..1 */
  confidence: number
}

export interface FoodPhotoResult {
  items: AiFoodItem[]
  notes: string
}

const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0)
const r1 = (n: number) => Math.round(n * 10) / 10

/** Defensive cleanup of what the model returned: sane ranges, no empty names, positive portions. Pure. */
export function sanitizeItems(raw: unknown): AiFoodItem[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((x) => {
    const o = (x ?? {}) as Record<string, unknown>
    const name = typeof o.name === 'string' ? o.name.trim().slice(0, 80) : ''
    const quantity = num(o.quantity, 5000)
    if (!name || quantity <= 0) return []
    return [{
      name,
      quantity: r1(quantity),
      unit: typeof o.unit === 'string' && o.unit.trim() ? o.unit.trim().slice(0, 20) : 'phần',
      calories: Math.round(num(o.calories, 5000)),
      protein_g: r1(num(o.protein_g, 500)),
      carbs_g: r1(num(o.carbs_g, 500)),
      fat_g: r1(num(o.fat_g, 500)),
      confidence: Math.round(num(o.confidence, 1) * 100) / 100,
    }]
  })
}

/** New portion: macros scale with it (kcal and grams stay consistent with what the user sees). Pure. */
export function rescaleItem(base: AiFoodItem, quantity: number): AiFoodItem {
  const k = quantity / base.quantity
  return { ...base, quantity, calories: Math.round(base.calories * k), protein_g: r1(base.protein_g * k), carbs_g: r1(base.carbs_g * k), fat_g: r1(base.fat_g * k) }
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** The photo is only sent for analysis; it is not stored anywhere. */
export async function analyzeFoodPhoto(file: Blob, hint: string): Promise<FoodPhotoResult> {
  if (!supabase) throw new Error('App chưa kết nối máy chủ.')
  if (!navigator.onLine) throw new Error('Phân tích ảnh cần mạng. Bạn vẫn có thể nhập tay.')
  const image = await toBase64(await compressImage(file, 1024, 0.8))
  const { data, error } = await supabase.functions.invoke<{ analysis: { items: unknown; notes?: string } }>('ai-coach', {
    body: { mode: 'food_photo', image, hint: hint.trim() || undefined },
  })
  if (error || !data) throw new Error(await errorMessage(error))
  return { items: sanitizeItems(data.analysis.items), notes: typeof data.analysis.notes === 'string' ? data.analysis.notes : '' }
}
