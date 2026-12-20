import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react'
import { Alert } from '../../components/ui'
import { useAuth } from '../../features/auth'
import { AUTH_SUSPENDED_NOTICE_KEY } from '../../services/api/client'
import axios from 'axios'
import type { UserRole } from '../../types/auth'

function getSafeRedirectPath(rawPath: string | null | undefined, role: UserRole): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null
  const trimmed = rawPath.trim()

  // Prevent open redirect: only allow internal paths starting with a single '/'
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null
  }
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
    return null
  }

  // Prevent redirect loop back to guest auth routes
  if (
    trimmed === '/login' ||
    trimmed.startsWith('/login?') ||
    trimmed === '/register' ||
    trimmed.startsWith('/register?')
  ) {
    return null
  }

  // Enforce role boundaries for portal routes
  if ((trimmed === '/farmer' || trimmed.startsWith('/farmer/')) && role !== 'FARMER') {
    return null
  }
  if ((trimmed === '/buyer' || trimmed.startsWith('/buyer/')) && role !== 'BUYER') {
    return null
  }
  if ((trimmed === '/admin' || trimmed.startsWith('/admin/')) && role !== 'ADMIN') {
    return null
  }

  return trimmed
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()

  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState(() => {
    try {
      const suspendedNotice = sessionStorage.getItem(AUTH_SUSPENDED_NOTICE_KEY)
      if (suspendedNotice) {
        sessionStorage.removeItem(AUTH_SUSPENDED_NOTICE_KEY)
        return suspendedNotice
      }
    } catch {
      // Ignore storage errors
    }
    return ''
  })
  const [infoNotice, setInfoNotice] = useState('')

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setInfoNotice('')

    const cleanPhone = phone.trim()
    if (!cleanPhone || !password.trim()) {
      setErrorMessage('Vui lòng điền đầy đủ Số điện thoại hoặc Email và Mật khẩu.')
      return
    }

    setLoading(true)
    try {
      const user = await login({
        phone: cleanPhone,
        password,
        remember: rememberMe,
      })

      // Determine safe internal redirect path (supports ?redirect=... and location.state.from)
      const roleHomeMap: Record<UserRole, string> = {
        FARMER: '/farmer',
        BUYER: '/buyer',
        ADMIN: '/admin',
      }

      const searchParams = new URLSearchParams(location.search)
      const queryRedirect = searchParams.get('redirect')
      const stateFromObj = (location.state as { from?: { pathname?: string; search?: string } })?.from
      const stateFrom = stateFromObj?.pathname
        ? `${stateFromObj.pathname}${stateFromObj.search || ''}`
        : undefined

      const safeRedirect =
        getSafeRedirectPath(queryRedirect, user.role) ??
        getSafeRedirectPath(stateFrom, user.role)

      const targetPath = safeRedirect || roleHomeMap[user.role] || '/'
      navigate(targetPath, { replace: true, flushSync: true })
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        if (!err.response) {
          setErrorMessage(
            'Không thể kết nối đến máy chủ hệ thống. Vui lòng kiểm tra kết nối mạng và thử lại sau ít phút.'
          )
        } else if (err.response.status === 422) {
          setErrorMessage(err.response.data?.message || 'Thông tin đăng nhập không chính xác.')
        } else if (err.response.status === 403) {
          setErrorMessage(err.response.data?.message || 'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.')
        } else if (err.response.status === 429) {
          setErrorMessage(err.response.data?.message || 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi trong giây lát.')
        } else {
          setErrorMessage(err.response.data?.message || 'Đăng nhập không thành công. Vui lòng thử lại.')
        }
      } else {
        setErrorMessage('Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại kết nối mạng.')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = () => {
    setInfoNotice('Chức năng khôi phục mật khẩu trực tuyến sắp có. Hiện tại vui lòng đăng nhập bằng Số điện thoại hoặc Email đã đăng ký.')
  }

  return (
    <div className="relative min-h-[calc(100vh-76px)] flex items-center justify-center py-8 sm:py-10 px-4 sm:px-6 overflow-hidden bg-gradient-to-b from-[#F2F8F4] via-[#F7FAF8] to-[#E6F1E9]">
      {/* Subtle Crisp Vector Botanical Foliage at Top-Left */}
      <svg
        viewBox="0 0 260 220"
        fill="none"
        aria-hidden="true"
        className="hidden sm:block absolute top-4 left-0 w-44 md:w-56 lg:w-64 pointer-events-none select-none z-0 text-emerald-700/12"
      >
        <path
          d="M-10,0 C50,20 110,65 145,145 C90,130 35,90 -10,35 Z"
          fill="currentColor"
        />
        <path
          d="M25,-10 C95,20 165,65 215,120 C155,115 85,80 25,20 Z"
          fill="currentColor"
          opacity="0.65"
        />
        <path
          d="M-15,55 C30,85 75,135 95,195 C50,175 10,135 -15,85 Z"
          fill="currentColor"
          opacity="0.5"
        />
      </svg>

      {/* Subtle Crisp Vector Botanical Foliage at Top-Right */}
      <svg
        viewBox="0 0 260 220"
        fill="none"
        aria-hidden="true"
        className="hidden sm:block absolute top-4 right-0 w-44 md:w-56 lg:w-64 pointer-events-none select-none z-0 text-emerald-700/12 -scale-x-100"
      >
        <path
          d="M-10,0 C50,20 110,65 145,145 C90,130 35,90 -10,35 Z"
          fill="currentColor"
        />
        <path
          d="M25,-10 C95,20 165,65 215,120 C155,115 85,80 25,20 Z"
          fill="currentColor"
          opacity="0.65"
        />
        <path
          d="M-15,55 C30,85 75,135 95,195 C50,175 10,135 -15,85 Z"
          fill="currentColor"
          opacity="0.5"
        />
      </svg>

      {/* Centered Floating Auth Card */}
      <div className="relative z-10 w-full max-w-[450px] bg-white rounded-[28px] p-7 sm:p-9 shadow-[0_20px_50px_-12px_rgba(6,61,44,0.16)] border border-emerald-950/10 space-y-6">
        {/* Brand Logo & Heading */}
        <div className="text-center space-y-2">
          <div className="flex justify-center pb-1">
            <img
              src="/images/mekagreen-logo-dark.webp"
              alt="MEKAGREEN — Nông sản Nam Bộ"
              className="!h-11 sm:!h-12 w-auto max-w-[220px] object-contain mx-auto"
            />
          </div>
          <h1 className="font-heading font-extrabold text-2xl sm:text-[26px] text-slate-900 tracking-tight">
            Chào mừng trở lại!
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Đăng nhập để tiếp tục sử dụng MEKAGREEN.
          </p>
        </div>

        {/* Notices */}
        {errorMessage && (
          <Alert variant="error" title="Đăng nhập không thành công">
            {errorMessage}
          </Alert>
        )}

        {infoNotice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1 leading-relaxed">{infoNotice}</div>
            <button
              type="button"
              onClick={() => setInfoNotice('')}
              className="text-slate-400 hover:text-slate-600 font-bold ml-1"
            >
              ×
            </button>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          {/* Identifier Input */}
          <div className="space-y-1">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                id="identifier-input"
                type="text"
                required
                autoComplete="username"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Số điện thoại hoặc email"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="space-y-1">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Lock className="w-4 h-4" />
              </div>
              <input
                id="password-input"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mật khẩu"
                className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Options Row */}
          <div className="flex items-center justify-between text-xs pt-0.5">
            <label htmlFor="remember-me" className="flex items-center gap-2 cursor-pointer select-none text-slate-600">
              <input
                id="remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span>Ghi nhớ đăng nhập</span>
            </label>

            <button
              type="button"
              onClick={handleForgotPassword}
              className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold hover:underline cursor-pointer"
            >
              <span>Quên mật khẩu?</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 no-underline">
                Sắp có
              </span>
            </button>
          </div>

          {/* Submit CTA Button */}
          <div className="pt-2">
            <button
              id="login-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? (
                <span>Đang xác thực...</span>
              ) : (
                <>
                  <LogIn className="w-4 h-4 stroke-[2.2]" />
                  <span>Đăng nhập</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Switch to Register */}
        <div className="pt-4 text-center text-xs sm:text-sm text-slate-600 border-t border-slate-100">
          <span>Chưa có tài khoản? </span>
          <Link to="/register" className="font-bold text-emerald-700 hover:text-emerald-800 hover:underline">
            Đăng ký ngay
          </Link>
        </div>
      </div>
    </div>
  )
}

export default LoginPage
