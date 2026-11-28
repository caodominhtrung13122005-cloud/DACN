import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Handshake,
  Lock,
  Mail,
  MapPin,
  Phone,
  User,
  UserPlus,
} from 'lucide-react'
import { Alert } from '../../components/ui'
import { useAuth } from '../../features/auth'
import axios from 'axios'
import type { FarmerAccountType, UserRole } from '../../types/auth'

export function RegisterPage() {
  const navigate = useNavigate()
  const { register } = useAuth()

  // Role and Type selection
  const [selectedRole, setSelectedRole] = useState<UserRole>('FARMER')
  const [farmerType, setFarmerType] = useState<FarmerAccountType>('INDIVIDUAL')
  const [buyerProfileType, setBuyerProfileType] = useState('TRADER')

  // Form Fields
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [province, setProvince] = useState('DT')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [agreeTerms, setAgreeTerms] = useState(false)

  // State
  const [errorMessage, setErrorMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage('')

    const cleanFullName = fullName.trim()
    const cleanPhone = phone.trim()
    const cleanEmail = email.trim()

    if (!cleanFullName || !cleanPhone || !password.trim()) {
      setErrorMessage('Vui lòng điền đầy đủ các trường thông tin bắt buộc (*).')
      return
    }

    // Vietnamese phone validation
    const phoneRegex = /^0[35789][0-9]{8}$/
    if (!phoneRegex.test(cleanPhone)) {
      setErrorMessage('Số điện thoại không đúng định dạng di động Việt Nam (10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09).')
      return
    }

    if (password.length < 8) {
      setErrorMessage('Mật khẩu cần tối thiểu 8 ký tự.')
      return
    }

    if (password !== confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp.')
      return
    }

    if (!agreeTerms) {
      setErrorMessage('Vui lòng đồng ý với Điều khoản sử dụng và Chính sách bảo mật để hoàn tất đăng ký.')
      return
    }

    setLoading(true)
    try {
      const user = await register({
        phone: cleanPhone,
        password,
        full_name: cleanFullName,
        role: selectedRole === 'FARMER' ? 'FARMER' : 'BUYER',
        account_type: selectedRole === 'FARMER' ? farmerType : null,
        email: cleanEmail || null,
      })

      if (user.role === 'FARMER') {
        navigate('/farmer', { replace: true })
      } else {
        navigate('/buyer', { replace: true })
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 422) {
          const errors = err.response.data?.errors
          if (errors) {
            const firstError = Object.values(errors).flat()[0] as string
            setErrorMessage(firstError || 'Thông tin đăng ký không hợp lệ.')
          } else {
            setErrorMessage(err.response.data?.message || 'Thông tin đăng ký không hợp lệ.')
          }
        } else {
          setErrorMessage(err.response?.data?.message || 'Đăng ký không thành công. Vui lòng thử lại.')
        }
      } else {
        setErrorMessage('Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại kết nối mạng.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center pt-24 pb-12 sm:pt-28 sm:pb-16 px-4 sm:px-6 overflow-hidden bg-gradient-to-b from-[#F2F8F4] via-[#F7FAF8] to-[#E6F1E9]">
      {/* Subtle Crisp Vector Botanical Foliage at Top-Left */}
      <svg
        viewBox="0 0 260 220"
        fill="none"
        aria-hidden="true"
        className="hidden sm:block absolute top-12 left-0 w-44 md:w-56 lg:w-64 pointer-events-none select-none z-0 text-emerald-700/12"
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
        className="hidden sm:block absolute top-12 right-0 w-44 md:w-56 lg:w-64 pointer-events-none select-none z-0 text-emerald-700/12 -scale-x-100"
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
      <div className="relative z-10 w-full max-w-[700px] bg-white rounded-[28px] p-6 sm:p-10 shadow-[0_20px_50px_-12px_rgba(6,61,44,0.16)] border border-emerald-950/10 space-y-6">
        {/* Brand Logo & Heading */}
        <div className="text-center space-y-2">
          <div className="flex justify-center pb-1">
            <img
              src="/images/mekagreen-logo-dark.webp"
              alt="MEKAGREEN — Nông sản Nam Bộ"
              className="!h-11 sm:!h-12 w-auto max-w-[220px] object-contain mx-auto"
            />
          </div>
          <h1 className="font-heading font-extrabold text-2xl sm:text-[28px] text-slate-900 tracking-tight">
            Bắt đầu cùng MEKAGREEN
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto">
            Tạo tài khoản để quản lý canh tác hoặc kết nối hợp tác tiêu thụ nông sản.
          </p>
        </div>

        {/* Inline Error Alert */}
        {errorMessage && (
          <Alert variant="error" title="Không thể hoàn tất đăng ký">
            {errorMessage}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Section: Chọn loại tài khoản */}
          <div className="space-y-3">
            <label className="block text-xs sm:text-sm font-bold text-slate-800">
              Chọn loại tài khoản
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Role 1: FARMER */}
              <div
                role="radio"
                aria-checked={selectedRole === 'FARMER'}
                tabIndex={0}
                onClick={() => setSelectedRole('FARMER')}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') setSelectedRole('FARMER')
                }}
                className={`cursor-pointer rounded-2xl p-4 sm:p-5 border-2 transition-all select-none flex flex-col justify-between relative text-center ${
                  selectedRole === 'FARMER'
                    ? 'border-emerald-600 bg-emerald-50/50 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {/* Check Indicator Top-Right */}
                <div className="absolute top-3.5 right-3.5">
                  {selectedRole === 'FARMER' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 fill-emerald-100" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300" />
                  )}
                </div>

                <div className="space-y-2.5">
                  {/* Farmer SVG Illustration (Nón lá & Smiling Face) */}
                  <div className="w-16 h-16 mx-auto flex items-center justify-center">
                    <svg className="w-14 h-14" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                      {/* Conical hat (Nón lá) */}
                      <path d="M32 7L10 27H54L32 7Z" fill="#E8B87D" stroke="#A67035" strokeWidth="2" strokeLinejoin="round"/>
                      <path d="M32 7V27" stroke="#8A5A2B" strokeWidth="1.5" strokeDasharray="2 2"/>
                      {/* Head */}
                      <circle cx="32" cy="34" r="8.5" fill="#FFE0B2"/>
                      {/* Eyes */}
                      <circle cx="28.5" cy="33.5" r="1.2" fill="#3E2723"/>
                      <circle cx="35.5" cy="33.5" r="1.2" fill="#3E2723"/>
                      {/* Smile */}
                      <path d="M29 37C30.5 39 33.5 39 35 37" stroke="#5D4037" strokeWidth="1.6" strokeLinecap="round"/>
                      {/* Green Farmer Shirt */}
                      <path d="M18 55C18 43 24 41 32 41C40 41 46 43 46 55" fill="#2E7D32" stroke="#1B5E20" strokeWidth="2"/>
                      <path d="M32 41V55" stroke="#A5D6A7" strokeWidth="1.5"/>
                    </svg>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-heading font-bold text-sm sm:text-base text-slate-900">
                      Nông dân / Hợp tác xã
                    </h3>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Quản lý vùng trồng, mùa vụ, nhật ký canh tác và ứng dụng công nghệ trong sản xuất.
                    </p>
                  </div>
                </div>

                {/* Subtype Toggle for Farmer */}
                {selectedRole === 'FARMER' && (
                  <div className="mt-3 pt-2.5 border-t border-emerald-200/60 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setFarmerType('INDIVIDUAL')
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                        farmerType === 'INDIVIDUAL'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'bg-white text-emerald-900 border border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      Hộ cá thể
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setFarmerType('COOPERATIVE')
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                        farmerType === 'COOPERATIVE'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'bg-white text-emerald-900 border border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      Hợp tác xã
                    </button>
                  </div>
                )}
              </div>

              {/* Role 2: BUYER */}
              <div
                role="radio"
                aria-checked={selectedRole === 'BUYER'}
                tabIndex={0}
                onClick={() => setSelectedRole('BUYER')}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') setSelectedRole('BUYER')
                }}
                className={`cursor-pointer rounded-2xl p-4 sm:p-5 border-2 transition-all select-none flex flex-col justify-between relative text-center ${
                  selectedRole === 'BUYER'
                    ? 'border-emerald-600 bg-emerald-50/50 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {/* Check Indicator Top-Right */}
                <div className="absolute top-3.5 right-3.5">
                  {selectedRole === 'BUYER' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 fill-emerald-100" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300" />
                  )}
                </div>

                <div className="space-y-2.5">
                  {/* Handshake Illustration */}
                  <div className="w-16 h-16 mx-auto flex items-center justify-center">
                    <div className="w-13 h-13 rounded-full bg-emerald-100/80 border border-emerald-200 flex items-center justify-center text-emerald-700 shadow-2xs">
                      <Handshake className="w-7 h-7 stroke-[2]" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-heading font-bold text-sm sm:text-base text-slate-900">
                      Đối tác thu mua
                    </h3>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Tìm kiếm nguồn thu hoạch, trao đổi và kết nối hợp tác tiêu thụ nông sản.
                    </p>
                  </div>
                </div>

                {/* Subtype for Buyer */}
                {selectedRole === 'BUYER' && (
                  <div className="mt-3 pt-2.5 border-t border-emerald-200/60" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={buyerProfileType}
                      onChange={(e) => setBuyerProfileType(e.target.value)}
                      className="w-full text-[10px] rounded-lg border border-emerald-200 bg-white p-1.5 text-slate-700 focus:outline-none cursor-pointer"
                    >
                      <option value="TRADER">Thương lái thu mua tự do</option>
                      <option value="ENTERPRISE">Doanh nghiệp xuất khẩu</option>
                      <option value="PROCESSOR">Nhà máy chế biến</option>
                      <option value="COOP_BUYER">Đơn vị thu mua / Nhà vựa</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section: Form Fields 2-Column Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Họ và tên */}
            <div className="space-y-1">
              <label htmlFor="name-input" className="block text-xs font-medium text-slate-700">
                Họ và tên <span className="text-red-600 font-semibold">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="name-input"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Họ và tên người đại diện"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            {/* Số điện thoại */}
            <div className="space-y-1">
              <label htmlFor="phone-input" className="block text-xs font-medium text-slate-700">
                Số điện thoại <span className="text-red-600 font-semibold">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Phone className="w-4 h-4" />
                </div>
                <input
                  id="phone-input"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0912345678"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1">
              <label htmlFor="email-input" className="block text-xs font-medium text-slate-700">
                Email <span className="text-slate-400 font-normal">(tùy chọn)</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="email-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            {/* Tỉnh/Thành phố */}
            <div className="space-y-1">
              <label htmlFor="province-select" className="block text-xs font-medium text-slate-700">
                Tỉnh/Thành phố <span className="text-red-600 font-semibold">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <MapPin className="w-4 h-4" />
                </div>
                <select
                  id="province-select"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 appearance-none cursor-pointer"
                >
                  <option value="DT">Đồng Tháp</option>
                  <option value="TG">Tiền Giang</option>
                  <option value="CT">Thành phố Cần Thơ</option>
                  <option value="AG">An Giang</option>
                  <option value="BT">Bến Tre</option>
                  <option value="VL">Vĩnh Long</option>
                  <option value="LA">Long An</option>
                  <option value="HG">Hậu Giang</option>
                  <option value="ST">Sóc Trăng</option>
                  <option value="TV">Trà Vinh</option>
                  <option value="KG">Kiên Giang</option>
                  <option value="BL">Bạc Liêu</option>
                  <option value="CM">Cà Mau</option>
                  <option value="TN">Tây Ninh</option>
                  <option value="BD">Bình Dương</option>
                  <option value="DN">Đồng Nai</option>
                  <option value="HCM">TP. Hồ Chí Minh</option>
                </select>
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400 text-xs">
                  ▼
                </div>
              </div>
            </div>

            {/* Mật khẩu */}
            <div className="space-y-1">
              <label htmlFor="reg-pwd" className="block text-xs font-medium text-slate-700">
                Mật khẩu <span className="text-red-600 font-semibold">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reg-pwd"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 8 ký tự"
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Xác nhận mật khẩu */}
            <div className="space-y-1">
              <label htmlFor="reg-confirm-pwd" className="block text-xs font-medium text-slate-700">
                Xác nhận mật khẩu <span className="text-red-600 font-semibold">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reg-confirm-pwd"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm placeholder:text-slate-400 transition-all focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Terms Checkbox */}
          <div className="pt-1">
            <label htmlFor="agree-terms-checkbox" className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                id="agree-terms-checkbox"
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="h-4 w-4 mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                Tôi đồng ý với{' '}
                <span className="text-emerald-700 font-semibold hover:underline cursor-pointer">
                  Điều khoản sử dụng
                </span>{' '}
                và{' '}
                <span className="text-emerald-700 font-semibold hover:underline cursor-pointer">
                  Chính sách bảo mật
                </span>{' '}
                của MEKAGREEN.
              </span>
            </label>
          </div>

          {/* Submit CTA Button */}
          <div className="pt-2">
            <button
              id="register-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-semibold text-sm sm:text-base shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? (
                <span>Đang khởi tạo tài khoản...</span>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
                  <span>Đăng ký tài khoản</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Switch to Login */}
        <div className="pt-2 text-center text-xs sm:text-sm text-slate-600 border-t border-slate-100">
          <span>Đã có tài khoản? </span>
          <Link to="/login" className="font-bold text-emerald-700 hover:text-emerald-800 hover:underline">
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </div>
  )
}

export default RegisterPage
