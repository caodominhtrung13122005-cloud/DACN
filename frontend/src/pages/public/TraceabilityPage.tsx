import { useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  FileText,
  GitBranch,
  Hash,
  Home,
  Info,
  Loader2,
  Lock,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react'
import {
  traceabilityService,
  validateTraceCode,
} from '../../services/api/traceabilityService'
import type {
  PublicTraceRecord,
  TraceErrorKind,
  TraceFarmingActivityType,
  TraceHarvestListingStatus,
  TraceLookupStatus,
} from '../../types/traceability'

interface SchemaFieldItem {
  label: string
  description: string
  highlight?: 'privacy' | 'accent'
}

interface SchemaCardGroup {
  id: string
  title: string
  icon: 'package' | 'location' | 'diary'
  fields: SchemaFieldItem[]
}

const TRACE_SCHEMA_GROUPS: SchemaCardGroup[] = [
  {
    id: 'product-batch',
    title: '1. Thông tin Sản phẩm & Lô thu hoạch',
    icon: 'package',
    fields: [
      {
        label: 'Mã định danh lô hàng',
        description: 'Mã số quản lý định danh duy nhất của từng đợt cắt trái',
      },
      {
        label: 'Tên nông sản & giống cây trồng',
        description: 'Xác định rõ loại nông sản và giống cây trồng đặc sản',
      },
      {
        label: 'Mùa vụ canh tác',
        description: 'Thông tin vụ mùa (chính vụ hoặc xử lý nghịch vụ ra hoa)',
      },
      {
        label: 'Thời gian thu hoạch dự kiến',
        description: 'Khoảng ngày dự kiến cắt trái theo tiến độ thực tế',
      },
      {
        label: 'Trạng thái lô nguồn cung',
        description: 'Đang mở tiếp nhận đề nghị / Đã chốt đủ sản lượng',
        highlight: 'accent',
      },
    ],
  },
  {
    id: 'production-area',
    title: '2. Thông tin Vùng trồng & Địa bàn',
    icon: 'location',
    fields: [
      {
        label: 'Tên vùng sản xuất',
        description: 'Hồ sơ mã số vùng trồng được đăng ký quản lý',
      },
      {
        label: 'Đơn vị hành chính',
        description: 'Xã/Phường, thuộc 8 Tỉnh/Thành trọng điểm Nam Bộ',
      },
      {
        label: 'Bảo mật vị trí thực địa',
        description:
          'Tọa độ GPS thực tế được che mờ, bảo vệ sự riêng tư và an ninh vùng trồng của nông hộ',
        highlight: 'privacy',
      },
      {
        label: 'Đơn vị đại diện',
        description: 'Nông hộ cá thể hoặc Hợp tác xã thành viên',
      },
      {
        label: 'Quy mô diện tích',
        description: 'Tổng diện tích canh tác chuẩn hóa (ha hoặc m²)',
      },
    ],
  },
  {
    id: 'farming-logs',
    title: '3. Hồ sơ Canh tác & Nhật ký Mùa vụ',
    icon: 'diary',
    fields: [
      {
        label: 'Tiêu chuẩn tự kê khai',
        description: 'VietGAP, GlobalGAP, OCOP hoặc canh tác an toàn',
      },
      {
        label: 'Trích lục nhật ký chăm sóc',
        description: 'Tiến độ tưới tiêu, bón phân và chăm sóc theo quy trình',
      },
      {
        label: 'Hình ảnh & Tài liệu thực địa',
        description: 'Hình ảnh vườn và chứng từ do nhà vườn tự cập nhật',
      },
      {
        label: 'Thời gian cách ly',
        description: 'Số ngày cam kết ngưng sử dụng vật tư trước ngày thu hoạch',
        highlight: 'accent',
      },
      {
        label: 'Xác nhận nguồn tin',
        description: 'Đại diện nông hộ hoặc Ban quản trị HTX cam kết chịu trách nhiệm',
      },
    ],
  },
]

const LOOKUP_GUIDE_STEPS = [
  {
    step: '01',
    title: 'Tiếp nhận mã truy xuất',
    description:
      'Nhận mã truy xuất lô nguồn cung từ nền tảng kết nối B2B, tem nhãn lô hàng hoặc trên biên bản xác nhận thỏa thuận.',
    tone: 'primary' as const,
  },
  {
    step: '02',
    title: 'Tra cứu trên cổng MEKAGREEN',
    description:
      'Nhập mã định danh vào ô tra cứu (hoặc mở liên kết từ máy ảnh thiết bị) để xem thông tin mùa vụ và tiến độ canh tác.',
    tone: 'emerald' as const,
  },
  {
    step: '03',
    title: 'Đối chiếu & Thẩm định thực địa',
    description:
      'Đối chiếu dữ liệu nhật ký với mẫu trái và quy cách thực tế trước khi hoàn tất giao nhận lô hàng.',
    tone: 'neutral' as const,
  },
]

const ACTIVITY_LABELS: Record<TraceFarmingActivityType, string> = {
  WATERING: 'Tưới nước',
  FERTILIZING: 'Bón phân',
  PEST_CONTROL: 'Phun / Xử lý sinh học',
  WEEDING: 'Làm cỏ / Tỉa cành',
  HARVESTING: 'Thu hoạch',
  OTHER: 'Chăm sóc khác',
}

const LISTING_STATUS_LABELS: Record<TraceHarvestListingStatus, string> = {
  AVAILABLE: 'Đang mở tiếp nhận',
  PARTIALLY_COMMITTED: 'Đang mở tiếp nhận (đã cam kết một phần)',
  FULLY_COMMITTED: 'Đã chốt đủ sản lượng',
  CLOSED: 'Đã kết thúc đợt thu hoạch',
}

function formatVietnameseDate(isoDate: string): string {
  if (!isoDate) return '—'
  const parts = isoDate.split('T')[0]?.split('-')
  if (parts && parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`
  }
  return isoDate
}

export function TraceabilityPage() {
  const params = useParams<{ code?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)

  const urlTraceCode = (params.code || searchParams.get('code') || '').trim()

  const [lastSyncedUrlCode, setLastSyncedUrlCode] = useState<string>('')
  const [inputCode, setInputCode] = useState<string>(urlTraceCode)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [lookupStatus, setLookupStatus] = useState<TraceLookupStatus>('idle')
  const [activeCode, setActiveCode] = useState<string>('')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorKind, setErrorKind] = useState<TraceErrorKind | null>(null)
  const [traceRecord, setTraceRecord] = useState<PublicTraceRecord | null>(null)

  // Render-phase URL sync for `/trace/:code` or `/trace?code=...` (avoids setState in useEffect)
  if (urlTraceCode !== lastSyncedUrlCode) {
    setLastSyncedUrlCode(urlTraceCode)
    setInputCode(urlTraceCode)
    setTraceRecord(null)

    if (!urlTraceCode) {
      setValidationError(null)
      setLookupStatus('idle')
      setActiveCode('')
      setStatusMessage(null)
      setErrorKind(null)
    } else {
      const check = validateTraceCode(urlTraceCode)
      if (!check.isValid) {
        setValidationError(check.errorMessage)
        setLookupStatus('idle')
        setActiveCode('')
        setStatusMessage(null)
        setErrorKind('VALIDATION_ERROR')
      } else if (!traceabilityService.isBackendApiConfigured()) {
        setValidationError(null)
        setActiveCode(check.normalizedCode)
        setLookupStatus('error')
        setErrorKind('SERVICE_NOT_READY')
        setStatusMessage(
          'Tính năng tra cứu trực tuyến hiện chưa sẵn sàng do hệ thống đang chờ kết nối API truy xuất công khai từ phía Backend. Không có dữ liệu mô phỏng nào được hiển thị.',
        )
      }
    }
  }

  const executeLookup = async (rawCode: string) => {
    const check = validateTraceCode(rawCode)
    if (!check.isValid) {
      setValidationError(check.errorMessage)
      inputRef.current?.focus()
      return
    }

    setValidationError(null)
    setActiveCode(check.normalizedCode)
    setLookupStatus('loading')
    setTraceRecord(null)
    setErrorKind(null)
    setStatusMessage(null)

    // Sync normalized code to query string cleanly
    setLastSyncedUrlCode(check.normalizedCode)
    if (params.code) {
      navigate(`/trace?code=${encodeURIComponent(check.normalizedCode)}`, { replace: true })
    } else {
      setSearchParams({ code: check.normalizedCode }, { replace: true })
    }

    const result = await traceabilityService.lookupByCode(check.normalizedCode)

    if (result.status === 'success') {
      setTraceRecord(result.record)
      setLookupStatus('success')
      return
    }

    if (result.status === 'empty') {
      setStatusMessage(result.message)
      setLookupStatus('empty')
      return
    }

    setErrorKind(result.errorKind)
    setStatusMessage(result.message)
    setLookupStatus('error')
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void executeLookup(inputCode)
  }

  const handleResetLookup = () => {
    setLastSyncedUrlCode('')
    setInputCode('')
    setValidationError(null)
    setLookupStatus('idle')
    setActiveCode('')
    setStatusMessage(null)
    setErrorKind(null)
    setTraceRecord(null)
    if (params.code) {
      navigate('/trace', { replace: true })
    } else {
      setSearchParams({}, { replace: true })
    }
    inputRef.current?.focus()
  }

  return (
    <div className="bg-[#F8F9F5] text-[#1A2420] min-h-[calc(100vh-180px)]">
      <div className="max-w-[1400px] mx-auto w-full px-3 sm:px-6 pt-2 sm:pt-5 pb-12 sm:pb-16 space-y-5 sm:space-y-8">
        {/* Mobile Breadcrumb Sub-bar (Matches Stitch D4.1 Mobile 6ba0798c91074481bbf4ca669051feae) */}
        <nav
          aria-label="Đường dẫn điều hướng"
          className="flex md:hidden items-center gap-1.5 px-1 pt-1 text-[11.5px] text-stone-500 overflow-hidden whitespace-nowrap"
        >
          <Home className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
          <Link to="/" className="hover:text-[#008761] transition-colors font-medium">
            Trang chủ
          </Link>
          <span className="text-stone-300" aria-hidden="true">
            /
          </span>
          <span className="text-[#008761] font-semibold truncate">
            Truy xuất nguồn gốc nông sản
          </span>
        </nav>

        {/* =====================================================================
            SECTION 1: PREMIUM AGRITECH TRACEABILITY HERO BANNER & LOOKUP FORM
            Matches Stitch Desktop (1f6b96963e534915a20953fe030893e9)
            & Mobile (6ba0798c91074481bbf4ca669051feae)
            ===================================================================== */}
        <section
          aria-labelledby="trace-hero-heading"
          className="rounded-2xl lg:rounded-[32px] bg-gradient-to-br from-[#061A0E] via-[#0B2417] to-[#0E3320] relative overflow-hidden p-5 sm:p-10 lg:p-14 text-center shadow-2xl border border-emerald-500/20"
        >
          {/* Abstract Decorative QR Corner Brackets & Agritech Circuit Artwork (Zero fake scannable QR) */}
          <div
            className="absolute inset-0 pointer-events-none select-none overflow-hidden"
            aria-hidden="true"
          >
            {/* Geometric 48x48 Dashed Grid */}
            <svg
              className="absolute inset-0 w-full h-full opacity-20"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <pattern
                  id="trace-hero-grid"
                  width="48"
                  height="48"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 48 0 L 0 0 0 48"
                    fill="none"
                    stroke="#34D399"
                    strokeDasharray="2 3"
                    strokeWidth="0.75"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#trace-hero-grid)" />
            </svg>

            {/* Desktop Top-Left Abstract QR Corner Bracket & Circuit */}
            <svg
              className="hidden sm:block absolute -top-10 -left-10 w-72 h-72 lg:w-96 lg:h-96 text-emerald-400 opacity-20"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 200 200"
            >
              <path d="M 30 80 L 30 30 L 80 30" strokeLinecap="round" strokeWidth="3" />
              <path d="M 45 45 L 65 45 L 65 65 L 45 65 Z" strokeWidth="2" />
              <path
                d="M 80 45 L 130 45 M 130 45 L 150 70 M 150 70 L 190 70"
                strokeDasharray="4 4"
                strokeWidth="1.5"
              />
              <circle cx="190" cy="70" r="3" fill="currentColor" />
              <path d="M 45 80 L 45 130 L 70 155" strokeWidth="1.5" />
              <circle cx="70" cy="155" r="3" fill="currentColor" />
            </svg>

            {/* Desktop Bottom-Right Abstract QR Corner Bracket & Leaf-Vein Circuit */}
            <svg
              className="hidden sm:block absolute -bottom-10 -right-10 w-72 h-72 lg:w-96 lg:h-96 text-emerald-400 opacity-20"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 200 200"
            >
              <path d="M 170 120 L 170 170 L 120 170" strokeLinecap="round" strokeWidth="3" />
              <path d="M 155 155 L 135 155 L 135 135 L 155 135 Z" strokeWidth="2" />
              <path
                d="M 120 155 L 70 155 M 70 155 L 50 130 M 50 130 L 10 130"
                strokeDasharray="4 4"
                strokeWidth="1.5"
              />
              <circle cx="10" cy="130" r="3" fill="currentColor" />
              <path
                d="M 155 120 C 130 100 110 80 80 70 M 110 80 L 130 65 M 95 75 L 85 55"
                strokeWidth="1.5"
              />
              <circle cx="80" cy="70" r="3" fill="currentColor" />
              <circle cx="130" cy="65" r="2.5" fill="currentColor" />
            </svg>

            {/* Mobile Top-Right Compact QR Finder Frame Motif */}
            <svg
              className="sm:hidden absolute right-3 top-3 w-[68px] h-[68px] opacity-20"
              fill="none"
              viewBox="0 0 70 70"
            >
              <path
                d="M10 2H2v8M60 2h8v8M10 68H2v-8M60 68h8v-8"
                stroke="#34D399"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
              />
              <circle
                cx="35"
                cy="35"
                r="8"
                stroke="#34D399"
                strokeDasharray="3 3"
                strokeWidth="1.5"
              />
              <path d="M20 35h30M35 20v30" opacity="0.6" stroke="#34D399" strokeWidth="1" />
            </svg>

            {/* Subtle Central Emerald Aura */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] sm:w-[650px] h-[240px] sm:h-[350px] bg-emerald-500/15 rounded-full blur-3xl" />
          </div>

          <div className="relative z-10 max-w-4xl mx-auto flex flex-col items-start sm:items-center text-left sm:text-center">
            {/* Glass Pill Badge */}
            <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1 sm:py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 mb-3 sm:mb-4 text-emerald-300">
              <span
                className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"
                aria-hidden="true"
              />
              <span className="text-[10.5px] sm:text-xs font-semibold tracking-wider uppercase">
                <span className="sm:hidden">CÔNG NGHỆ TRUY XUẤT NGUỒN GỐC</span>
                <span className="hidden sm:inline">CÔNG NGHỆ TRUY XUẤT NGUỒN GỐC NÔNG SẢN</span>
              </span>
            </div>

            {/* Balanced 2-Line Main Headline */}
            <h1
              id="trace-hero-heading"
              className="font-heading text-[20.5px] min-[390px]:text-[22px] sm:text-[32px] lg:text-[40px] font-extrabold text-white tracking-tight leading-[1.24] sm:leading-[1.22] max-w-3xl"
            >
              <span className="block">Tra cứu hành trình nông sản.</span>
              <span className="block">Bắt đầu từ một mã truy xuất.</span>
            </h1>

            {/* Subtitle */}
            <p className="text-xs sm:text-base text-emerald-100/90 max-w-2xl mt-2.5 sm:mt-3 font-normal leading-relaxed">
              Tra cứu minh bạch thông tin vùng trồng, lịch sử mùa vụ và nhật ký canh tác điện tử
              theo từng lô nông sản tại 8 tỉnh/thành Nam Bộ.
            </p>

            {/* Elevated White Lookup Form Card */}
            <div className="w-full bg-white rounded-xl sm:rounded-2xl shadow-2xl border border-white/20 p-4 sm:p-6 md:p-8 max-w-3xl mx-auto mt-5 sm:mt-8 text-left">
              <form onSubmit={handleSubmit} noValidate>
                <label
                  htmlFor="trace-code-input"
                  className="font-semibold text-stone-800 text-xs sm:text-sm mb-2 block"
                >
                  Mã truy xuất lô nông sản
                </label>

                <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
                  <div className="relative flex-1">
                    <span
                      className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400"
                      aria-hidden="true"
                    >
                      <Hash className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </span>

                    <input
                      ref={inputRef}
                      id="trace-code-input"
                      name="code"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={36}
                      value={inputCode}
                      onChange={(e) => {
                        setInputCode(e.target.value)
                        if (validationError) setValidationError(null)
                      }}
                      aria-invalid={Boolean(validationError)}
                      aria-describedby={
                        validationError
                          ? 'trace-code-validation-error trace-service-status-note'
                          : 'trace-service-status-note'
                      }
                      placeholder="Nhập mã truy xuất trên tem nhãn hoặc biên bản lô hàng..."
                      className={`w-full pl-9 sm:pl-10 pr-9 py-2.5 sm:py-3 h-11 sm:h-12 rounded-lg sm:rounded-xl bg-slate-50 border text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 text-xs sm:text-sm font-medium transition ${
                        validationError
                          ? 'border-red-400 focus:border-red-600 focus:ring-red-600/20'
                          : 'border-slate-200 focus:border-[#008761] focus:ring-[#008761]/20'
                      }`}
                    />

                    {inputCode.length > 0 && (
                      <button
                        type="button"
                        onClick={handleResetLookup}
                        aria-label="Xóa mã truy xuất đã nhập"
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={lookupStatus === 'loading'}
                    className="w-full sm:w-auto bg-[#008761] hover:bg-[#006E4E] disabled:opacity-70 disabled:cursor-not-allowed text-white font-bold px-6 sm:px-7 h-11 sm:h-12 rounded-xl text-xs sm:text-sm whitespace-nowrap flex items-center justify-center gap-2 transition shadow-md shrink-0 cursor-pointer active:scale-[0.99]"
                  >
                    {lookupStatus === 'loading' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Đang tra cứu...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
                        <span>Tra cứu hồ sơ</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Inline Form Validation Alert */}
                {validationError && (
                  <div
                    id="trace-code-validation-error"
                    role="alert"
                    className="mt-2.5 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="font-medium leading-relaxed">{validationError}</span>
                  </div>
                )}
              </form>

              {/* Honest System Integration Status Notice Bar (Matches Stitch D4.1) */}
              <div
                id="trace-service-status-note"
                className="bg-emerald-50/85 border border-emerald-200/80 text-emerald-950 rounded-lg sm:rounded-xl p-3 sm:p-3.5 text-[11px] sm:text-xs flex items-start sm:items-center gap-2.5 mt-3.5 sm:mt-4"
              >
                <Info className="w-4 h-4 text-[#008761] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                <p className="text-emerald-950 leading-relaxed">
                  <strong className="font-bold">Trạng thái:</strong> Chức năng tra cứu trực tuyến
                  đang trong giai đoạn hoàn thiện kết nối dữ liệu thực tế từ hệ thống nhà vườn.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            DYNAMIC LOOKUP RESULT PANEL (loading | empty | error | success)
            Strictly honest: never simulates fake trace records or certifications
            ===================================================================== */}
        {lookupStatus !== 'idle' && (
          <section
            aria-live="polite"
            aria-label="Kết quả tra cứu mã truy xuất"
            className="bg-white rounded-2xl border border-stone-200/90 p-5 sm:p-7 shadow-sm"
          >
            {lookupStatus === 'loading' && (
              <div className="space-y-4" aria-busy="true">
                <div className="flex items-center gap-3">
                  <Loader2 className="w-5 h-5 text-[#008761] animate-spin" aria-hidden="true" />
                  <span className="text-sm font-semibold text-stone-800">
                    Đang truy vấn hồ sơ truy xuất cho mã{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 text-[#00450d] font-mono">
                      {activeCode}
                    </code>
                    ...
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                </div>
              </div>
            )}

            {lookupStatus === 'error' && (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="flex items-start gap-3.5 max-w-3xl">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      errorKind === 'SERVICE_NOT_READY'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-heading text-base sm:text-lg font-bold text-stone-900">
                        {errorKind === 'SERVICE_NOT_READY'
                          ? 'Tính năng tra cứu trực tuyến chưa sẵn sàng'
                          : 'Không thể hoàn tất yêu cầu tra cứu'}
                      </h2>
                      {activeCode && (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-mono font-semibold text-stone-700">
                          Mã yêu cầu: {activeCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                      {statusMessage ||
                        'Hệ thống truy xuất hiện chưa kết nối dữ liệu thực tế từ Backend.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {errorKind !== 'SERVICE_NOT_READY' && activeCode && (
                    <button
                      type="button"
                      onClick={() => void executeLookup(activeCode)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#008761] hover:bg-[#006E4E] text-white text-xs font-bold transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Thử lại
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetLookup}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-stone-800 text-xs font-semibold transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Đặt lại ô tra cứu
                  </button>
                  <Link
                    to="/output-support"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-700/30 bg-emerald-50/70 hover:bg-emerald-100/70 text-[#00450d] text-xs font-semibold transition"
                  >
                    <span>Xem Hỗ trợ đầu ra</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}

            {lookupStatus === 'empty' && (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="flex items-start gap-3.5 max-w-2xl">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-stone-600 flex items-center justify-center shrink-0">
                    <Search className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-heading text-base sm:text-lg font-bold text-stone-900">
                      Không tìm thấy hồ sơ truy xuất công khai
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                      {statusMessage ||
                        `Không có lô nông sản công khai nào khớp với mã "${activeCode}". Vui lòng kiểm tra lại ký tự mã trên tem nhãn hoặc biên bản lô hàng.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResetLookup}
                  className="self-start md:self-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-stone-800 text-xs font-semibold transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Nhập mã khác
                </button>
              </div>
            )}

            {lookupStatus === 'success' && traceRecord && (
              <TraceabilityDossierView record={traceRecord} onReset={handleResetLookup} />
            )}
          </section>
        )}

        {/* =====================================================================
            SECTION 2: CẤU TRÚC THÔNG TIN HỒ SƠ TRUY XUẤT (3-Column Schema Grid)
            ===================================================================== */}
        <section
          aria-labelledby="trace-schema-heading"
          className="bg-transparent sm:bg-white sm:rounded-2xl sm:border sm:border-stone-200/80 sm:p-6 md:p-8 sm:shadow-xs space-y-3.5 sm:space-y-0"
        >
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between sm:pb-6 sm:mb-7 sm:border-b sm:border-stone-200/70 gap-2.5">
            <div>
              <div className="flex items-center justify-between sm:justify-start gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <Database
                    className="hidden sm:inline-block w-5 h-5 text-[#008761] shrink-0"
                    aria-hidden="true"
                  />
                  <h2
                    id="trace-schema-heading"
                    className="font-heading text-[17px] sm:text-2xl font-bold text-[#00450d]"
                  >
                    Cấu trúc thông tin hồ sơ truy xuất
                  </h2>
                </div>
                {/* Mobile Badge */}
                <span className="sm:hidden px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10.5px] font-semibold border border-emerald-200/80 shrink-0">
                  Khung dữ liệu chuẩn hóa
                </span>
              </div>
              <p className="text-xs sm:text-sm text-stone-600 font-normal leading-relaxed">
                Các trường dữ liệu minh bạch được đồng bộ tự động khi tra cứu một lô nông sản hợp lệ
              </p>
            </div>

            {/* Desktop Badge */}
            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-[#008761] border border-emerald-200 text-xs font-semibold self-start md:self-auto shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#008761]" aria-hidden="true" />
              <span>Minh bạch nguồn cung</span>
            </div>
          </div>

          {/* 3-Column Schema Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-6">
            {TRACE_SCHEMA_GROUPS.map((group) => (
              <div
                key={group.id}
                className="bg-white sm:bg-slate-50/75 rounded-xl p-4 sm:p-5 border border-slate-200/90 flex flex-col justify-between hover:border-emerald-300/90 transition-colors shadow-xs sm:shadow-none"
              >
                <div className="space-y-3 sm:space-y-4">
                  {/* Card Title */}
                  <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100 sm:border-slate-200">
                    <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 sm:bg-emerald-100/70 text-[#008761] flex items-center justify-center shrink-0">
                      {group.icon === 'package' && (
                        <Package className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
                      )}
                      {group.icon === 'location' && (
                        <MapPin className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
                      )}
                      {group.icon === 'diary' && (
                        <ClipboardCheck
                          className="w-4 h-4 sm:w-[18px] sm:h-[18px]"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <h3 className="font-heading font-bold text-sm sm:text-base text-stone-800">
                      {group.title}
                    </h3>
                  </div>

                  {/* Field Items: Compact Key/Value Rows on Mobile, Elevated White Sub-cards on Desktop */}
                  <ul className="space-y-2 sm:space-y-2.5">
                    {group.fields.map((field) => {
                      if (field.highlight === 'privacy') {
                        return (
                          <li
                            key={field.label}
                            className="p-2.5 sm:p-3 rounded-lg bg-emerald-50/70 sm:bg-white border border-emerald-200/80 sm:border-slate-200/80 shadow-2xs"
                          >
                            <span className="text-xs font-bold sm:font-semibold text-emerald-800 sm:text-amber-700 flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck
                                  className="w-3.5 h-3.5 text-emerald-700 sm:hidden shrink-0"
                                  aria-hidden="true"
                                />
                                {field.label}
                              </span>
                              <Lock
                                className="hidden sm:inline-block w-3.5 h-3.5 text-amber-600 shrink-0"
                                aria-hidden="true"
                              />
                            </span>
                            <span className="text-[11.5px] sm:text-xs text-stone-700 sm:text-stone-800 font-medium mt-1 block leading-snug">
                              {field.description}
                            </span>
                          </li>
                        )
                      }

                      return (
                        <li
                          key={field.label}
                          className="py-1.5 sm:p-3 border-b last:border-b-0 border-slate-100 sm:border sm:border-slate-200/80 sm:bg-white sm:rounded-lg sm:shadow-2xs flex sm:block justify-between items-start gap-3"
                        >
                          <span className="text-xs font-medium sm:font-semibold text-stone-500 shrink-0 max-w-[44%] sm:max-w-none">
                            {field.label}
                            <span className="sm:hidden">:</span>
                          </span>
                          <span
                            className={`text-xs text-right sm:text-left font-medium sm:mt-0.5 block leading-snug ${
                              field.highlight === 'accent'
                                ? 'text-emerald-800 sm:text-stone-800 font-semibold sm:font-medium'
                                : 'text-stone-800'
                            }`}
                          >
                            {field.description}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* =====================================================================
            SECTION 3: 2-COLUMN LOOKUP GUIDE & VERIFICATION RESPONSIBILITY
            ===================================================================== */}
        <section
          aria-label="Hướng dẫn tra cứu và giới hạn trách nhiệm xác thực"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start"
        >
          {/* Left Column (7 cols): Hướng dẫn tra cứu mã truy xuất */}
          <div className="lg:col-span-7 bg-white rounded-xl sm:rounded-2xl border border-stone-200/80 p-4 sm:p-6 md:p-8 shadow-xs">
            <div className="flex items-center gap-2.5 sm:gap-3 mb-4 sm:mb-6">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#008761] sm:bg-[#E6F4F0] text-white sm:text-[#008761] flex items-center justify-center shrink-0">
                <GitBranch className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
              </div>
              <h2 className="font-heading text-base sm:text-xl font-bold text-[#00450d]">
                Hướng dẫn tra cứu mã truy xuất
              </h2>
            </div>

            <div className="space-y-3.5 sm:space-y-5 relative sm:before:absolute sm:before:left-5 sm:before:top-4 sm:before:bottom-4 sm:before:w-0.5 sm:before:bg-slate-200">
              {LOOKUP_GUIDE_STEPS.map((item) => {
                const badgeClass =
                  item.tone === 'primary'
                    ? 'bg-emerald-100 text-emerald-900 sm:bg-[#00450d] sm:text-white'
                    : item.tone === 'emerald'
                      ? 'bg-emerald-100 text-emerald-900 sm:bg-[#008761] sm:text-white'
                      : 'bg-emerald-100 text-emerald-900 sm:bg-slate-200 sm:text-stone-700'

                return (
                  <div key={item.step} className="flex items-start gap-3 sm:gap-4 relative">
                    <span
                      className={`w-7 h-7 sm:w-10 sm:h-10 rounded-full font-heading font-bold flex items-center justify-center shrink-0 z-10 shadow-2xs text-xs sm:text-sm ${badgeClass}`}
                    >
                      {item.step}
                    </span>
                    <div className="sm:bg-slate-50 sm:rounded-xl sm:p-4 sm:border sm:border-slate-200 flex-1">
                      <h3 className="font-heading font-bold text-xs sm:text-base text-stone-900 mb-0.5 sm:mb-1">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right Column (5 cols): Giới hạn trách nhiệm xác thực */}
          <div className="lg:col-span-5 bg-slate-50 sm:bg-white rounded-xl sm:rounded-2xl border border-stone-200/90 p-4 sm:p-6 md:p-8 shadow-xs">
            <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 mb-3 sm:mb-4">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-heading text-base sm:text-xl font-bold text-[#00450d]">
                  Giới hạn trách nhiệm xác thực
                </h2>
                <span className="sm:hidden text-[10px] font-bold text-[#008761] uppercase tracking-wider block mt-0.5">
                  CAM KẾT MINH BẠCH MEKAGREEN
                </span>
              </div>
            </div>

            <div className="hidden sm:block p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-200/80 mb-4">
              <span className="text-xs font-bold text-[#008761] uppercase tracking-wider block">
                CAM KẾT MINH BẠCH MEKAGREEN
              </span>
            </div>

            <div className="text-xs sm:text-sm text-stone-600 space-y-3 sm:space-y-3.5 leading-relaxed">
              <p className="text-stone-600">
                Thông tin vùng sản xuất, quy trình canh tác và số liệu nhật ký trên hệ thống do{' '}
                <strong className="text-stone-800 font-semibold">
                  nhà vườn / HTX tự kê khai và tự chịu trách nhiệm trước pháp luật
                </strong>
                .
              </p>
              <p className="text-stone-600">
                MEKAGREEN cung cấp hạ tầng công nghệ số hóa và kết nối minh bạch; nền tảng{' '}
                <strong className="text-stone-800 font-semibold">
                  không phải cơ quan nhà nước cấp giấy chứng nhận kiểm định chất lượng
                </strong>{' '}
                hay pháp lý thương mại độc quyền.
              </p>

              <div className="p-3 sm:p-3.5 bg-emerald-50/80 sm:bg-slate-50 rounded-lg sm:rounded-xl border border-emerald-200 sm:border-slate-200 sm:border-l-4 sm:border-l-[#008761]">
                <p className="text-[11.5px] sm:text-xs text-stone-800 font-medium leading-relaxed">
                  <strong className="text-[#008761] sm:text-stone-900 font-bold">
                    Khuyến nghị:
                  </strong>{' '}
                  Thương lái và doanh nghiệp luôn cử cán bộ kỹ thuật kiểm tra thực địa mẫu trái và
                  độ Brix/dư lượng trước khi ký hợp đồng chính thức.
                </p>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3 text-xs font-semibold">
                <Link
                  to="/production-areas"
                  className="inline-flex items-center gap-1 text-[#008761] hover:text-[#00450d] hover:underline transition-colors"
                >
                  <span>Danh bạ vùng sản xuất</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <span className="text-stone-300" aria-hidden="true">
                  •
                </span>
                <Link
                  to="/output-support"
                  className="inline-flex items-center gap-1 text-[#008761] hover:text-[#00450d] hover:underline transition-colors"
                >
                  <span>Hỗ trợ đầu ra</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

/**
 * Data-driven Public Traceability Dossier Renderer (`success` state).
 * Only rendered when a real `PublicTraceRecord` is returned by the Backend API.
 */
function TraceabilityDossierView({
  record,
  onReset,
}: {
  record: PublicTraceRecord
  onReset: () => void
}) {
  const { crop_season: season, production_area: area, farmer } = record
  const locationText = [area.location.commune_name, area.location.province_name]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="space-y-6">
      {/* Dossier Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-stone-200">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#008761] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              HỒ SƠ NGUỒN GỐC SỐ HÓA MEKAGREEN
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-stone-700 text-xs font-mono font-semibold">
              #{record.trace_code}
            </span>
          </div>
          <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[#00450d]">
            {season.crop_name} ({season.variety}) — {season.season_name}
          </h2>
          <p className="text-xs sm:text-sm text-stone-600">
            Đơn vị sản xuất:{' '}
            <strong className="text-stone-800">{farmer.display_name}</strong>
            {farmer.cooperative_name ? ` (${farmer.cooperative_name})` : ''} • Mã lô:{' '}
            <span className="font-mono font-medium text-stone-800">{record.listing_code}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="self-start inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-stone-800 text-xs font-semibold transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Tra cứu mã khác
        </button>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500">
            <Sprout className="w-4 h-4 text-[#008761]" aria-hidden="true" />
            <span>Vùng sản xuất & Quy mô</span>
          </div>
          <p className="text-sm font-bold text-stone-900">{area.name}</p>
          <p className="text-xs text-stone-600">
            Diện tích: {area.area_value} {area.area_unit === 'm2' ? 'm²' : 'ha'}
            {area.farming_standard ? ` • Tự kê khai: ${area.farming_standard}` : ''}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#008761]" aria-hidden="true" />
              <span>Địa bàn canh tác</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-semibold">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Vị trí gần đúng
            </span>
          </div>
          <p className="text-sm font-bold text-stone-900">
            {locationText || 'Khu vực Nam Bộ'}
          </p>
          <p className="text-xs text-stone-600">
            Tọa độ GPS chi tiết được ẩn để bảo vệ quyền riêng tư nhà vườn.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500">
            <Calendar className="w-4 h-4 text-[#008761]" aria-hidden="true" />
            <span>Thời điểm thu hoạch & Trạng thái</span>
          </div>
          <p className="text-sm font-bold text-stone-900">
            Dự kiến cắt trái: {formatVietnameseDate(record.expected_harvest_date)} (khung{' '}
            {record.harvest_window_days} ngày)
          </p>
          <p className="text-xs text-[#008761] font-semibold">
            {LISTING_STATUS_LABELS[record.status]}
          </p>
        </div>
      </div>

      {/* Farming Log Timeline */}
      <div className="space-y-3">
        <h3 className="font-heading text-base font-bold text-stone-900 flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#008761]" aria-hidden="true" />
          <span>Dòng thời gian nhật ký canh tác ({record.farming_logs.length})</span>
        </h3>

        {record.farming_logs.length === 0 ? (
          <p className="text-xs text-stone-600 bg-slate-50 border border-slate-200 rounded-xl p-4">
            Nhà vườn chưa công bố bản ghi nhật ký chi tiết cho mùa vụ này.
          </p>
        ) : (
          <ol className="space-y-3 border-l-2 border-emerald-200 ml-2 pl-4">
            {record.farming_logs.map((log) => (
              <li
                key={log.id}
                className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#00450d]">
                    {formatVietnameseDate(log.log_date)} — {log.title}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#008761] text-[11px] font-semibold">
                    {ACTIVITY_LABELS[log.activity_type] || log.activity_type}
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">{log.description}</p>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Self-Declared Documents */}
      {area.documents.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-stone-200">
          <h3 className="font-heading text-sm font-bold text-stone-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#008761]" aria-hidden="true" />
            <span>Tài liệu đính kèm do nhà vườn cung cấp</span>
          </h3>
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Tài liệu do nhà vườn tự cung cấp, MEKAGREEN không trực tiếp thẩm định pháp lý.
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {area.documents.map((doc) => (
              <li
                key={doc.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-stone-800 truncate">{doc.document_name}</span>
                <a
                  href={doc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#008761] font-semibold hover:underline shrink-0"
                >
                  Xem tệp
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default TraceabilityPage
