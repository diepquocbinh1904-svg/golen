import { useState, type FormEvent } from 'react'
import { Camera, ImageOff, Lock, Trash2 } from 'lucide-react'
import { useGoals, usePhotoUrl, useProgressPhotos, useToday } from '../../hooks/useData'
import { useJustOpened } from '../../hooks/useJustOpened'
import { fromDateTimeLocalValue, localDate, toDateTimeLocalValue } from '../../lib/dates'
import { addPhoto, comparePair, deletePhoto, groupByDay, PHOTO_CATEGORIES, PHOTO_CATEGORY_LABEL } from '../../services/photos'
import type { PhotoCategory, ProgressPhoto } from '../../types/domain'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Segmented } from '../ui/FormControls'
import { GlassCard } from '../ui/GlassCard'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/toastContext'

const dm = (date: string) => date.split('-').reverse().slice(0, 2).join('/')

export function ProgressPhotos() {
  const photos = useProgressPhotos()
  const { tz } = useToday()
  const [adding, setAdding] = useState(false)
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null)
  const [pose, setPose] = useState<PhotoCategory>('front')

  if (!photos) return <div className="surface h-40 animate-pulse rounded-card" aria-busy="true" />
  const pair = comparePair(photos, pose)
  const groups = groupByDay(photos, tz)

  return (
    <GlassCard title="Ảnh tiến độ" action={<Button variant="accent" icon={<Camera size={16} />} onClick={() => setAdding(true)}>Chụp / thêm</Button>}>
      {photos.length === 0 ? (
        <EmptyState
          icon={Camera}
          title="Chưa có ảnh nào"
          body="Chụp 3 góc (trước, nghiêng, sau) mỗi 2–4 tuần, cùng chỗ, cùng ánh sáng, cùng giờ. Ảnh cho thấy thay đổi mà cân nặng không thấy."
          action={<Button variant="primary" onClick={() => setAdding(true)}>Thêm ảnh đầu tiên</Button>}
        />
      ) : (
        <>
          <Segmented label="Góc chụp để so sánh" options={PHOTO_CATEGORIES} value={pose} onChange={setPose} />
          {pair ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[['Trước', pair.before], ['Gần nhất', pair.after]].map(([label, p]) => {
                const photo = p as ProgressPhoto
                return (
                  <button key={label as string} type="button" onClick={() => setViewing(photo)} className="relative overflow-hidden rounded-2xl bg-white/5 text-left">
                    <Thumb photo={photo} className="aspect-[3/4]" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/90 to-transparent px-3 pt-6 pb-2 text-[12px]">
                      <b className="block text-ink">{label as string}</b>
                      <span className="text-ink-2 tabular">{localDate(photo.captured_at, tz).split('-').reverse().join('/')}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-3">Cần ít nhất 2 ảnh góc "{PHOTO_CATEGORY_LABEL[pose]}" để so sánh trước/sau.</p>
          )}

          <div className="mt-5 flex flex-col gap-4">
            {groups.slice(0, 12).map((g) => (
              <div key={g.date}>
                <p className="mb-2 text-[12px] text-ink-3 tabular">{dm(g.date)}</p>
                <div className="grid grid-cols-4 gap-2">
                  {g.photos.map((p) => (
                    <button key={p.id} type="button" onClick={() => setViewing(p)} aria-label={`Ảnh ${PHOTO_CATEGORY_LABEL[p.photo_category ?? 'other']} ngày ${dm(g.date)}`} className="overflow-hidden rounded-xl bg-white/5">
                      <Thumb photo={p} className="aspect-[3/4]" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="mt-4 flex items-start gap-1.5 text-[12px] text-ink-3">
        <Lock size={12} className="mt-0.5 shrink-0" aria-hidden /> Ảnh riêng tư: lưu trên máy này và thư mục riêng của bạn trên máy chủ, không có đường link công khai.
      </p>

      <AddPhotoSheet open={adding} onClose={() => setAdding(false)} />
      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
    </GlassCard>
  )
}

function Thumb({ photo, className }: { photo: ProgressPhoto; className?: string }) {
  const url = usePhotoUrl(photo)
  if (url === undefined) return <div className={`${className} animate-pulse bg-white/5`} />
  if (url === null) {
    return (
      <div className={`${className} grid place-items-center text-ink-3`} title="Ảnh chưa có trên máy này">
        <ImageOff size={18} aria-hidden />
      </div>
    )
  }
  return <img src={url} alt="" className={`${className} w-full object-cover`} />
}

function AddPhotoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { now, tz } = useToday()
  const goal = useGoals()?.find((g) => g.status === 'active') ?? null
  const toast = useToast()
  const [files, setFiles] = useState<File[]>([])
  const [category, setCategory] = useState<PhotoCategory>('front')
  const [when, setWhen] = useState('')
  const [busy, setBusy] = useState(false)
  if (useJustOpened(open)) {
    setFiles([])
    setCategory('front')
    setWhen(toDateTimeLocalValue(now, tz))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (files.length === 0) return
    const capturedAt = fromDateTimeLocalValue(when, tz) ?? now.toISOString()
    setBusy(true)
    try {
      // several files at once: take them as front / side / back in order when "front" is chosen
      const order: PhotoCategory[] = category === 'front' && files.length > 1 ? ['front', 'side', 'back', 'other'] : [category]
      for (const [i, file] of files.entries()) {
        await addPhoto({ file, category: order[Math.min(i, order.length - 1)], capturedAt, goalPhaseId: goal?.id ?? null, notes: null })
      }
      toast(files.length > 1 ? `Đã lưu ${files.length} ảnh.` : 'Đã lưu ảnh.')
      onClose()
    } catch (err) {
      toast(`Không lưu được ảnh: ${(err as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Thêm ảnh tiến độ">
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className="pressable flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-white/5 px-4 text-center text-sm text-ink-2">
          <Camera size={24} className="text-accent-bright" aria-hidden />
          {files.length ? `Đã chọn ${files.length} ảnh` : 'Chụp ảnh hoặc chọn từ thư viện'}
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </label>
        <Segmented label="Góc chụp" options={PHOTO_CATEGORIES} value={category} onChange={setCategory} />
        {files.length > 1 && category === 'front' && <p className="-mt-2 text-[12px] text-ink-3">Chọn nhiều ảnh: lần lượt gán là Trước, Nghiêng, Sau.</p>}
        <label className="flex flex-col gap-1.5 text-sm text-ink-2">
          Thời điểm chụp
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="h-12 rounded-2xl border border-white/12 bg-navy-900/60 px-3 text-base text-ink" />
        </label>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || files.length === 0}>{busy ? 'Đang lưu…' : 'Lưu ảnh'}</Button>
      </form>
    </Sheet>
  )
}

function PhotoViewer({ photo, onClose }: { photo: ProgressPhoto | null; onClose: () => void }) {
  const { tz } = useToday()
  const toast = useToast()
  const url = usePhotoUrl(photo)
  async function remove() {
    if (!photo || !confirm('Xoá ảnh này? Ảnh sẽ bị xoá cả trên máy chủ.')) return
    await deletePhoto(photo)
    toast('Đã xoá ảnh.')
    onClose()
  }
  const title = photo ? `${PHOTO_CATEGORY_LABEL[photo.photo_category ?? 'other']} · ${localDate(photo.captured_at, tz).split('-').reverse().join('/')}` : ''
  return (
    <Sheet open={photo !== null} onClose={onClose} title={title}>
      {photo && (
        <div className="flex flex-col gap-4">
          {url ? <img src={url} alt={title} className="max-h-[60dvh] w-full rounded-2xl object-contain" /> : <div className="grid h-64 place-items-center text-sm text-ink-3">{url === null ? 'Ảnh chưa tải được (cần mạng).' : 'Đang tải…'}</div>}
          <Button variant="ghost" icon={<Trash2 size={18} />} className="text-danger" onClick={() => void remove()}>Xoá ảnh</Button>
        </div>
      )}
    </Sheet>
  )
}
