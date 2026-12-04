import { useMemo, useState, type FormEvent } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import { useJustOpened } from '../../hooks/useJustOpened'
import { cn } from '../../lib/cn'
import { createCustomExercise, exerciseName, MUSCLE_FILTERS, MUSCLE_LABEL, searchExercises } from '../../services/workouts'
import type { Exercise, MuscleGroup } from '../../types/domain'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { SelectField } from '../ui/FormControls'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/toastContext'

/** Pick one or more exercises to add to the session (in tap order). */
export function ExercisePicker({ open, onClose, exercises, onPick }: { open: boolean; onClose: () => void; exercises: Map<string, Exercise>; onPick: (ids: string[]) => void }) {
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState({ name: '', muscle: 'chest' as MuscleGroup, type: 'isolation' as 'compound' | 'isolation' })
  const [nameError, setNameError] = useState<string>()

  if (useJustOpened(open)) {
    setQuery('')
    setFilter(null)
    setPicked([])
    setCreating(false)
  }

  const list = useMemo(
    () =>
      searchExercises([...exercises.values()], query, filter).sort(
        (a, b) => Number(b.is_custom) - Number(a.is_custom) || exerciseName(a).localeCompare(exerciseName(b), 'vi'),
      ),
    [exercises, query, filter],
  )

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!draft.name.trim()) return setNameError('Đặt tên cho bài tập.')
    try {
      const ex = await createCustomExercise({ name: draft.name, primary_muscle: draft.muscle, equipment: null, movement_type: draft.type })
      setPicked((p) => [...p, ex.id])
      setCreating(false)
      setDraft({ ...draft, name: '' })
      toast(`Đã tạo "${ex.name}".`)
    } catch (err) {
      toast(`Không tạo được: ${(err as Error).message}`, 'error')
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Thêm bài tập">
      {creating ? (
        <form onSubmit={create} noValidate className="flex flex-col gap-4">
          <Field label="Tên bài tập" value={draft.name} error={nameError} placeholder="Ví dụ: Đẩy ngực máy Hammer" onChange={(e) => { setDraft({ ...draft, name: e.target.value }); setNameError(undefined) }} />
          <SelectField label="Nhóm cơ chính" value={draft.muscle} onChange={(e) => setDraft({ ...draft, muscle: e.target.value as MuscleGroup })}>
            {Object.entries(MUSCLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </SelectField>
          <SelectField label="Loại bài" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as 'compound' | 'isolation' })}>
            <option value="compound">Bài đa khớp (nghỉ 2 phút)</option>
            <option value="isolation">Bài đơn khớp (nghỉ 90 giây)</option>
          </SelectField>
          <div className="flex gap-2">
            <Button variant="ghost" size="lg" onClick={() => setCreating(false)}>Quay lại</Button>
            <Button type="submit" variant="primary" size="lg" className="flex-1">Tạo bài</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex min-h-12 items-center gap-2 rounded-2xl border border-white/12 bg-navy-900/60 px-3 focus-within:border-accent">
            <Search size={18} className="text-ink-3" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm: đẩy ngực, squat, curl…"
              aria-label="Tìm bài tập"
              className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3"
            />
          </label>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Lọc theo nhóm cơ">
            {MUSCLE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(filter === f.value ? null : f.value)}
                className={cn('min-h-10 shrink-0 rounded-pill border px-3.5 text-sm', filter === f.value ? 'border-accent/60 bg-accent/20 text-ink' : 'border-white/12 bg-white/5 text-ink-2')}
              >
                {f.label}
              </button>
            ))}
          </div>

          <ul className="-mx-2 max-h-[46dvh] overflow-y-auto md:max-h-[50vh]">
            {list.map((e) => {
              const on = picked.includes(e.id)
              return (
                <li key={e.id}>
                  <button type="button" aria-pressed={on} onClick={() => toggle(e.id)} className={cn('flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-white/5', on && 'bg-accent/12')}>
                    <span className={cn('grid size-7 shrink-0 place-items-center rounded-full border text-[12px] font-semibold', on ? 'border-accent bg-accent text-white' : 'border-white/20 text-transparent')}>
                      {on ? picked.indexOf(e.id) + 1 : <Check size={14} />}
                    </span>
                    <span className="flex-1">
                      <span className="block text-[15px] leading-snug">{exerciseName(e)}</span>
                      <span className="block text-[12px] text-ink-3">
                        {MUSCLE_LABEL[e.primary_muscle]}
                        {e.is_custom ? ' · bài của bạn' : e.name_vi && e.name_vi !== e.name ? ` · ${e.name}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
            {list.length === 0 && <li className="px-2 py-6 text-center text-sm text-ink-3">Không thấy bài nào. Thử từ khác hoặc tạo bài riêng.</li>}
          </ul>

          <button type="button" onClick={() => { setDraft({ ...draft, name: query }); setCreating(true) }} className="flex min-h-11 items-center gap-2 self-start rounded-pill px-2 text-sm text-accent-bright">
            <Plus size={16} aria-hidden /> Tạo bài tập riêng
          </button>
          <Button variant="primary" size="lg" className="w-full" disabled={!picked.length} onClick={() => { onPick(picked); onClose() }}>
            {picked.length ? `Thêm ${picked.length} bài` : 'Chọn bài để thêm'}
          </Button>
        </div>
      )}
    </Sheet>
  )
}
