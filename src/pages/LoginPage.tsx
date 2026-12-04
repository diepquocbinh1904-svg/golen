import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Mail } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../app/auth'
import { AppBackground } from '../components/layout/AppBackground'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { useOnlineStatus } from '../hooks/useOnlineStatus'

export function LoginPage() {
  const { signIn, signUp, continueLocally, status } = useAuth()
  const navigate = useNavigate()
  useEffect(() => {
    if (status === 'signed_in') navigate('/', { replace: true })
  }, [status, navigate])
  const online = useOnlineStatus()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setInfo(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Nhập email hợp lệ.')
    if (password.length < 8) return setError('Mật khẩu cần ít nhất 8 ký tự.')
    setBusy(true)
    const res = mode === 'signin' ? await signIn(email.trim(), password) : await signUp(email.trim(), password)
    setBusy(false)
    if (res === 'CHECK_EMAIL') {
      setInfo('Đã gửi email xác nhận. Bấm link trong email rồi quay lại đăng nhập.')
      setMode('signin')
    } else if (res) setError(res)
  }

  return (
    <div className="flex min-h-dvh flex-col justify-end px-4 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] md:items-center md:justify-center">
      <AppBackground />
      <div className="mb-auto pt-10 md:mb-8 md:pt-0">
        <img src="/favicon.svg" alt="" className="mb-5 size-16 rounded-2xl shadow-[0_0_40px_rgb(76_141_255/0.45)]" />
        <h1 className="font-display text-4xl leading-tight font-semibold">
          Gym Tracker
          <br />
          <span className="text-accent-bright">của riêng bạn.</span>
        </h1>
        <p className="mt-3 max-w-sm text-ink-2">Ghi trên iPhone, xem trên máy tính. Dữ liệu được lưu và đồng bộ an toàn.</p>
      </div>

      <form onSubmit={submit} noValidate className="glass-strong w-full rounded-[28px] p-5 md:max-w-md">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/25 md:hidden" aria-hidden />
        <h2 className="mb-1 text-center font-display text-2xl font-semibold">{mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}</h2>
        <p className="mb-5 text-center text-sm text-ink-2">{mode === 'signin' ? 'Tiếp tục hành trình của bạn' : 'Chỉ mất 30 giây'}</p>
        <div className="flex flex-col gap-3">
          <Field label="Email" type="email" inputMode="email" autoComplete="email" placeholder="ban@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field
            label="Mật khẩu"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            placeholder="Ít nhất 8 ký tự"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        {info && <p role="status" className="mt-3 flex gap-2 text-sm text-success"><Mail size={16} className="mt-0.5 shrink-0" />{info}</p>}
        {!online && <p className="mt-3 text-sm text-warning">Đang offline. Đăng nhập cần có mạng.</p>}
        <Button type="submit" variant="primary" size="lg" className="mt-5 w-full" disabled={busy || !online} trailingIcon={<ArrowRight size={18} />}>
          {busy ? 'Đang xử lý…' : mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}
        </Button>
        <p className="mt-4 text-center text-sm text-ink-2">
          {mode === 'signin' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
          <button type="button" className="font-medium text-accent-bright" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
            {mode === 'signin' ? 'Tạo tài khoản' : 'Đăng nhập'}
          </button>
        </p>
        <button type="button" onClick={() => { continueLocally(); navigate('/', { replace: true }) }}className="mt-3 w-full text-center text-[13px] text-ink-3 underline-offset-2 hover:underline">
          Dùng trên máy này, chưa đồng bộ
        </button>
      </form>
    </div>
  )
}
