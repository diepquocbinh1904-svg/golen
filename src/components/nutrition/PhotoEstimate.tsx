import { useState } from 'react'
import { ArrowLeft, Camera, Loader2, Sparkles, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatNumber } from '../../lib/format'
import { parseNumber } from '../../lib/validation'
import { analyzeFoodPhoto, rescaleItem, type AiFoodItem } from '../../services/foodPhoto'
import { Button } from '../ui/Button'

interface Row {
  /** What the AI said, for rescaling when the portion changes */
  base: AiFoodItem
  item: AiFoodItem
  qty: string
}

const toRow = (i: AiFoodItem): Row => ({ base: i, item: i, qty: String(i.quantity).replace('.', ',') })

/** Photo → AI estimate → the user checks and edits every line → add. Values are always estimates. */
export function PhotoEstimate({ onBack, onAdd, available }: { onBack: () => void; onAdd: (items: AiFoodItem[]) => Promise<void>; available: string | null }) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [hint, setHint] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [notes, setNotes] = useState('')

  function choose(f: File | undefined) {
    if (preview) URL.revokeObjectURL(preview)
    setFile(f ?? null)
    setPreview(f ? URL.createObjectURL(f) : null)
    setRows(null)
    setError(null)
  }

  async function analyze() {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const r = await analyzeFoodPhoto(file, hint)
      setRows(r.items.map(toRow))
      setNotes(r.notes)
      if (r.items.length === 0) setError(r.notes || 'Không nhận ra món ăn nào trong ảnh.')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function patch(i: number, p: Partial<AiFoodItem>) {
    // an edited line becomes the new base, so a later portion change scales from what the user sees
    setRows((rs) => rs!.map((r, k) => (k === i ? { ...r, item: { ...r.item, ...p }, base: { ...r.item, ...p } } : r)))
  }
  function setQty(i: number, text: string) {
    setRows((rs) => rs!.map((r, k) => {
      if (k !== i) return r
      const q = parseNumber(text)
      return typeof q === 'number' && q > 0 && q <= 5000 ? { ...r, qty: text, item: rescaleItem(r.base, q) } : { ...r, qty: text }
    }))
  }

  const valid = rows?.filter((r) => r.item.name.trim() && r.item.quantity > 0) ?? []
  const total = valid.reduce((a, r) => a + r.item.calories, 0)

  async function add() {
    setBusy(true)
    try {
      await onAdd(valid.map((r) => r.item))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="-mt-1 flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-2">
        <ArrowLeft size={16} aria-hidden /> Quay lại thư viện
      </button>

      {available && <p className="rounded-2xl bg-white/5 px-4 py-3 text-sm text-ink-2">{available}</p>}

      <label className={cn('pressable relative flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-dashed border-white/20 bg-white/5 text-center text-sm text-ink-2', preview ? 'h-48' : 'min-h-32 px-4')}>
        {preview ? (
          <img src={preview} alt="Ảnh bữa ăn" className="absolute inset-0 size-full object-cover" />
        ) : (
          <>
            <Camera size={26} className="text-accent-bright" aria-hidden />
            Chụp bữa ăn hoặc chọn ảnh
            <span className="text-[12px] text-ink-3">Chụp từ trên xuống, đủ sáng, thấy hết đĩa/bát</span>
          </>
        )}
        <input type="file" accept="image/*" className="sr-only" disabled={!!available} onChange={(e) => choose(e.target.files?.[0])} />
      </label>

      {file && !rows && (
        <>
          <label className="flex flex-col gap-1.5 text-sm text-ink-2">
            Ghi chú cho AI (không bắt buộc)
            <input value={hint} onChange={(e) => setHint(e.target.value)} maxLength={300} placeholder="Ví dụ: bát cơm đầy, thịt ba chỉ, ăn một nửa" className="h-12 rounded-2xl border border-white/12 bg-navy-900/60 px-3 text-base text-ink outline-none placeholder:text-ink-3 focus:border-accent" />
          </label>
          <Button variant="primary" size="lg" className="w-full" disabled={busy || !!available} icon={busy ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />} onClick={() => void analyze()}>
            {busy ? 'Đang ước tính… (10–30 giây)' : 'Ước tính bằng AI'}
          </Button>
        </>
      )}

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {rows && rows.length > 0 && (
        <>
          <p className="text-[12px] text-ink-3">Kiểm tra và sửa từng món trước khi thêm. Đổi số lượng thì calo và macro tự tính lại.{notes ? ` AI lưu ý: ${notes}` : ''}</p>
          <ul className="flex flex-col gap-2">
            {rows.map((r, i) => (
              <li key={i} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center gap-2">
                  <input aria-label="Tên món" value={r.item.name} onChange={(e) => patch(i, { name: e.target.value })} className="h-10 min-w-0 flex-1 rounded-xl border border-white/12 bg-navy-900/60 px-2.5 text-base text-ink outline-none focus:border-accent" />
                  <span className={cn('shrink-0 rounded-pill px-2 py-0.5 text-[11px]', r.item.confidence >= 0.7 ? 'bg-success/15 text-success' : r.item.confidence >= 0.4 ? 'bg-warning/15 text-warning' : 'bg-danger/15 text-danger')} title="Độ chắc chắn của AI">
                    {Math.round(r.item.confidence * 100)}%
                  </span>
                  <button type="button" aria-label={`Bỏ ${r.item.name}`} onClick={() => setRows(rows.filter((_, k) => k !== i))} className="grid size-10 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-white/8"><X size={16} /></button>
                </div>
                <div className="mt-2 grid grid-cols-[1fr_auto] items-center gap-2">
                  <label className="flex items-center gap-2 text-sm text-ink-2">
                    <input aria-label={`Số lượng ${r.item.name}`} inputMode="decimal" value={r.qty} onChange={(e) => setQty(i, e.target.value)} className="h-10 w-20 rounded-xl border border-white/12 bg-navy-900/60 px-2.5 text-center text-base text-ink tabular outline-none focus:border-accent" />
                    {r.item.unit}
                  </label>
                  <label className="flex items-center gap-1.5 text-sm text-ink-3">
                    <input aria-label={`Calo ${r.item.name}`} inputMode="numeric" value={String(r.item.calories)} onChange={(e) => { const v = parseNumber(e.target.value); if (typeof v === 'number' && v >= 0 && v <= 5000) patch(i, { calories: Math.round(v) }) }} className="h-10 w-20 rounded-xl border border-white/12 bg-navy-900/60 px-2.5 text-center text-base text-ink tabular outline-none focus:border-accent" />
                    kcal
                  </label>
                </div>
                <p className="mt-1.5 text-[12px] text-ink-3 tabular">P {formatNumber(r.item.protein_g, 1)}g · C {formatNumber(r.item.carbs_g, 1)}g · F {formatNumber(r.item.fat_g, 1)}g</p>
              </li>
            ))}
          </ul>
          <Button variant="primary" size="lg" className="w-full" disabled={busy || valid.length === 0} onClick={() => void add()}>
            Thêm {valid.length} món · {formatNumber(total)} kcal (ước tính)
          </Button>
          <button type="button" onClick={() => setRows(null)} className="min-h-11 text-sm text-ink-3">Phân tích lại</button>
        </>
      )}
      <p className="text-[12px] text-ink-3">Ảnh chỉ được gửi tới AI (Gemini hoặc Claude) để ước tính, app không lưu lại. Bản Gemini miễn phí có thể được Google dùng để cải thiện sản phẩm. Kết quả luôn gắn nhãn "ước tính" và có thể sai 20–40%.</p>
    </div>
  )
}
