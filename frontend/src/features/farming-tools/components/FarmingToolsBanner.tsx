import { ArrowDown, ArrowRight, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import mekongLandscapeImg from '../../../assets/marketplace-hero-orchard.webp'

export type FarmingToolKey = 'design' | 'season' | 'condition'

interface FarmingToolsBannerProps {
  cropName: string
  hasVerifiedProfile: boolean
  isFarmer: boolean
  isBuyer: boolean
  onOpenCropPicker: () => void
  onScrollToTools: () => void
}

/**
 * GĐ3 Hub Hero Banner — Trung tâm Công cụ Nông vụ MEKAGREEN.
 * - Keeps Southern Vietnam orchard photography & #ECF8F0 brand surface.
 * - Adds active crop context chip + 2 clear action CTAs (Open Calculators / Manage Orchard).
 * - High contrast & >= 46px tap targets on Desktop (1440px) and Mobile (390px).
 */
export function FarmingToolsBanner({
  cropName,
  hasVerifiedProfile,
  isFarmer,
  isBuyer,
  onOpenCropPicker,
  onScrollToTools,
}: FarmingToolsBannerProps) {
  const managementTarget = isBuyer
    ? '/buyer'
    : isFarmer
      ? '/farmer/production-areas'
      : `/login?redirect=${encodeURIComponent('/farmer/production-areas')}`

  const managementLabel = isBuyer ? 'Vào Cổng Thương nhân' : 'Quản lý khu vườn'

  return (
    <section
      aria-labelledby="farming-tools-page-title"
      className="relative overflow-hidden rounded-2xl border border-[#CFE7D7] bg-[#ECF8F0] min-h-[208px] sm:min-h-[224px] flex items-center shadow-[0_1px_3px_rgba(6,61,44,0.06)]"
    >
      {/* Real Southern Vietnam Orchard Backdrop */}
      <div
        className="pointer-events-none select-none absolute inset-y-0 right-0 w-full sm:w-[56%] md:w-[52%] overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={mekongLandscapeImg}
          alt=""
          className="h-full w-full object-cover object-[60%_52%] opacity-35 sm:opacity-95 saturate-[1.05] contrast-[1.03]"
          loading="eager"
        />
        <div
          className="hidden sm:block absolute inset-y-0 left-0 w-44 md:w-56 lg:w-64"
          style={{
            background:
              'linear-gradient(90deg, #ECF8F0 0%, rgba(236,248,240,0.95) 36%, rgba(236,248,240,0.52) 70%, rgba(236,248,240,0) 100%)',
          }}
        />
        <div className="sm:hidden absolute inset-0 bg-gradient-to-r from-[#ECF8F0] via-[#ECF8F0]/90 to-[#ECF8F0]/65" />
      </div>

      <div className="relative z-10 w-full px-5 py-6 sm:px-8 sm:py-7 lg:px-10 max-w-[680px] space-y-4">
        {/* Active Crop Context Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#CFE7D7] text-[13px] font-bold text-[#063D2C]">
            <Sprout className="w-3.5 h-3.5 text-[#166534] shrink-0" aria-hidden="true" />
            <span>Đang chọn: {cropName}</span>
            <span
              className={`ml-0.5 px-2 py-0.5 rounded-full text-[12px] font-semibold ${
                hasVerifiedProfile
                  ? 'bg-[#DCFCE7] text-[#166534]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {hasVerifiedProfile ? 'Hồ sơ chuẩn' : 'Tham chiếu'}
            </span>
          </span>
          <button
            type="button"
            id="hero-change-crop-btn"
            onClick={onOpenCropPicker}
            className="min-h-[34px] px-3 py-1 rounded-full bg-white/90 hover:bg-white border border-[#CFE7D7] hover:border-[#166534] text-[13px] font-bold text-[#14532D] transition-colors cursor-pointer"
          >
            Đổi cây
          </button>
        </div>

        <div className="space-y-1.5">
          <h1
            id="farming-tools-page-title"
            className="font-heading font-extrabold text-[28px] sm:text-[32px] lg:text-[36px] text-[#063D2C] tracking-[-0.02em] leading-tight"
          >
            Trung tâm Công cụ Nông vụ
          </h1>
          <p className="text-[15px] sm:text-[17px] text-[#334155] leading-relaxed font-medium max-w-[560px]">
            Tính số cây giống, lập lịch mùa vụ và kiểm tra độ mặn – pH đất cho 52 loại cây trồng
            Nam Bộ. Dùng trực tiếp không cần đăng nhập.
          </p>
        </div>

        {/* Two Primary Action CTAs */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-0.5">
          <button
            type="button"
            id="hero-open-tools-btn"
            onClick={onScrollToTools}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Mở công cụ tính toán</span>
            <ArrowDown className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          <Link
            id="hero-manage-garden-link"
            to={managementTarget}
            className="min-h-[46px] px-5 py-2.5 rounded-xl border border-[#B7DEC4] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>{managementLabel}</span>
            <ArrowRight className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

export default FarmingToolsBanner
