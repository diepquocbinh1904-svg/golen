import { useMemo, useState } from 'react'
import { Pencil, Plus, Scale, Trash2 } from 'lucide-react'
import { BodyLogSheet } from '../components/body/BodyLogSheet'
import { ProgressPhotos } from '../components/photos/ProgressPhotos'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button, IconButton } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Segmented } from '../components/ui/FormControls'
import { GlassCard } from '../components/ui/GlassCard'
import { useToast } from '../components/ui/toastContext'
import { TrendChart } from '../components/ui/TrendChart'
import { useBodyLogs, useGoals, useToday } from '../hooks/useData'
import { formatKg, formatNumber, formatSigned, formatTime } from '../lib/format'
import { localDate } from '../lib/dates'
import { BODY_FAT_METHOD_LABEL, dailyWeights, deleteBodyLog, weightSummary } from '../services/bodyLogs'
import type { BodyLog } from '../types/domain'

type Range = '7' | '30' | '90' | '365'
const RANGES: Array<{ value: Range; label: string }> = [
  { value: '7', label: '7 ngày' },
  { value: '30', label: '1 tháng' },
  { value: '90', label: '3 tháng' },
  { value: '365', label: '1 năm' },
]

export function ProgressPage() {
  const logs = useBodyLogs()
  const goal = useGoals()?.find((g) => g.status === 'active') ?? null
  const { today, tz } = useToday()
  const toast = useToast()
  const [range, setRange] = useState<Range>('30')
  const [editing, setEditing] = useState<BodyLog | null | 'new'>(null)

  const points = useMemo(() => {
    if (!logs) return []
    const days = Number(range)
    const daily = dailyWeights(logs, today, days, tz)
    // label sparsely so long ranges stay readable
    const every = days <= 7 ? 1 : Math.ceil(days / 6)
    return daily.map((d, i) => ({ label: i % every === 0 || i === days - 1 ? d.date.slice(5).split('-').reverse().join('/') : '', value: d.value }))
  }, [logs, range, today, tz])

  const summary = logs ? weightSummary(logs, today, tz) : null
  const recorded = points.filter((p) => p.value != null).length

  async function remove(log: BodyLog) {
    if (!confirm('Xoá lần ghi này? Bạn có thể ghi lại bất cứ lúc nào.')) return
    try {
      await deleteBodyLog(log.id)
      toast('Đã xoá.')
    } catch (err) {
      toast(`Không xoá được: ${(err as Error).message}`, 'error')
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Tiến độ"
        title="Cân nặng & số đo"
        action={<Button variant="accent" icon={<Plus size={18} />} onClick={() => setEditing('new')}>Ghi</Button>}
      />

      {logs && logs.length === 0 ? (
        <GlassCard>
          <EmptyState
            icon={Scale}
            title="Ghi cân nặng đầu tiên"
            body="Cân vào cùng một thời điểm mỗi ngày (sáng, sau khi đi vệ sinh, trước khi ăn) để xu hướng chính xác nhất."
            action={<Button variant="primary" onClick={() => setEditing('new')}>Ghi cân nặng</Button>}
          />
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:gap-5">
          <GlassCard title="Xu hướng cân nặng">
            <Segmented label="Khoảng thời gian" options={RANGES} value={range} onChange={setRange} />
            <div className="mt-5">
              <TrendChart points={points} height={160} target={goal?.target_weight_kg} summary={`Cân nặng ${range} ngày qua, ${recorded} ngày có ghi`} />
            </div>
            <p className="mt-3 text-[12px] text-ink-3">{recorded}/{range} ngày có ghi. Ngày không ghi để trống, không tự ước lượng.</p>
            {summary && (
              <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-white/8 pt-4 text-center">
                <div>
                  <dt className="text-[12px] text-ink-3">Mới nhất</dt>
                  <dd className="font-display text-xl font-semibold tabular">{summary.latest?.weight_kg != null ? formatKg(summary.latest.weight_kg) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-3">TB 7 ngày</dt>
                  <dd className="font-display text-xl font-semibold tabular">{summary.avg7 != null ? formatKg(summary.avg7) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-3">So với tuần trước</dt>
                  <dd className="font-display text-xl font-semibold tabular">{summary.change7 != null ? formatSigned(summary.change7) : '—'}</dd>
                </div>
              </dl>
            )}
          </GlassCard>

          <GlassCard title="Lịch sử">
            <ul className="divide-y divide-white/6">
              {logs?.slice(0, 60).map((l) => (
                <li key={l.id} className="flex min-h-14 items-center gap-3 py-2">
                  <div className="w-16 shrink-0 text-[12px] leading-tight text-ink-3 tabular">
                    {localDate(l.recorded_at, tz).split('-').reverse().slice(0, 2).join('/')}
                    <br />
                    {formatTime(new Date(l.recorded_at), tz)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium tabular">{l.weight_kg != null ? `${formatKg(l.weight_kg)} kg` : 'Số đo'}</p>
                    <p className="truncate text-[12px] text-ink-3">
                      {[
                        l.body_fat_pct != null && `BF ${formatNumber(l.body_fat_pct, 1)}% (${BODY_FAT_METHOD_LABEL[l.body_fat_method ?? 'unknown']})`,
                        l.waist_cm != null && `Eo ${formatNumber(l.waist_cm, 1)}`,
                        l.notes,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  {l.weight_kg == null && <Badge>Số đo</Badge>}
                  <IconButton label="Sửa" onClick={() => setEditing(l)}><Pencil size={16} /></IconButton>
                  <IconButton label="Xoá" onClick={() => void remove(l)}><Trash2 size={16} /></IconButton>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      )}

      <div className="mt-4 xl:mt-5">
        <ProgressPhotos />
      </div>

      <BodyLogSheet open={editing !== null} log={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
    </>
  )
}
