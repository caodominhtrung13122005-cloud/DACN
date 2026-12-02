import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Handshake,
  Lock,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Store,
} from 'lucide-react'
import guestHeroImg from '../../../assets/output-support-guest-hero.jpg'
import {
  normalizeSouthernProvinceDisplayName,
  SOUTHERN_PROVINCE_CODES,
} from '../utils/southernVietnamGeo'
import type { PublicMapSupplyPresenceItem } from '../../../types/publicMap'
import { formatKgValue } from '../../../utils/apiError'

export interface GuestDisclosedProvinceItem {
  provinceCode: string
  provinceName: string
  contributingFarmersCount: number
  approvedListingsCount: number
  expectedQuantityKg: string
  availableQuantityKg: string
}

export interface GuestPublishedSupplyData {
  disclosedProvinces: GuestDisclosedProvinceItem[]
  approvedListingsCount: number
  expectedQuantityKg: string
  availableQuantityKg: string
}

export interface OutputSupportGuestViewProps {
  statsStatus: 'loading' | 'ready' | 'presence' | 'insufficient' | 'error'
  statsErrorMessage: string | null
  supplyData: GuestPublishedSupplyData | null
  presenceProvinces: PublicMapSupplyPresenceItem[]
  isRefreshing: boolean
  onForceRefresh: () => void
}

const PROCESS_STEPS = [
  {
    number: '01',
    icon: Sprout,
    title: 'Đăng nguồn cung / nhu cầu',
    copy: 'Nhà vườn khai báo sản lượng dự kiến theo mùa vụ; đơn vị thu mua đăng nhu cầu cần tìm.',
  },
  {
    number: '02',
    icon: ShieldCheck,
    title: 'Quản trị kiểm duyệt',
    copy: 'Tin nguồn cung và nhu cầu được kiểm tra trước khi hiển thị cho đúng vai trò.',
  },
  {
    number: '03',
    icon: MessageSquare,
    title: 'Đề nghị & phản hồi',
    copy: 'Đơn vị thu mua gửi đề nghị; nhà vườn chủ động chấp nhận hoặc từ chối.',
  },
  {
    number: '04',
    icon: Handshake,
    title: 'Xác nhận kết nối',
    copy: 'Hai bên xác nhận thỏa thuận trên hệ thống trước khi mở thông tin liên hệ.',
  },
] as const

const PRIVACY_NOTES = [
  {
    icon: MapPin,
    text: 'Tọa độ GPS vườn mặc định riêng tư; xác nhận thỏa thuận không tự công khai GPS.',
  },
  {
    icon: Lock,
    text: 'Số điện thoại chỉ mở sau khi hai bên xác nhận thỏa thuận và có ghi nhật ký truy cập.',
  },
  {
    icon: ShieldCheck,
    text: 'Kết nối cung — cầu có kiểm soát; không có giỏ hàng hay thanh toán trung gian.',
  },
] as const

const GUEST_FAQS = [
  {
    id: 'contact-unlock',
    question: 'Khi nào hai bên xem được số điện thoại của nhau?',
    answer:
      'Thông tin liên hệ chỉ được mở sau khi cả nhà vườn và đơn vị thu mua cùng xác nhận thỏa thuận hợp lệ trên hệ thống. Mỗi lượt mở liên hệ đều được ghi nhận lịch sử truy cập.',
  },
  {
    id: 'gps-privacy',
    question: 'Tọa độ vườn riêng tư có bị hiển thị công khai không?',
    answer:
      'Không. Tọa độ GPS chính xác luôn tuân theo cài đặt riêng tư của chủ vườn. Trang công khai chỉ hiển thị trạng thái "Có nguồn cung" hoặc thống kê nguồn cung tổng hợp theo cấp tỉnh/thành khi đủ điều kiện công bố.',
  },
  {
    id: 'proposal-reserve',
    question: 'Gửi đề nghị thu mua có giữ chỗ sản lượng ngay không?',
    answer:
      'Chưa. Đề nghị đang chờ phản hồi không trừ khối lượng khả dụng. Sản lượng chỉ được giữ chỗ khi nhà vườn bấm chấp nhận đề nghị.',
  },
  {
    id: 'agreement-scope',
    question: 'Thỏa thuận trên MEKAGREEN có thay thế hợp đồng mua bán không?',
    answer:
      'Không. Thỏa thuận chỉ ghi nhận kết nối thông tin giữa hai bên. Hợp đồng pháp lý, giao nhận thực tế và thanh toán do hai bên trực tiếp thực hiện.',
  },
] as const

export function OutputSupportGuestView({
  statsStatus,
  statsErrorMessage,
  supplyData,
  presenceProvinces,
  isRefreshing,
  onForceRefresh,
}: OutputSupportGuestViewProps) {
  const [openFaqId, setOpenFaqId] = useState<string | null>(null)
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string | null>(null)
  const [showAllCoverage, setShowAllCoverage] = useState(false)

  const disclosedMap = useMemo(() => {
    const map = new Map<string, GuestDisclosedProvinceItem>()
    for (const item of supplyData?.disclosedProvinces ?? []) {
      map.set(item.provinceCode, item)
    }
    return map
  }, [supplyData])

  const presenceMap = useMemo(() => {
    const map = new Map<string, PublicMapSupplyPresenceItem>()
    for (const item of presenceProvinces) {
      if (!disclosedMap.has(item.province_code)) {
        map.set(item.province_code, item)
      }
    }
    return map
  }, [presenceProvinces, disclosedMap])

  const allProvinceItems = useMemo(
    () =>
      SOUTHERN_PROVINCE_CODES.map((code) => {
        const disclosed = disclosedMap.get(code) ?? null
        const presence = presenceMap.get(code) ?? null
        const name = normalizeSouthernProvinceDisplayName(
          code,
          disclosed?.provinceName ?? presence?.province_name ?? null,
        )
        const level: 'aggregate' | 'presence' | 'none' = disclosed
          ? 'aggregate'
          : presence
            ? 'presence'
            : 'none'
        return { code, name, level, disclosed, presence }
      }),
    [disclosedMap, presenceMap],
  )

  const publishedProvinces = useMemo(
    () => [
      ...allProvinceItems.filter((item) => item.level === 'aggregate'),
      ...allProvinceItems.filter((item) => item.level === 'presence'),
    ],
    [allProvinceItems],
  )

  const undisclosedProvinces = useMemo(
    () => allProvinceItems.filter((item) => item.level === 'none'),
    [allProvinceItems],
  )

  const aggregateCount = disclosedMap.size
  const presenceCount = presenceMap.size
  const hasPublishedData = publishedProvinces.length > 0

  const activeSelectedCode =
    selectedProvinceCode && publishedProvinces.some((p) => p.code === selectedProvinceCode)
      ? selectedProvinceCode
      : null

  const selectedProvince = useMemo(
    () => publishedProvinces.find((item) => item.code === activeSelectedCode) ?? null,
    [publishedProvinces, activeSelectedCode],
  )

  const mapLinkHref = activeSelectedCode ? `/map?province=${activeSelectedCode}` : '/map'

  const scrollToRoles = () => {
    document.getElementById('guest-roles-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }

  return (
    <div
      data-testid="output-support-guest-view"
      className="bg-[var(--color-bg-page)] text-[var(--color-text-primary)] overflow-x-clip"
    >
      {/* =================================================================== */}
      {/* SECTION 1 — HERO (12-COL GRID, CLEAR PHOTO, TIGHT 8PX RHYTHM)       */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <div className="relative overflow-hidden rounded-2xl border border-[var(--color-border-subtle)] bg-[#EEF3EC] shadow-[var(--shadow-subtle)]">
          {/* Mobile: Crisp un-fogged 16:9 photo matching native aspect ratio (zero gap strip) */}
          <div className="sm:hidden aspect-video w-full overflow-hidden bg-[#E5ECE3]">
            <img
              src={guestHeroImg}
              alt="Nhà vườn và chuyên viên MEKAGREEN trao đổi tại vườn xoài Nam Bộ"
              className="w-full !h-full object-cover object-[58%_25%]"
            />
          </div>

          {/* Tablet & Desktop: Background photo with refined left-focused veil keeping faces & mangoes vivid */}
          <img
            src={guestHeroImg}
            alt=""
            aria-hidden="true"
            className="hidden sm:block absolute inset-0 w-full h-full object-cover object-[68%_center] lg:object-[72%_center]"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block lg:hidden absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(250,250,247,0.97) 0%, rgba(250,250,247,0.90) 44%, rgba(250,250,247,0.28) 68%, rgba(250,250,247,0.0) 88%)',
            }}
          />
          <div
            aria-hidden="true"
            className="hidden lg:block absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(250,250,247,0.97) 0%, rgba(250,250,247,0.88) 36%, rgba(250,250,247,0.16) 54%, rgba(250,250,247,0.0) 70%)',
            }}
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center sm:min-h-[420px] lg:min-h-[472px] p-6 sm:p-10 lg:px-12 lg:py-12">
            <div className="lg:col-span-6 max-w-[540px] space-y-4">
              <div className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/95 border border-[var(--color-border-subtle)] text-[#087F5B] text-xs font-semibold shadow-[var(--shadow-subtle)]">
                <span className="w-6 h-6 rounded-full bg-[#087F5B] text-white inline-flex items-center justify-center shrink-0">
                  <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span>MEKAGREEN · Hỗ trợ đầu ra</span>
              </div>

              <h1 className="font-heading text-3xl sm:text-4xl lg:text-[44px] font-extrabold leading-[1.12] tracking-[-0.025em] text-[#063D2C]">
                Nông sản có đầu ra.
                <span className="block text-[#087F5B] mt-1">Thu mua có nguồn hàng.</span>
              </h1>

              <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[460px]">
                Kết nối cung — cầu nông sản Nam Bộ có kiểm duyệt, rõ ràng sản lượng và mở liên hệ có
                kiểm soát giữa nhà vườn với đơn vị thu mua.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={scrollToRoles}
                  data-testid="guest-hero-farmer-cta"
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-[var(--radius-md)] bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold shadow-[var(--shadow-subtle)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B]"
                >
                  <Sprout className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tôi là nông dân</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={scrollToRoles}
                  data-testid="guest-hero-buyer-cta"
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-[var(--radius-md)] bg-white hover:bg-[#F4F8F4] border border-[var(--color-border-default)] text-[#063D2C] text-sm font-semibold shadow-[var(--shadow-subtle)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B]"
                >
                  <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tôi là đơn vị thu mua</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-medium text-[var(--color-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                  Nguồn cung kiểm duyệt
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                  Nhu cầu rõ ràng
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                  Liên hệ bảo mật
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 2 — CHỌN VAI TRÒ (12-COL BALANCED CARDS, CONCISE COPY)      */}
      {/* =================================================================== */}
      <section
        id="guest-roles-section"
        data-testid="output-support-role-guest"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16"
      >
        <div className="max-w-2xl mx-auto text-center space-y-2 mb-8">
          <span className="inline-block text-xs font-semibold tracking-[0.1em] text-[#087F5B] uppercase">
            Chọn đúng vai trò
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#063D2C] tracking-[-0.02em]">
            Bắt đầu theo nhu cầu của bạn
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Danh sách nguồn cung và nhu cầu thu mua chi tiết được mở sau khi đăng nhập đúng vai trò.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Farmer Card */}
          <article className="md:col-span-6 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-6 sm:p-8 shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-elevated)] transition-shadow flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[#E9F7EE] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <Sprout className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#087F5B]">
                    Dành cho nhà vườn
                  </span>
                  <h3 className="font-heading text-lg sm:text-xl font-bold text-[#063D2C]">
                    Tìm đầu ra cho mùa vụ
                  </h3>
                </div>
              </div>

              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Đăng sản lượng dự kiến gắn mùa vụ, xem nhu cầu thu mua đã duyệt và phản hồi đề nghị
                trực tiếp.
              </p>

              <ul className="space-y-2 text-sm text-[var(--color-text-primary)]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Đăng tin nguồn cung liên kết mùa vụ &amp; nhật ký canh tác</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Nhận gợi ý nhu cầu phù hợp và chủ động duyệt đề nghị</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-[var(--color-border-subtle)]">
              <Link
                to="/login?redirect=/farmer/output-support"
                data-testid="guest-login-farmer-btn"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-[var(--radius-md)] bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B]"
              >
                <span>Đăng nhập Nông dân</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/register"
                className="min-h-[44px] inline-flex items-center text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] underline-offset-4 hover:underline"
              >
                Đăng ký tài khoản
              </Link>
            </div>
          </article>

          {/* Buyer Card */}
          <article className="md:col-span-6 rounded-[var(--radius-lg)] border border-[#D4E6D8] bg-[#F4F8F4] p-6 sm:p-8 shadow-[var(--shadow-subtle)] hover:shadow-[var(--shadow-elevated)] transition-shadow flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[var(--radius-md)] bg-white border border-[#D4E6D8] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#087F5B]">
                    Dành cho đơn vị thu mua
                  </span>
                  <h3 className="font-heading text-lg sm:text-xl font-bold text-[#063D2C]">
                    Tìm nguồn hàng đã kiểm duyệt
                  </h3>
                </div>
              </div>

              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Lọc nguồn cung theo 6 nhóm cây chuẩn, tỉnh/thành và lịch thu hoạch; gửi đề nghị trực
                tiếp đến nhà vườn.
              </p>

              <ul className="space-y-2 text-sm text-[var(--color-text-primary)]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Đăng nhu cầu thu mua để hệ thống gợi ý tới nhà vườn</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Xác nhận thỏa thuận hai bên trước khi mở liên hệ</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-[#D4E6D8]">
              <Link
                to="/login?redirect=/buyer/supply"
                data-testid="guest-login-buyer-btn"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-[var(--radius-md)] bg-[#063D2C] hover:bg-[#087F5B] text-white text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B]"
              >
                <span>Đăng nhập Thương nhân</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/register"
                className="min-h-[44px] inline-flex items-center text-sm font-semibold text-[#063D2C] hover:text-[#087F5B] underline-offset-4 hover:underline"
              >
                Đăng ký tài khoản
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 3 — QUY TRÌNH 4 BƯỚC (COMPACT DARK GREEN BAND, 12-COL)      */}
      {/* =================================================================== */}
      <section
        id="guest-process-section"
        data-header-dark-zone
        className="bg-[#063D2C] text-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-14 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 space-y-4">
              <span className="inline-block text-xs font-semibold tracking-[0.1em] text-[#B9DE6D] uppercase">
                Quy trình kết nối
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-white leading-[1.2] tracking-[-0.02em]">
                Từ nhu cầu đến kết nối trong 4 bước
              </h2>
              <p className="text-sm text-white/75 leading-relaxed">
                Mọi tin đăng đều qua kiểm duyệt và hai bên chỉ mở liên hệ sau khi cùng xác nhận thỏa
                thuận.
              </p>
              <Link
                to="/guide"
                className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-[var(--radius-md)] bg-[#E9F7EE] hover:bg-white text-[#063D2C] text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B9DE6D]"
              >
                <span>Xem hướng dẫn chi tiết</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PROCESS_STEPS.map((step) => {
                const StepIcon = step.icon
                return (
                  <article
                    key={step.number}
                    className="relative p-5 rounded-[var(--radius-lg)] border border-white/12 bg-white/[0.06] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[#B9DE6D]/15 text-[#B9DE6D] inline-flex items-center justify-center">
                        <StepIcon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-bold tracking-[0.08em] text-[#B9DE6D]/90">
                        BƯỚC {step.number}
                      </span>
                    </div>
                    <h3 className="font-heading text-base font-bold text-white">{step.title}</h3>
                    <p className="text-xs sm:text-sm text-white/75 leading-relaxed">{step.copy}</p>
                  </article>
                )
              })}
            </div>
          </div>

          <div className="pt-6 border-t border-white/12 grid grid-cols-1 md:grid-cols-3 gap-4">
            {PRIVACY_NOTES.map((item) => {
              const NoteIcon = item.icon
              return (
                <div
                  key={item.text}
                  className="flex items-start gap-2.5 text-xs text-white/80 leading-relaxed"
                >
                  <NoteIcon className="w-4 h-4 text-[#B9DE6D] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item.text}</span>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 4 — NGUỒN CUNG THEO KHU VỰC (ADAPTIVE TO REAL DATA ONLY)    */}
      {/* =================================================================== */}
      <section
        id="regional-supply-section"
        data-testid="output-support-regional-supply"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Context & Map CTA */}
          <div className="lg:col-span-4 space-y-4">
            <span className="inline-block text-xs font-semibold tracking-[0.1em] text-[#087F5B] uppercase">
              Nguồn cung theo khu vực
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#063D2C] leading-[1.2] tracking-[-0.02em]">
              Phân bổ nguồn cung Nam Bộ
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Hiển thị thông tin nguồn cung công khai theo cấp tỉnh/thành. Danh sách chi tiết từng
              nhà vườn chỉ mở sau khi đăng nhập tài khoản Thương nhân.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={mapLinkHref}
                data-testid="guest-open-map-btn"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-[var(--radius-md)] bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold shadow-[var(--shadow-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B]"
              >
                <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Xem bản đồ nông nghiệp</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right Column: Adaptive Data-Driven Panel */}
          <div className="lg:col-span-8 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-6 shadow-[var(--shadow-subtle)] space-y-4">
            {/* Panel Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--color-border-subtle)]">
              <div>
                <h3 className="font-heading text-lg font-bold text-[#063D2C]">
                  Thống kê nguồn cung tại 8 tỉnh/thành Nam Bộ
                </h3>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {statsStatus === 'loading'
                    ? 'Đang tải thống kê nguồn cung...'
                    : statsStatus === 'error'
                      ? 'Không tải được dữ liệu thống kê lúc này.'
                      : hasPublishedData
                        ? `${aggregateCount} tỉnh đủ điều kiện công bố số liệu · ${presenceCount} tỉnh có nguồn cung`
                        : 'Chưa có thông tin công khai ở thời điểm hiện tại.'}
                </p>
              </div>

              <button
                type="button"
                onClick={onForceRefresh}
                disabled={statsStatus === 'loading' || isRefreshing}
                data-testid="output-support-refresh-stats-btn"
                className="min-h-[38px] self-start sm:self-auto inline-flex items-center gap-1.5 px-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-page)] hover:bg-[#E9F7EE] text-[var(--color-text-primary)] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#087F5B] ${isRefreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Làm mới</span>
              </button>
            </div>

            {/* State 1: Error */}
            {statsStatus === 'error' && (
              <div
                data-testid="output-support-stats-error"
                className="rounded-[var(--radius-md)] border border-[var(--color-error-border)] bg-[var(--color-error-bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[var(--color-error-text)]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{statsErrorMessage || 'Không thể tải thống kê nguồn cung công khai.'}</span>
                </div>
                <button
                  type="button"
                  onClick={onForceRefresh}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-[var(--radius-md)] bg-white border border-[var(--color-error-border)] text-xs font-semibold text-[var(--color-error-text)] hover:bg-red-50 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            )}

            {/* State 2: Loading (compact 2-card skeleton, not 8 empty tiles) */}
            {statsStatus === 'loading' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-label="Đang tải thống kê">
                <div className="h-[72px] rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] animate-pulse" />
                <div className="h-[72px] rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] animate-pulse" />
              </div>
            )}

            {/* State 3: Real Published Data Present (show ONLY active provinces, never clutter with empty tiles) */}
            {(statsStatus === 'ready' || statsStatus === 'presence') && hasPublishedData && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <i className="w-2.5 h-2.5 rounded-full bg-[#2E7D32] inline-block" />
                    Thống kê nguồn cung
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="w-2.5 h-2.5 rounded-full bg-[#087F5B] inline-block" />
                    Có nguồn cung
                  </span>
                </div>

                <div
                  data-testid="guest-published-provinces-grid"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                  {publishedProvinces.map((item) => {
                    const isSelected = activeSelectedCode === item.code
                    const testId =
                      item.level === 'aggregate'
                        ? `public-supply-province-${item.code}`
                        : `public-supply-presence-${item.code}`

                    const cardStyle =
                      item.level === 'aggregate'
                        ? 'bg-[#EEF7EA] border-[#B7D9AB] hover:border-[#2E7D32]'
                        : 'bg-[#E9F7EE] border-[#B4DEC6] hover:border-[#087F5B]'

                    return (
                      <button
                        key={item.code}
                        type="button"
                        data-testid={testId}
                        onClick={() =>
                          setSelectedProvinceCode((prev) => (prev === item.code ? null : item.code))
                        }
                        className={`w-full text-left min-h-[72px] p-4 rounded-[var(--radius-md)] border flex items-center gap-3 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B] ${cardStyle} ${
                          isSelected ? 'ring-2 ring-[#087F5B] ring-offset-1' : ''
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-full bg-white inline-flex items-center justify-center shrink-0 shadow-[var(--shadow-subtle)] ${
                            item.level === 'aggregate' ? 'text-[#2E7D32]' : 'text-[#087F5B]'
                          }`}
                        >
                          {item.level === 'aggregate' ? (
                            <Check className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Sprout className="w-4 h-4" aria-hidden="true" />
                          )}
                        </span>

                        <span className="min-w-0 flex-1">
                          <strong className="block text-sm font-bold text-[#063D2C] truncate">
                            {item.name}
                          </strong>
                          <span
                            data-testid={
                              item.level === 'presence'
                                ? `province-tile-presence-${item.code}`
                                : undefined
                            }
                            className="block text-xs text-[var(--color-text-secondary)] mt-0.5 truncate"
                          >
                            {item.level === 'aggregate' && item.disclosed
                              ? `${item.disclosed.contributingFarmersCount} nhà vườn · Khả dụng ${formatKgValue(item.disclosed.availableQuantityKg)}`
                              : 'Có nguồn cung'}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Selected published province detail */}
                {selectedProvince && (
                  <div
                    data-testid={
                      selectedProvince.level === 'presence'
                        ? 'output-support-stats-presence'
                        : 'output-support-stats-aggregate-detail'
                    }
                    className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-page)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-sm text-[#063D2C]">{selectedProvince.name}</div>
                      {selectedProvince.level === 'aggregate' && selectedProvince.disclosed ? (
                        <p className="text-[var(--color-text-secondary)] leading-relaxed">
                          Thống kê nguồn cung (đủ điều kiện công bố):{' '}
                          <strong>
                            {selectedProvince.disclosed.contributingFarmersCount} nhà vườn
                          </strong>{' '}
                          ·{' '}
                          <strong>
                            {selectedProvince.disclosed.approvedListingsCount} tin đã duyệt
                          </strong>{' '}
                          · Dự kiến{' '}
                          <strong>
                            {formatKgValue(selectedProvince.disclosed.expectedQuantityKg)}
                          </strong>{' '}
                          · Khả dụng{' '}
                          <strong>
                            {formatKgValue(selectedProvince.disclosed.availableQuantityKg)}
                          </strong>
                          .
                        </p>
                      ) : (
                        <p className="text-[var(--color-text-secondary)] leading-relaxed">
                          <strong>Có nguồn cung:</strong> Địa phương đã có nguồn cung được duyệt và
                          đồng ý chia sẻ. Số liệu tổng hợp chỉ hiển thị khi địa phương đủ điều kiện
                          công bố.
                        </p>
                      )}
                    </div>

                    <Link
                      to={`/map?province=${selectedProvince.code}`}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-[var(--radius-md)] bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold shrink-0 transition-colors"
                    >
                      <span>Xem trên bản đồ</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                )}

                {/* Compact collapsible note for remaining provinces without published data */}
                {undisclosedProvinces.length > 0 && (
                  <div className="pt-2 border-t border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {undisclosedProvinces.length} tỉnh/thành Nam Bộ khác hiện chưa có thông tin
                        công khai.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllCoverage((prev) => !prev)}
                        aria-expanded={showAllCoverage}
                        className="font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer underline-offset-2 hover:underline"
                      >
                        {showAllCoverage ? 'Thu gọn' : 'Xem phạm vi 8 tỉnh'}
                      </button>
                    </div>
                    {showAllCoverage && (
                      <div className="flex flex-wrap gap-1.5">
                        {undisclosedProvinces.map((p) => (
                          <span
                            key={p.code}
                            className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]"
                          >
                            {p.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* State 4: Honest Empty State when NO province has published data (NO 8 empty boxes!) */}
            {statsStatus === 'insufficient' && (
              <div
                data-testid="guest-supply-empty-state"
                className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-page)] p-5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[var(--radius-md)] bg-[#E9F7EE] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-heading text-sm sm:text-base font-bold text-[#063D2C]">
                      Chưa có thông tin công khai
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] leading-relaxed">
                      Thông tin nguồn cung tại 8 tỉnh/thành Nam Bộ sẽ hiển thị khi có tin đã duyệt
                      và nhà vườn đồng ý chia sẻ vào thống kê công khai.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pl-0 sm:pl-[52px]">
                  <Link
                    to="/login?redirect=/buyer/supply"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-[var(--radius-md)] bg-[#087F5B] hover:bg-[#063D2C] text-white text-xs font-semibold transition-colors"
                  >
                    <span>Đăng nhập Thương nhân xem tin đã duyệt</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/map"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-white hover:bg-[#F4F8F4] text-[#063D2C] text-xs font-semibold transition-colors"
                  >
                    <span>Mở bản đồ nông nghiệp</span>
                  </Link>
                </div>
              </div>
            )}

            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed pt-2 border-t border-[var(--color-border-subtle)]">
              Dữ liệu cập nhật theo từng lần tra cứu (không tự đẩy theo thời gian thực). Bấm{' '}
              <strong>Làm mới</strong> để cập nhật số liệu mới nhất từ hệ thống.
            </p>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 5 — COMPACT FAQ (12-COL, NO REDUNDANT BOTTOM CTA BANNER)    */}
      {/* =================================================================== */}
      <section
        id="output-support-faq-section"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 border-t border-[var(--color-border-subtle)]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-2">
            <span className="inline-block text-xs font-semibold tracking-[0.1em] text-[#087F5B] uppercase">
              Câu hỏi thường gặp
            </span>
            <h2 className="font-heading text-2xl font-bold text-[#063D2C] tracking-[-0.02em]">
              Giải đáp nhanh
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Quyền riêng tư, giữ chỗ sản lượng và phạm vi thỏa thuận trên MEKAGREEN.
            </p>
            <div className="pt-2">
              <Link
                to="/guide"
                className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] underline-offset-4 hover:underline"
              >
                <span>Xem hướng dẫn chi tiết</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-8 border-t border-[var(--color-border-subtle)]">
            {GUEST_FAQS.map((faq) => {
              const isOpen = openFaqId === faq.id
              return (
                <div key={faq.id} className="border-b border-[var(--color-border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[52px] py-3.5 px-1 flex items-center justify-between gap-4 text-left text-sm font-semibold text-[var(--color-text-primary)] hover:text-[#087F5B] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087F5B]"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#087F5B]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-4 pr-6 pl-1 text-sm text-[var(--color-text-secondary)] leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}

export default OutputSupportGuestView
