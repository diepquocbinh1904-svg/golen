import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, Mail } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../app/authContext'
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
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string; confirm?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isSignup = mode === 'signup'

  function switchMode() {
    setMode(isSignup ? 'signin' : 'signup')
    setConfirm('')
    setFieldErrors({})
    setError(null)
    setInfo(null)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setInfo(null)
    const errs: typeof fieldErrors = {}
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) errs.email = 'Nhập email hợp lệ.'
    if (password.length < 8) errs.password = 'Mật khẩu cần ít nhất 8 ký tự.'
    if (isSignup && confirm !== password) errs.confirm = 'Mật khẩu nhập lại không khớp.'
    setFieldErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    const res = isSignup ? await signUp(email.trim(), password) : await signIn(email.trim(), password)
    setBusy(false)
    if (res === 'CHECK_EMAIL') {
      setInfo('Đã gửi email xác nhận. Bấm link trong email rồi quay lại đăng nhập.')
      setMode('signin')
      setConfirm('')
    } else if (res) setError(res)
  }

  const eye = (
    <button
      type="button"
      onClick={() => setShowPw((v) => !v)}
      aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
      className="-mr-2 ml-2 grid size-9 shrink-0 place-items-center rounded-full text-ink-3 hover:text-ink"
    >
      {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  )

  return (
    <div className="flex min-h-dvh flex-col justify-end px-4 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] md:items-center md:justify-center">
      <AppBackground />
      <div className="mb-auto pt-10 md:mb-8 md:pt-0">
        <img src="/favicon.svg" alt="" className="mb-5 size-16 rounded-2xl shadow-[0_0_40px_rgb(76_141_255/0.45)]" />
        <h1 className="font-display text-4xl leading-tight font-semibold">
          Golen
          <br />
          <span className="text-accent-bright">cố lên mỗi ngày.</span>
        </h1>
        <p className="mt-3 max-w-sm text-ink-2">Ghi cân nặng, theo dõi tiến độ, giữ chuỗi kỷ luật. Dùng trên iPhone và máy tính, có mạng hay không cũng được.</p>
      </div>

      <form onSubmit={submit} noValidate className="glass-strong w-full rounded-[28px] p-5 md:max-w-md">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/25 md:hidden" aria-hidden />
        <h2 className="mb-1 text-center font-display text-2xl font-semibold">{isSignup ? 'Tạo tài khoản' : 'Đăng nhập'}</h2>
        <p className="mb-5 text-center text-sm text-ink-2">
          {isSignup ? 'Tài khoản giúp lưu và đồng bộ dữ liệu giữa iPhone và máy tính' : 'Tiếp tục hành trình của bạn'}
        </p>
        <div className="flex flex-col gap-3">
          <Field
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="ban@email.com"
            value={email}
            error={fieldErrors.email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label="Mật khẩu"
            type={showPw ? 'text' : 'password'}
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            placeholder="Ít nhất 8 ký tự"
            value={password}
            error={fieldErrors.password}
            hint={isSignup ? 'Dùng mật khẩu mới, không trùng với tài khoản khác.' : undefined}
            trailing={eye}
            onChange={(e) => setPassword(e.target.value)}
          />
          {isSignup && (
            <Field
              label="Nhập lại mật khẩu"
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Nhập lại đúng mật khẩu trên"
              value={confirm}
              error={fieldErrors.confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        {info && <p role="status" className="mt-3 flex gap-2 text-sm text-success"><Mail size={16} className="mt-0.5 shrink-0" />{info}</p>}
        {!online && <p className="mt-3 text-sm text-warning">Đang offline. Đăng nhập cần có mạng.</p>}
        <Button type="submit" variant="primary" size="lg" className="mt-5 w-full" disabled={busy || !online} trailingIcon={<ArrowRight size={18} />}>
          {busy ? 'Đang xử lý…' : isSignup ? 'Tạo tài khoản' : 'Đăng nhập'}
        </Button>
        <p className="mt-4 text-center text-sm text-ink-2">
          {isSignup ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
          <button type="button" className="font-medium text-accent-bright" onClick={switchMode}>
            {isSignup ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        </p>
        <button type="button" onClick={() => { continueLocally(); navigate('/', { replace: true }) }}className="mt-3 w-full text-center text-[13px] text-ink-3 underline-offset-2 hover:underline">
          Dùng trên máy này, chưa đồng bộ
        </button>
      </form>
    </div>
  )
}
