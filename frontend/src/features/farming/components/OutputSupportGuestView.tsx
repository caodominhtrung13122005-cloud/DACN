import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Handshake,
  Leaf,
  Map as MapIcon,
  MapPin,
  Package,
  ShieldCheck,
  Sprout,
  Truck,
} from 'lucide-react'
import guestHeroImg from '../../../assets/output-support-hero-vn.webp'
import farmerNeedImg from '../../../assets/output-support-card-farmer.webp'
import buyerNeedImg from '../../../assets/output-support-card-buyer.webp'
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

export type GuestStatsStatus = 'loading' | 'ready' | 'presence' | 'insufficient' | 'error'

interface OutputSupportGuestViewProps {
  statsStatus: GuestStatsStatus
  statsErrorMessage: string | null
  supplyData: GuestPublishedSupplyData | null
  presenceProvinces: PublicMapSupplyPresenceItem[]
  isRefreshing: boolean
  onForceRefresh: () => void
}

const SHORT_PROVINCE_NAMES: Readonly<Record<string, string>> = {
  '75': 'Đồng Nai',
  '79': 'TP.HCM',
  '80': 'Tây Ninh',
  '82': 'Đồng Tháp',
  '86': 'Vĩnh Long',
  '91': 'An Giang',
  '92': 'Cần Thơ',
  '96': 'Cà Mau',
}

const PROCESS_STEPS = [
  {
    step: 'Bước 1',
    title: 'Đăng thông tin',
    copy: 'Nguồn cung hoặc nhu cầu',
  },
  {
    step: 'Bước 2',
    title: 'Kiểm duyệt',
    copy: 'Quản trị kiểm tra tin',
  },
  {
    step: 'Bước 3',
    title: 'Gửi đề nghị',
    copy: 'Hai bên trao đổi đề nghị',
  },
  {
    step: 'Bước 4',
    title: 'Kết nối',
    copy: 'Xác nhận và mở liên hệ',
  },
] as const

const GUEST_FAQS = [
  {
    id: 'contact-unlock',
    question: 'Khi nào tôi có thể liên hệ với đối tác?',
    answer:
      'Số điện thoại và Zalo chỉ được mở sau khi cả nhà vườn và thương nhân cùng xác nhận thỏa thuận trên hệ thống. Mỗi lượt mở liên hệ đều được ghi lịch sử truy cập.',
  },
  {
    id: 'gps-privacy',
    question: 'Thông tin vùng trồng có được bảo mật không?',
    answer:
      'Có. Tọa độ GPS và thông tin vườn mặc định ở chế độ riêng tư. Trang công khai chỉ tổng hợp số liệu cấp tỉnh/thành từ những tin đã duyệt và được nhà vườn đồng ý công bố.',
  },
  {
    id: 'proposal-reserve',
    question: 'Gửi đề nghị có giữ chỗ sản lượng ngay không?',
    answer:
      'Chưa. Đề nghị đang chờ phản hồi không trừ khối lượng nguồn cung; sản lượng chỉ được giữ chỗ khi nhà vườn bấm chấp nhận đề nghị.',
  },
  {
    id: 'agreement-scope',
    question: 'Thỏa thuận có thay thế hợp đồng mua bán không?',
    answer:
      'Không. MEKAGREEN hỗ trợ kết nối thông tin cung — cầu có kiểm soát. Việc ký hợp đồng pháp lý, giao nhận và thanh toán do hai bên tự thực hiện.',
  },
] as const

export function OutputSupportGuestView({
  statsStatus,
  statsErrorMessage,
  supplyData,
  presenceProvinces,
  onForceRefresh,
}: OutputSupportGuestViewProps) {
  const [openFaqId, setOpenFaqId] = useState<string | null>(GUEST_FAQS[0].id)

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

  const provinceItems = useMemo(
    () =>
      SOUTHERN_PROVINCE_CODES.map((code) => {
        const disclosed = disclosedMap.get(code) ?? null
        const presence = presenceMap.get(code) ?? null
        const fullName = normalizeSouthernProvinceDisplayName(
          code,
          disclosed?.provinceName ?? presence?.province_name ?? null,
        )
        const shortName = SHORT_PROVINCE_NAMES[code] ?? fullName
        const level: 'aggregate' | 'presence' | 'none' = disclosed
          ? 'aggregate'
          : presence
            ? 'presence'
            : 'none'
        return { code, shortName, fullName, level, disclosed, presence }
      }),
    [disclosedMap, presenceMap],
  )

  const publishedCount = useMemo(
    () => provinceItems.filter((p) => p.level !== 'none').length,
    [provinceItems],
  )

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div
      data-testid="output-support-guest-view"
      className="bg-[var(--color-bg-page)] text-[var(--color-text-primary)] overflow-x-clip"
    >
      {/* =================================================================== */}
      {/* SECTION 1 — FULL-BLEED EDITORIAL HERO WITH ORGANIC WAVE TRANSITION  */}
      {/* =================================================================== */}
      <section className="relative w-full overflow-hidden bg-[#F5F9F4]">
        {/* Mobile: Clean 16:9 photo header */}
        <div className="sm:hidden aspect-video w-full overflow-hidden bg-[#E9F2EC]">
          <img
            src={guestHeroImg}
            alt="Nhà vườn và chuyên viên nông nghiệp trao đổi tại vườn xoài Nam Bộ"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-[72%_25%]"
          />
        </div>

        {/* Tablet & Desktop: Right-anchored photo sized to hero height so mangoes & tablet stay fully visible */}
        <div className="hidden sm:block absolute inset-0 pointer-events-none select-none bg-[#F6FAF5]">
          <div className="absolute inset-y-0 right-0 w-[76%] md:w-[70%] lg:w-[64%] xl:w-[60%] max-w-[960px]">
            <img
              src={guestHeroImg}
              alt=""
              aria-hidden="true"
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover object-[72%_52%]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, #F6FAF5 0%, rgba(246,250,245,0.92) 14%, rgba(246,250,245,0.45) 30%, rgba(246,250,245,0.0) 48%)',
              }}
            />
          </div>
        </div>

        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-14 sm:pt-12 sm:pb-20 lg:pt-14 lg:pb-24">
          <div className="max-w-[540px] space-y-5">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.12em] text-[#087F5B]">
              Hỗ trợ đầu ra · Nông sản Nam Bộ
            </span>

            <h1 className="font-heading text-3xl sm:text-[42px] lg:text-[48px] font-extrabold leading-[1.12] tracking-[-0.025em] text-[#063D2C]">
              Kết nối đầu ra cho{' '}
              <span className="relative inline-block">
                <span>nông sản Nam Bộ</span>
                <svg
                  viewBox="0 0 260 12"
                  fill="none"
                  aria-hidden="true"
                  className="w-full h-2.5 -mt-1 text-[#7BC47F]/70"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M3 8.5C65 2.5 180 2 257 7.5"
                    stroke="currentColor"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="text-[15px] sm:text-base text-slate-600 leading-relaxed max-w-[460px]">
              Giúp nhà vườn tìm đầu ra ổn định, và giúp thương nhân tiếp cận nguồn cung phù hợp, rõ
              ràng từ mùa vụ.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToSection('guest-roles-section')}
                data-testid="guest-hero-farmer-cta"
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 rounded-full bg-[#087F5B] hover:bg-[#063D2C] text-white text-[15px] font-semibold shadow-[0_6px_18px_rgba(8,127,91,0.24)] transition-all cursor-pointer"
              >
                <span>Bắt đầu kết nối</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('guest-process-section')}
                data-testid="guest-hero-buyer-cta"
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 rounded-full bg-white/95 hover:bg-white border border-emerald-900/20 text-[#063D2C] text-[15px] font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <span>Xem cách hoạt động</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-3 max-w-[480px]">
              <div className="flex items-center gap-2 text-xs text-[#063D2C]/85 font-medium leading-snug">
                <span className="w-8 h-8 rounded-full bg-white/90 border border-emerald-900/10 text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <span>Kiểm duyệt rõ ràng</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#063D2C]/85 font-medium leading-snug">
                <span className="w-8 h-8 rounded-full bg-white/90 border border-emerald-900/10 text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" aria-hidden="true" />
                </span>
                <span>Nguồn cung từ mùa vụ</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#063D2C]/85 font-medium leading-snug">
                <span className="w-8 h-8 rounded-full bg-white/90 border border-emerald-900/10 text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <Handshake className="w-4 h-4" aria-hidden="true" />
                </span>
                <span>Bảo mật liên hệ</span>
              </div>
            </div>
          </div>
        </div>

        {/* Soft Organic Botanical Wave Transition into Page Canvas */}
        <div className="relative z-10 w-full leading-none -mt-6 sm:-mt-10 pointer-events-none select-none">
          <svg
            viewBox="0 0 1440 76"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="w-full h-10 sm:h-14 lg:h-16 block"
            preserveAspectRatio="none"
          >
            <path
              d="M0 44C260 72 560 12 920 34C1160 48 1320 26 1440 14V76H0V44Z"
              fill="#4FA962"
              fillOpacity="0.22"
            />
            <path
              d="M0 54C320 20 680 68 1060 42C1240 30 1360 36 1440 40V76H0V54Z"
              fill="var(--color-bg-page, #FAFAF7)"
            />
          </svg>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 2 — BẠN ĐANG CẦN HỖ TRỢ GÌ? (2 CURVED-WAVE PHOTO CARDS)     */}
      {/* =================================================================== */}
      <section
        id="guest-roles-section"
        data-testid="output-support-role-guest"
        className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 sm:pt-8 sm:pb-16"
      >
        <div className="max-w-xl mx-auto text-center space-y-2 mb-8 sm:mb-10">
          <div className="inline-flex items-center justify-center text-[#4FA962]">
            <Leaf className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-heading text-[28px] sm:text-[34px] font-extrabold text-[#063D2C] tracking-[-0.02em] leading-tight">
            Bạn đang cần hỗ trợ gì?
          </h2>
          <p className="text-[15px] sm:text-base text-slate-600">
            Chọn nhu cầu phù hợp với bạn để bắt đầu.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-7">
          {/* Card 1: Farmer Need */}
          <article className="group overflow-hidden rounded-[24px] border border-emerald-900/10 bg-white shadow-[0_8px_28px_rgba(6,61,44,0.06)] hover:shadow-[0_14px_36px_rgba(6,61,44,0.10)] hover:border-emerald-300 transition-all flex flex-col">
            <div className="relative h-60 sm:h-[270px] w-full overflow-hidden bg-[#E9F2EC]">
              <img
                src={farmerNeedImg}
                alt="Nông dân Nam Bộ thu hoạch sọt xoài tươi tại vườn"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-[56%_36%] group-hover:scale-[1.03] transition-transform duration-500"
              />
              <svg
                viewBox="0 0 600 48"
                fill="none"
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 w-full h-9 sm:h-11 block pointer-events-none"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 18C140 46 420 46 600 10V48H0V18Z"
                  fill="#E8F5EC"
                  fillOpacity="0.65"
                />
                <path d="M0 28C170 48 430 48 600 18V48H0V28Z" fill="#FFFFFF" />
              </svg>
            </div>

            <div className="px-6 pt-2 pb-7 sm:px-8 sm:pb-8 flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8F5EC] text-[#063D2C] text-[11px] font-bold uppercase tracking-[0.06em]">
                  <Sprout className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>Dành cho nông dân</span>
                </span>

                <h3 className="font-heading text-xl sm:text-[26px] font-extrabold text-[#063D2C] leading-snug">
                  Tìm đầu ra cho mùa vụ
                </h3>

                <ul className="space-y-2.5 text-[15px] text-slate-700">
                  <li className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span>Đăng sản lượng dự kiến</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span>Tìm nhu cầu thu mua</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span>Kết nối với thương nhân</span>
                  </li>
                </ul>
              </div>

              <Link
                to="/login?redirect=/farmer/output-support"
                data-testid="guest-login-farmer-btn"
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-6 rounded-full bg-[#087F5B] hover:bg-[#063D2C] text-white text-[15px] font-semibold shadow-[0_6px_16px_rgba(8,127,91,0.22)] transition-all"
              >
                <span>Tôi muốn tìm đầu ra</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </article>

          {/* Card 2: Buyer Need */}
          <article className="group overflow-hidden rounded-[24px] border border-emerald-900/10 bg-white shadow-[0_8px_28px_rgba(6,61,44,0.06)] hover:shadow-[0_14px_36px_rgba(6,61,44,0.10)] hover:border-emerald-300 transition-all flex flex-col">
            <div className="relative h-60 sm:h-[270px] w-full overflow-hidden bg-[#E9F2EC]">
              <img
                src={buyerNeedImg}
                alt="Thương nhân kiểm tra nông sản tại điểm thu mua Nam Bộ"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-[54%_28%] group-hover:scale-[1.03] transition-transform duration-500"
              />
              <svg
                viewBox="0 0 600 48"
                fill="none"
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 w-full h-9 sm:h-11 block pointer-events-none"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 18C140 46 420 46 600 10V48H0V18Z"
                  fill="#E8F5EC"
                  fillOpacity="0.65"
                />
                <path d="M0 28C170 48 430 48 600 18V48H0V28Z" fill="#FFFFFF" />
              </svg>
            </div>

            <div className="px-6 pt-2 pb-7 sm:px-8 sm:pb-8 flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8F5EC] text-[#063D2C] text-[11px] font-bold uppercase tracking-[0.06em]">
                  <Truck className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>Dành cho thương nhân</span>
                </span>

                <h3 className="font-heading text-xl sm:text-[26px] font-extrabold text-[#063D2C] leading-snug">
                  Tìm nguồn nông sản
                </h3>

                <ul className="space-y-2.5 text-[15px] text-slate-700">
                  <li className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span>Tìm nguồn cung đã duyệt</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span>Đăng nhu cầu thu mua</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span>Gửi đề nghị đến nhà vườn</span>
                  </li>
                </ul>
              </div>

              <Link
                to="/login?redirect=/buyer/supply"
                data-testid="guest-login-buyer-btn"
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-6 rounded-full bg-[#063D2C] hover:bg-[#087F5B] text-white text-[15px] font-semibold shadow-[0_6px_16px_rgba(6,61,44,0.20)] transition-all"
              >
                <span>Tôi muốn tìm nguồn hàng</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>

        <p className="text-center text-sm text-slate-600 mt-7">
          Chưa có tài khoản?{' '}
          <Link
            to="/register"
            className="font-semibold text-[#087F5B] hover:text-[#063D2C] underline-offset-4 hover:underline"
          >
            Đăng ký tài khoản mới
          </Link>
        </p>
      </section>

      {/* =================================================================== */}
      {/* SECTION 3 — KHÁM PHÁ NGUỒN CUNG NAM BỘ (5:7 EDITORIAL MAP BLOCK)    */}
      {/* =================================================================== */}
      <section
        id="regional-supply-section"
        data-testid="output-support-regional-supply"
        className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 lg:pb-16"
      >
        <div className="rounded-[24px] border border-emerald-900/10 bg-white p-6 sm:p-8 lg:p-10 shadow-[0_6px_24px_rgba(6,61,44,0.05)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left: Heading, Honest Status & Map CTA */}
            <div className="lg:col-span-5 space-y-4">
              <span className="inline-block text-xs font-bold uppercase tracking-[0.12em] text-[#087F5B]">
                Bản đồ nông nghiệp
              </span>
              <h2 className="font-heading text-[26px] sm:text-[32px] font-extrabold text-[#063D2C] tracking-[-0.02em] leading-tight">
                Khám phá nguồn cung Nam Bộ
              </h2>
              <p className="text-[15px] text-slate-600 leading-relaxed">
                Theo dõi phân bổ nguồn cung nông sản theo 8 tỉnh, thành phố khu vực Nam Bộ.
              </p>

              <div className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-600">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    publishedCount > 0 ? 'bg-[#087F5B]' : 'bg-slate-300'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {statsStatus === 'loading'
                    ? 'Đang tải dữ liệu nguồn cung...'
                    : publishedCount > 0
                      ? `${publishedCount} tỉnh/thành đang có nguồn cung công khai.`
                      : 'Chưa có dữ liệu nguồn cung công khai.'}
                </span>
              </div>

              <div className="pt-2">
                <Link
                  to="/map"
                  data-testid="guest-open-map-btn"
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 rounded-full bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm sm:text-[15px] font-semibold shadow-[0_6px_16px_rgba(8,127,91,0.20)] transition-all"
                >
                  <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Khám phá bản đồ nông nghiệp</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Right: Clean 8-Province Interactive Grid */}
            <div className="lg:col-span-7">
              {statsStatus === 'error' ? (
                <div className="rounded-2xl border border-red-200 bg-red-50/70 p-5 flex flex-wrap items-center justify-between gap-3 text-sm text-red-900">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                    <span>{statsErrorMessage || 'Chưa tải được dữ liệu nguồn cung khu vực.'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onForceRefresh}
                    className="font-semibold underline cursor-pointer"
                  >
                    Thử lại
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {provinceItems.map((item) => {
                    const hasData = item.level !== 'none'
                    return (
                      <Link
                        key={item.code}
                        to={`/map?province=${item.code}`}
                        className={`group rounded-2xl border px-4 py-3.5 flex items-center justify-between gap-3 transition-all ${
                          item.level === 'aggregate'
                            ? 'border-emerald-300 bg-[#F2FAF5] hover:border-[#087F5B] hover:shadow-xs'
                            : item.level === 'presence'
                              ? 'border-emerald-200/80 bg-[#F8FCF9] hover:border-[#087F5B]'
                              : 'border-slate-200/90 bg-[#FAFAF7] hover:border-emerald-300 hover:bg-white hover:shadow-2xs'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                              hasData
                                ? 'bg-[#087F5B] text-white'
                                : 'bg-white border border-slate-200/90 text-slate-400 group-hover:text-[#087F5B] group-hover:border-emerald-200'
                            }`}
                          >
                            <MapPin className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="font-heading text-[15px] font-bold text-[#063D2C] truncate">
                              {item.shortName}
                            </div>
                            {statsStatus === 'loading' ? (
                              <div className="h-3.5 w-20 mt-1 rounded bg-slate-200/70 animate-pulse" />
                            ) : item.disclosed ? (
                              <div className="text-xs text-emerald-900 font-semibold tabular-nums mt-0.5">
                                {formatKgValue(item.disclosed.availableQuantityKg)} ·{' '}
                                {item.disclosed.approvedListingsCount} tin
                              </div>
                            ) : item.level === 'presence' ? (
                              <div className="text-xs text-[#087F5B] font-medium mt-0.5">
                                Có nguồn cung
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <ArrowRight
                          className={`w-4 h-4 shrink-0 transition-all group-hover:translate-x-0.5 ${
                            hasData
                              ? 'text-[#087F5B]'
                              : 'text-slate-300 group-hover:text-[#087F5B]'
                          }`}
                          aria-hidden="true"
                        />
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 4 — KẾT NỐI NHƯ THẾ NÀO? (LIGHT HORIZONTAL 4-STEP FLOW)     */}
      {/* =================================================================== */}
      <section
        id="guest-process-section"
        className="bg-[#F2F8F4] border-y border-emerald-900/8"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-8">
          <div className="max-w-xl mx-auto text-center space-y-1.5">
            <h2 className="font-heading text-[28px] sm:text-[32px] font-bold text-[#063D2C] tracking-[-0.02em]">
              Kết nối như thế nào?
            </h2>
            <p className="text-[15px] sm:text-base text-slate-600">Chỉ với 4 bước đơn giản.</p>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PROCESS_STEPS.map((item, idx) => (
              <li
                key={item.step}
                className="relative rounded-2xl border border-emerald-900/10 bg-white p-5 sm:p-6 shadow-[0_2px_8px_rgba(15,23,42,0.03)] space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#087F5B] text-white font-heading text-xs font-bold inline-flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-[0.06em] text-[#087F5B]">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-heading text-base sm:text-lg font-bold text-[#063D2C] pt-1">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600">{item.copy}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 5 — CÂU HỎI THƯỜNG GẶP (BALANCED 12-COL EDITORIAL LAYOUT)   */}
      {/* =================================================================== */}
      <section
        id="output-support-faq-section"
        className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Context & Guide CTA */}
          <div className="lg:col-span-4 space-y-4">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.12em] text-[#087F5B]">
              Hỗ trợ &amp; Giải đáp
            </span>
            <h2 className="font-heading text-[28px] sm:text-[32px] font-extrabold text-[#063D2C] tracking-[-0.02em] leading-tight">
              Câu hỏi thường gặp
            </h2>
            <p className="text-[15px] text-slate-600 leading-relaxed">
              Giải đáp nhanh về bảo mật thông tin vườn, cách giữ chỗ sản lượng và phạm vi thỏa thuận
              trên MEKAGREEN.
            </p>
            <div className="pt-1">
              <Link
                to="/guide"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-full border border-emerald-900/20 bg-white hover:bg-[#F2F8F4] text-[#063D2C] text-sm font-semibold shadow-2xs transition-colors"
              >
                <span>Xem hướng dẫn chi tiết</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right Elevated Accordion Cards */}
          <div className="lg:col-span-8 space-y-3">
            {GUEST_FAQS.map((faq, idx) => {
              const isOpen = openFaqId === faq.id
              return (
                <div
                  key={faq.id}
                  className={`rounded-2xl border bg-white transition-all overflow-hidden ${
                    isOpen
                      ? 'border-emerald-300 shadow-[0_8px_24px_rgba(6,61,44,0.06)]'
                      : 'border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:border-emerald-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[60px] px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full text-xs font-bold font-heading inline-flex items-center justify-center shrink-0 tabular-nums transition-colors ${
                          isOpen
                            ? 'bg-[#087F5B] text-white'
                            : 'bg-[#E8F5EC] text-[#063D2C]'
                        }`}
                      >
                        0{idx + 1}
                      </span>
                      <span
                        className={`text-[15px] sm:text-base font-bold leading-snug ${
                          isOpen ? 'text-[#063D2C]' : 'text-slate-900'
                        }`}
                      >
                        {faq.question}
                      </span>
                    </div>
                    <span
                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 transition-all ${
                        isOpen
                          ? 'bg-[#E8F5EC] text-[#087F5B] rotate-180'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                      aria-hidden="true"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 pl-[54px] sm:pl-[66px] text-sm sm:text-[15px] text-slate-600 leading-relaxed">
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
