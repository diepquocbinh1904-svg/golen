import { useRef, useState, type ChangeEvent } from 'react'
import { CloudUpload, Download, LogIn, LogOut, RefreshCw, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/authContext'
import { useSyncStatus, useToday } from '../../hooks/useData'
import { discardFailed, retryFailed, syncNow } from '../../data/sync'
import { backupFileName, exportBackup, parseBackup, restoreBackup } from '../../services/backup'
import { SyncStatus } from '../layout/SyncStatus'
import { Button } from '../ui/Button'
import { GlassCard } from '../ui/GlassCard'
import { useToast } from '../ui/toastContext'

const TABLE_LABEL: Record<string, string> = { profiles: 'Hồ sơ', goal_phases: 'Mục tiêu', nutrition_goals: 'Mục tiêu dinh dưỡng', body_logs: 'Cân nặng / số đo' }

export function AccountSection() {
  const { status, user, cloudAvailable, signOut } = useAuth()
  const s = useSyncStatus()
  const navigate = useNavigate()
  const toast = useToast()

  async function handleSignOut() {
    const unsynced = s.pending + s.failed.length
    const msg = unsynced
      ? `Còn ${unsynced} mục CHƯA lưu lên mây. Đăng xuất sẽ xoá chúng khỏi máy này và không khôi phục được. Vẫn đăng xuất?`
      : 'Đăng xuất? Dữ liệu trên máy này sẽ được xoá (dữ liệu trên mây vẫn còn).'
    if (!confirm(msg)) return
    await signOut()
    toast('Đã đăng xuất.')
  }

  return (
    <GlassCard title="Tài khoản & đồng bộ">
      <div id="sync" className="flex flex-col gap-4">
        <SyncStatus className="text-sm" />

        {status === 'signed_in' && (
          <>
            <p className="text-sm text-ink-2">Đăng nhập: <b className="text-ink">{user?.email}</b></p>
            <div className="flex flex-wrap gap-2">
              <Button icon={<RefreshCw size={16} />} onClick={() => void syncNow()}>Đồng bộ ngay</Button>
              <Button variant="ghost" icon={<LogOut size={16} />} onClick={handleSignOut}>Đăng xuất</Button>
            </div>
          </>
        )}

        {status === 'local' && (
          <div className="rounded-2xl border border-warning/30 bg-warning/8 p-4 text-sm text-ink-2">
            <p className="mb-3">
              Dữ liệu đang chỉ nằm trên thiết bị này. {cloudAvailable ? 'Đăng nhập để sao lưu và xem trên thiết bị khác — mọi thứ đã ghi sẽ được chuyển lên tài khoản.' : 'Chưa cấu hình Supabase (xem docs/SETUP-SUPABASE.md).'}
            </p>
            {cloudAvailable && <Button variant="primary" icon={<LogIn size={16} />} onClick={() => navigate('/login')}>Đăng nhập / tạo tài khoản</Button>}
          </div>
        )}

        <BackupBlock />

        {s.failed.length > 0 && (
          <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/8 p-4 text-sm">
            <p className="mb-2 font-medium text-danger">{s.failed.length} thay đổi bị máy chủ từ chối</p>
            <ul className="mb-3 list-disc pl-5 text-ink-2">
              {s.failed.slice(0, 5).map((f) => (
                <li key={f.seq}>{TABLE_LABEL[f.table] ?? f.table}: {f.error}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button icon={<CloudUpload size={16} />} onClick={() => void retryFailed()}>Thử lại</Button>
              <Button variant="ghost" onClick={() => confirm('Bỏ các thay đổi này và lấy lại bản trên mây?') && void discardFailed()}>Bỏ thay đổi</Button>
            </div>
          </div>
        )}
      </div>
    </GlassCard>
  )
}

function BackupBlock() {
  const { today } = useToday()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      const b = await exportBackup()
      const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }))
      const a = Object.assign(document.createElement('a'), { href: url, download: backupFileName(today) })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast(`Đã tải file sao lưu (${b.tables.body_logs.length} lần ghi, ${b.tables.goal_phases.length} mục tiêu).`)
    } catch (err) {
      toast(`Không tạo được file sao lưu: ${(err as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function restore(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again
    if (!file) return
    setBusy(true)
    try {
      const b = parseBackup(await file.text())
      const t = b.tables
      const when = new Date(b.exported_at).toLocaleString('vi-VN')
      const ok = confirm(
        `Khôi phục file sao lưu ngày ${when}?

${t.body_logs.length} lần ghi cân/số đo, ${t.goal_phases.length} mục tiêu, ${t.nutrition_goals.length} mục tiêu dinh dưỡng.

Dữ liệu sẽ được gộp vào: mục nào trên máy mới hơn thì giữ nguyên, không bị ghi đè.`,
      )
      if (!ok) return
      const r = await restoreBackup(b)
      toast(r.added + r.updated === 0 ? 'Không có gì mới để khôi phục, dữ liệu trên máy đã mới hơn.' : `Đã khôi phục: thêm ${r.added}, cập nhật ${r.updated}, giữ nguyên ${r.skipped}.`)
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-surface-2/60 p-4 text-sm">
      <p className="mb-1 font-medium text-ink">Sao lưu & khôi phục</p>
      <p className="mb-3 text-ink-2">Tải toàn bộ hồ sơ, mục tiêu và cân nặng về một file JSON. Giữ file này để khôi phục khi đổi máy hoặc lỡ xoá.</p>
      <div className="flex flex-wrap gap-2">
        <Button icon={<Download size={16} />} onClick={() => void download()} disabled={busy}>Tải file sao lưu</Button>
        <Button variant="ghost" icon={<Upload size={16} />} onClick={() => fileRef.current?.click()} disabled={busy}>Khôi phục từ file</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void restore(e)} />
      </div>
    </div>
  )
}
