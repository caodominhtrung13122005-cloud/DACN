import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
} from 'lucide-react'
import { Alert } from '../../components/ui'
import { authService } from '../../services/api/authService'

type ResetStep = 'request_email' | 'verify_reset' | 'done'

export function ForgotPasswordPage() {
  const navigate = useNavigate()

  const [step, setStep] = useState<ResetStep>('request_email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [errorMessage, setErrorMessage] = useState('')
  const [noticeMessage, setNoticeMessage] = useState('')

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldown])

  const extractApiError = (err: unknown, fallback: string): string => {
    if (axios.isAxiosError(err)) {
      if (!err.response) {
        return 'Không thể kết nối đến máy chủ hệ thống. Vui lòng kiểm tra kết nối mạng và thử lại.'
      }
      const data = err.response.data as
        | { message?: string; errors?: Record<string, string[]> }
        | undefined
      if (data?.errors) {
        const firstErr = Object.values(data.errors).flat()[0]
        if (firstErr) return firstErr
      }
      if (data?.message) return data.message
    }
    return fallback
  }

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setNoticeMessage('')

    const cleanEmail = email.trim()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ đã đăng ký với tài khoản MEKAGREEN.')
      return
    }

    setLoading(true)
    try {
      const res = await authService.requestPasswordResetOtp(cleanEmail)
      setEmail(cleanEmail)
      setNoticeMessage(
        res.message ||
          'Nếu email đã được đăng ký, mã xác nhận 6 số đã được gửi tới hộp thư của bạn (hiệu lực 15 phút).'
      )
      setResendCooldown(60)
      setStep('verify_reset')
    } catch (err: unknown) {
      setErrorMessage(
        extractApiError(err, 'Không thể gửi mã xác nhận lúc này. Vui lòng thử lại sau ít phút.')
      )
    } finally {
      setLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (resending || resendCooldown > 0 || !email.trim()) return
    setErrorMessage('')
    setResending(true)
    try {
      const res = await authService.requestPasswordResetOtp(email.trim())
      setNoticeMessage(
        res.message || 'Đã gửi lại mã xác nhận 6 số mới tới hộp thư của bạn (hiệu lực 15 phút).'
      )
      setOtp('')
      setResendCooldown(60)
    } catch (err: unknown) {
      setErrorMessage(
        extractApiError(err, 'Không thể gửi lại mã lúc này. Vui lòng thử lại sau giây lát.')
      )
    } finally {
      setResending(false)
    }
  }

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage('')

    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6)
    if (cleanOtp.length !== 6) {
      setErrorMessage('Vui lòng nhập đủ mã xác nhận gồm 6 chữ số từ email.')
      return
    }
    if (password.length < 8) {
      setErrorMessage('Mật khẩu mới cần tối thiểu 8 ký tự.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp.')
      return
    }

    setLoading(true)
    try {
      await authService.resetPasswordWithOtp({
        email: email.trim(),
        otp: cleanOtp,
        password,
        password_confirmation: confirmPassword,
      })
      setStep('done')
    } catch (err: unknown) {
      setErrorMessage(
        extractApiError(err, 'Không thể đặt lại mật khẩu. Vui lòng kiểm tra lại mã xác nhận.')
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-76px)] flex items-center justify-center py-8 sm:py-10 px-4 sm:px-6 overflow-hidden bg-gradient-to-b from-[#F2F8F4] via-[#F7FAF8] to-[#E6F1E9]">
      {/* Subtle Botanical Foliage */}
      <svg
        viewBox="0 0 260 220"
        fill="none"
        aria-hidden="true"
        className="hidden sm:block absolute top-4 left-0 w-44 md:w-56 lg:w-64 pointer-events-none select-none z-0 text-emerald-700/12"
      >
        <path d="M-10,0 C50,20 110,65 145,145 C90,130 35,90 -10,35 Z" fill="currentColor" />
        <path d="M25,-10 C95,20 165,65 215,120 C155,115 85,80 25,20 Z" fill="currentColor" opacity="0.65" />
      </svg>
      <svg
        viewBox="0 0 260 220"
        fill="none"
        aria-hidden="true"
        className="hidden sm:block absolute top-4 right-0 w-44 md:w-56 lg:w-64 pointer-events-none select-none z-0 text-emerald-700/12 -scale-x-100"
      >
        <path d="M-10,0 C50,20 110,65 145,145 C90,130 35,90 -10,35 Z" fill="currentColor" />
        <path d="M25,-10 C95,20 165,65 215,120 C155,115 85,80 25,20 Z" fill="currentColor" opacity="0.65" />
      </svg>

      {/* Centered Card */}
      <div className="relative z-10 w-full max-w-[460px] bg-white rounded-[28px] p-7 sm:p-9 shadow-[0_20px_50px_-12px_rgba(6,61,44,0.16)] border border-emerald-950/10 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center pb-1">
            <img
              src="/images/mekagreen-logo-dark.webp"
              alt="MEKAGREEN — Nông sản Nam Bộ"
              className="!h-11 sm:!h-12 w-auto max-w-[220px] object-contain mx-auto"
            />
          </div>
          <h1 className="font-heading font-extrabold text-2xl sm:text-[26px] text-slate-900 tracking-tight">
            {step === 'done' ? 'Đặt lại mật khẩu thành công' : 'Khôi phục mật khẩu'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {step === 'request_email' &&
              'Nhập email đã đăng ký để nhận mã xác nhận 6 số qua hộp thư.'}
            {step === 'verify_reset' &&
              `Nhập mã xác nhận 6 số đã gửi tới ${email} và đặt mật khẩu mới.`}
            {step === 'done' &&
              'Mật khẩu mới đã được cập nhật. Bạn có thể đăng nhập lại ngay bây giờ.'}
          </p>
        </div>

        {errorMessage && (
          <Alert variant="error" title="Không thể thực hiện">
            {errorMessage}
          </Alert>
        )}

        {step === 'request_email' && (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-email-input" className="block text-xs font-semibold text-slate-700">
                Email đã đăng ký
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="reset-email-input"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vd: nhavuon@gmail.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            <button
              id="send-reset-otp-btn"
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? 'Đang gửi mã xác nhận...' : 'Gửi mã xác nhận'}</span>
            </button>

            <p className="text-[11.5px] text-slate-500 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
              Áp dụng cho tài khoản đã đăng ký hoặc cập nhật Email. Nếu tài khoản chỉ dùng số điện thoại, vui lòng liên hệ quản trị viên để được hỗ trợ.
            </p>
          </form>
        )}

        {step === 'verify_reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            {noticeMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 leading-relaxed">
                {noticeMessage}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="reset-otp-input" className="block text-xs font-semibold text-slate-700">
                  Mã xác nhận 6 số (OTP)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setStep('request_email')
                    setOtp('')
                    setErrorMessage('')
                  }}
                  className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Đổi email
                </button>
              </div>
              <input
                id="reset-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full px-4 py-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-900 text-center text-lg font-mono font-bold tracking-[0.45em] placeholder:tracking-[0.35em] placeholder:text-slate-300 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-new-password" className="block text-xs font-semibold text-slate-700">
                Mật khẩu mới (tối thiểu 8 ký tự)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới"
                  className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-slate-700">
                Xác nhận mật khẩu mới
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reset-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                  aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              id="confirm-reset-password-btn"
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>{loading ? 'Đang cập nhật mật khẩu...' : 'Đặt lại mật khẩu'}</span>
            </button>

            <div className="text-center">
              <button
                type="button"
                disabled={resending || resendCooldown > 0}
                onClick={() => void handleResendOtp()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline disabled:text-slate-400 disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>
                  {resendCooldown > 0
                    ? `Gửi lại mã sau ${resendCooldown}s`
                    : resending
                      ? 'Đang gửi lại...'
                      : 'Chưa nhận được email? Gửi lại mã'}
                </span>
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-4 text-center">
            <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <button
              type="button"
              onClick={() =>
                navigate('/login', {
                  replace: true,
                  state: { resetSuccess: true, resetEmail: email.trim() },
                })
              }
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm shadow-md transition-all cursor-pointer"
            >
              Đăng nhập bằng mật khẩu mới
            </button>
          </div>
        )}

        <div className="pt-4 text-center text-xs sm:text-sm text-slate-600 border-t border-slate-100">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại trang đăng nhập</span>
          </Link>
        </div>
      </div>
    </div>
  )
}

export default ForgotPasswordPage
