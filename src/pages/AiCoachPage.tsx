import { useState } from 'react'
import { AlertTriangle, Apple, Check, CloudOff, Dumbbell, LineChart, Loader2, ShieldAlert, Sparkles, Stethoscope, X, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../app/authContext'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { GlassCard } from '../components/ui/GlassCard'
import { Sheet } from '../components/ui/Sheet'
import { useToast } from '../components/ui/toastContext'
import { useAiReports, useBodyLogs, useExercises, useGoals, useNutritionData, useNutritionTargets, useProfile, useToday, useWorkoutData } from '../hooks/useData'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { cn } from '../lib/cn'
import { formatNumber } from '../lib/format'
import { localDate } from '../lib/dates'
import { ADVISOR_TITLE, ADVISORS, buildSnapshot, CONFIDENCE_LABEL, decideRecommendation, requestReport } from '../services/aiCoach'
import type { AdvisorRole, AiReport } from '../types/domain'

const ICON: Record<AdvisorRole, LucideIcon> = { general: LineChart, nutrition: Apple, coach: Dumbbell, health: Stethoscope }

export function AiCoachPage() {
  const { status } = useAuth()
  const online = useOnlineStatus()
  const { today, tz } = useToday()
  const profile = useProfile()
  const goals = useGoals()
  const targets = useNutritionTargets()
  const bodyLogs = useBodyLogs()
  const workouts = useWorkoutData()
  const exercises = useExercises()
  const nutrition = useNutritionData()
  const reports = useAiReports()
  const toast = useToast()
  const [role, setRole] = useState<AdvisorRole>('general')
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<AiReport | null>(null)

  const goal = goals?.find((g) => g.status === 'active') ?? null
  const ready = profile && goals && targets && bodyLogs && workouts && exercises && nutrition && reports
  const signedIn = status === 'signed_in'

  async function ask() {
    if (!ready) return
    setBusy(true)
    setError(null)
    try {
      const sex = localStorage.getItem('golen.sex') === 'female' ? 'female' : localStorage.getItem('golen.sex') === 'male' ? 'male' : null
      const snapshot = buildSnapshot({ profile, sex, goal, targets, bodyLogs, workouts, exercises, nutrition, today, tz })
      const report = await requestReport(role, snapshot, question.trim() || null, goal?.id ?? null)
      setQuestion('')
      setOpen(report)
    } catch (err) {
      setError((err as Error).message)
      toast((err as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader eyebrow="AI Coach" title="Đội cố vấn AI" />

      <div className="surface mb-4 flex gap-3 rounded-card border-warning/30 p-4 text-sm leading-relaxed text-ink-2">
        <ShieldAlert className="mt-0.5 shrink-0 text-warning" size={20} aria-hidden />
        <p>
          AI <b className="text-ink">không phải bác sĩ</b>, không chẩn đoán và không thay thế chỉ định điều trị. Mọi đề xuất đều nêu căn cứ và chỉ áp dụng khi bạn bấm đồng ý.
          Khi phân tích, dữ liệu 4 tuần gần nhất (cân nặng, ăn uống, buổi tập, bệnh nền bạn khai) được gửi tới AI (Gemini của Google hoặc Claude của Anthropic) qua máy chủ của bạn. Bản Gemini miễn phí có thể được Google dùng để cải thiện sản phẩm.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:gap-5">
        <GlassCard title="Hỏi cố vấn">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Chọn cố vấn">
            {ADVISORS.map((a) => {
              const Icon = ICON[a.role]
              return (
                <button
                  key={a.role}
                  type="button"
                  role="radio"
                  aria-checked={role === a.role}
                  onClick={() => setRole(a.role)}
                  className={cn('flex min-h-24 flex-col items-start gap-1 rounded-2xl border p-3 text-left transition', role === a.role ? 'border-accent/60 bg-accent/15' : 'border-white/10 bg-white/5 hover:bg-white/8')}
                >
                  <Icon size={18} className="text-accent-bright" aria-hidden />
                  <span className="text-[15px] font-semibold leading-tight">{a.title}</span>
                  <span className="text-[12px] leading-snug text-ink-3">{a.blurb}</span>
                </button>
              )
            })}
          </div>

          <label className="mt-4 flex flex-col gap-1.5 text-sm text-ink-2">
            Câu hỏi thêm (không bắt buộc)
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Ví dụ: Tuần sau đi công tác 3 ngày, nên tập và ăn thế nào?"
              className="rounded-2xl border border-white/12 bg-navy-900/60 px-3 py-2.5 text-base text-ink outline-none placeholder:text-ink-3 focus:border-accent"
            />
          </label>

          {!signedIn ? (
            <p className="mt-4 flex items-start gap-2 text-sm text-ink-2">
              <CloudOff size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden /> AI Coach chạy trên máy chủ nên cần đăng nhập tài khoản. <Link to="/settings" className="text-accent-bright">Đăng nhập</Link>
            </p>
          ) : !online ? (
            <p className="mt-4 flex items-start gap-2 text-sm text-ink-2"><CloudOff size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden /> Đang offline. AI Coach cần mạng; dữ liệu của bạn vẫn lưu bình thường.</p>
          ) : null}
          {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}

          <Button variant="primary" size="lg" className="mt-4 w-full" icon={busy ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />} disabled={!ready || busy || !signedIn || !online} onClick={() => void ask()}>
            {busy ? 'Đang phân tích… (có thể mất 30–60 giây)' : `Phân tích với ${ADVISOR_TITLE[role].toLowerCase()}`}
          </Button>
        </GlassCard>

        <GlassCard title="Báo cáo đã có">
          {!reports || reports.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-3">Chưa có báo cáo nào. Ghi cân, ăn và tập vài ngày để AI có đủ dữ liệu.</p>
          ) : (
            <ul className="-mx-2">
              {reports.slice(0, 30).map((r) => {
                const pending = r.recommendations.filter((x) => x.status === 'pending').length
                const Icon = ICON[r.advisor_role]
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => setOpen(r)} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/5">
                      <Icon size={18} className="shrink-0 text-accent-bright" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium">{ADVISOR_TITLE[r.advisor_role]}</span>
                        <span className="block truncate text-[12px] text-ink-3">{localDate(r.created_at, tz).split('-').reverse().join('/')} · {r.analysis.summary}</span>
                      </span>
                      {pending > 0 && <Badge tone="accent">{pending} chờ duyệt</Badge>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </GlassCard>
      </div>

      <ReportSheet report={open && reports ? (reports.find((r) => r.id === open.id) ?? open) : null} onClose={() => setOpen(null)} goalPhaseId={goal?.id ?? null} today={today} />
    </>
  )
}

function ReportSheet({ report, onClose, goalPhaseId, today }: { report: AiReport | null; onClose: () => void; goalPhaseId: string | null; today: string }) {
  const toast = useToast()
  async function decide(i: number, accept: boolean) {
    if (!report) return
    try {
      await decideRecommendation(report, i, accept, { goalPhaseId, today })
      const rec = report.recommendations[i]
      toast(accept ? (rec.proposed_targets ? 'Đã áp dụng mục tiêu mới từ hôm nay.' : 'Đã ghi nhận. Làm theo trong tuần này nhé.') : 'Đã bỏ qua đề xuất.')
    } catch (err) {
      toast(`Không lưu được: ${(err as Error).message}`, 'error')
    }
  }

  const a = report?.analysis
  return (
    <Sheet open={report !== null} onClose={onClose} title={report ? ADVISOR_TITLE[report.advisor_role] : ''}>
      {report && a && (
        <div className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pr-1">
          <div className="flex flex-wrap gap-2">
            <Badge tone={a.confidence === 'high' ? 'success' : a.confidence === 'medium' ? 'accent' : 'warning'}>{CONFIDENCE_LABEL[a.confidence]}</Badge>
            <Badge>{report.period_start.split('-').reverse().join('/')} – {report.period_end.split('-').reverse().join('/')}</Badge>
          </div>
          {a.question && <p className="text-sm text-ink-3">Bạn hỏi: “{a.question}”</p>}
          <p className="text-[15px] leading-relaxed">{a.summary}</p>

          {a.red_flags.length > 0 && (
            <section className="rounded-2xl border border-danger/40 bg-danger/10 p-3">
              <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-danger"><AlertTriangle size={16} aria-hidden /> Dừng tập và đi khám nếu có</h3>
              <ul className="list-disc pl-5 text-sm text-ink-2">{a.red_flags.map((f) => <li key={f}>{f}</li>)}</ul>
            </section>
          )}

          {a.observations.length > 0 && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-2 uppercase">Quan sát</h3>
              <ul className="flex flex-col gap-2">
                {a.observations.map((o, i) => (
                  <li key={i} className="rounded-2xl bg-white/5 px-3 py-2.5 text-sm">
                    {o.text}
                    <span className="mt-1 block text-[12px] text-ink-3">Căn cứ: {o.evidence}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.recommendations.length > 0 && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-2 uppercase">Đề xuất</h3>
              <ul className="flex flex-col gap-2">
                {report.recommendations.map((r, i) => (
                  <li key={i} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <p className="font-medium">{r.title}</p>
                    <p className="mt-1 text-sm whitespace-pre-line text-ink-2">{r.detail}</p>
                    {r.proposed_targets && (
                      <p className="mt-2 rounded-xl bg-accent/10 px-3 py-2 text-sm tabular">
                        Mục tiêu mới: <b>{formatNumber(r.proposed_targets.calorie_target)} kcal</b> · P {r.proposed_targets.protein_target_g}g · C {r.proposed_targets.carbs_target_g}g · F {r.proposed_targets.fat_target_g}g
                      </p>
                    )}
                    {r.status === 'pending' ? (
                      <div className="mt-3 flex gap-2">
                        <Button variant="primary" icon={<Check size={16} />} onClick={() => void decide(i, true)}>{r.proposed_targets ? 'Áp dụng' : 'Đồng ý'}</Button>
                        <Button variant="ghost" icon={<X size={16} />} onClick={() => void decide(i, false)}>Bỏ qua</Button>
                      </div>
                    ) : (
                      <p className={cn('mt-2 text-[12px]', r.status === 'accepted' ? 'text-success' : 'text-ink-3')}>{r.status === 'accepted' ? '✓ Đã đồng ý' : 'Đã bỏ qua'}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {a.missing_data.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-[13px] font-semibold tracking-wide text-ink-2 uppercase">Dữ liệu còn thiếu</h3>
              <ul className="list-disc pl-5 text-sm text-ink-3">{a.missing_data.map((m) => <li key={m}>{m}</li>)}</ul>
            </section>
          )}
          <p className="text-[12px] text-ink-3">Xem lại: {a.next_review}{report.model_name ? ` · ${report.model_name}` : ''}</p>
        </div>
      )}
    </Sheet>
  )
}
