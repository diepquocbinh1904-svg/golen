import { CloudUpload, LogIn, LogOut, RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/auth'
import { useSyncStatus } from '../../hooks/useData'
import { discardFailed, retryFailed, syncNow } from '../../data/sync'
import { SyncStatus } from '../layout/SyncStatus'
import { Button } from '../ui/Button'
import { GlassCard } from '../ui/GlassCard'
import { useToast } from '../ui/Toast'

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
