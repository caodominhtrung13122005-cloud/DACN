import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Sprout,
  Users,
} from 'lucide-react'
import ctaFruitsImg from '../../assets/cta-banner-mekong-fruits.webp'

export function PreFooterCtaBanner() {
  return (
    <aside
      aria-label="Kêu gọi hành động liên kết mùa vụ"
      data-component="prefooter-cta"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mb-14 sm:-mb-18 lg:-mb-20 relative z-20"
    >
      <div className="bg-[#FAFCF8] rounded-3xl lg:rounded-[32px] border border-stone-200/90 shadow-[0_20px_50px_rgba(0,0,0,0.12)] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Column: Badge, Headline, Subtitle, CTAs, 3 Value Pairs (50% on Desktop) */}
          <div className="lg:col-span-6 xl:col-span-6 p-6 sm:p-7 lg:p-8 flex flex-col justify-between space-y-4 lg:space-y-4.5 relative z-10 bg-[#FAFCF8]">
            {/* Top Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold tracking-wider uppercase border border-emerald-200/80 shadow-2xs self-start">
              <Sprout className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>KẾT NỐI CÙNG MEKAGREEN</span>
            </div>

            {/* Core Headline & Subtitle */}
            <div className="space-y-2">
              <div className="relative inline-block">
                <h2 className="font-heading font-extrabold text-2xl sm:text-3xl lg:text-[2.2rem] text-stone-900 tracking-tight leading-[1.15]">
                  Chủ động mùa vụ.
                  <br />
                  <span className="text-emerald-950">Mở rộng kết nối.</span>
                </h2>
                {/* Floating subtle green leaf accent */}
                <span className="hidden sm:inline-block absolute -top-1 -right-7 text-emerald-600/70 pointer-events-none" aria-hidden="true">
                  <svg className="w-5 h-5 rotate-12 fill-emerald-600/60" viewBox="0 0 24 24">
                    <path d="M17.5 2.5C12 3 5 8 5 15c0 4 3 7 7 7 7 0 12-7 12.5-12.5-.5-5-2-7-7-7zm-4.5 13.5c-2.5 0-4.5-2-4.5-4.5 0-3 3-5.5 5.5-6.5.5 2.5 0 5.5-1 8.5v2.5z" />
                  </svg>
                </span>
              </div>

              <p className="text-xs sm:text-[13.5px] text-stone-600 leading-relaxed max-w-lg">
                Một nền tảng dành cho nhà vườn, hợp tác xã và đơn vị thu mua, kết nối nguồn cung nông sản Nam Bộ một cách minh bạch, hiệu quả và bền vững.
              </p>
            </div>

            {/* Dual CTA Action Buttons — Side-by-side on desktop */}
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              <Link
                to="/output-support"
                className="group inline-flex items-center gap-2.5 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-emerald-800 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all active:scale-[0.98]"
              >
                <span>Khám phá nguồn cung ngay</span>
                <span className="w-5 h-5 rounded-full bg-white text-emerald-800 flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform shadow-2xs">
                  <ArrowRight className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                </span>
              </Link>

              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white hover:bg-emerald-50/60 text-emerald-950 font-semibold text-xs sm:text-sm border border-emerald-600/70 hover:border-emerald-700 shadow-2xs transition-all active:scale-[0.98]"
              >
                <span>Đăng ký Nhà vườn / HTX</span>
                <ChevronRight className="w-4 h-4 text-emerald-800" aria-hidden="true" />
              </Link>
            </div>

            {/* 3 Two-Line Value Badges (Pixel-Faithful to Mockup) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-stone-200/70">
              {/* Item 1: Kết nối trực tiếp / Không qua trung gian */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
                </div>
                <div className="flex flex-col">
                  <span className="font-heading font-bold text-xs text-stone-900 leading-tight">
                    Kết nối trực tiếp
                  </span>
                  <span className="text-[10.5px] text-stone-500 leading-tight">
                    Không qua trung gian
                  </span>
                </div>
              </div>

              {/* Item 2: Thông tin minh bạch / Cập nhật theo thời gian thực */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
                </div>
                <div className="flex flex-col">
                  <span className="font-heading font-bold text-xs text-stone-900 leading-tight">
                    Thông tin minh bạch
                  </span>
                  <span className="text-[10.5px] text-stone-500 leading-tight">
                    Cập nhật thời gian thực
                  </span>
                </div>
              </div>

              {/* Item 3: Đồng hành bền vững / Vì nông sản Nam Bộ */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <Users className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
                </div>
                <div className="flex flex-col">
                  <span className="font-heading font-bold text-xs text-stone-900 leading-tight">
                    Đồng hành bền vững
                  </span>
                  <span className="text-[10.5px] text-stone-500 leading-tight">
                    Vì nông sản Nam Bộ
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Full-Bleed Mekong River Orchard Visual (50% on Desktop) */}
          <div className="lg:col-span-6 xl:col-span-6 relative min-h-[240px] sm:min-h-[280px] lg:min-h-0 bg-stone-100 overflow-hidden">
            {/* Clean Landscape Photography Asset (Full Coverage 100% from top to bottom) */}
            <img
              src={ctaFruitsImg}
              alt="Cảnh quan sông nước miệt vườn và trái cây thu hoạch Nam Bộ"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-center lg:object-left"
            />

            {/* Desktop Organic S-Curve Divider Decoration */}
            <div
              className="hidden lg:block absolute inset-y-0 -left-1 w-12 pointer-events-none fill-[#FAFCF8]"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 100 400"
                preserveAspectRatio="none"
                className="w-full h-full"
              >
                <path d="M0,0 L0,400 Q45,260 20,200 Q-5,140 25,70 Q45,20 0,0 Z" />
              </svg>
            </div>

            {/* Mobile soft top-fade bridge */}
            <div
              className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent lg:hidden pointer-events-none"
              aria-hidden="true"
            />

            {/* Floating Organic Leaf Badge (Upper Right Corner per Mockup) */}
            <div className="absolute top-3 right-3 sm:top-4 sm:right-4 bg-emerald-950/85 backdrop-blur-xs border border-emerald-500/40 rounded-2xl px-3 py-2 text-center shadow-lg pointer-events-none max-w-[170px]">
              <div className="text-[13px] font-medium italic text-emerald-200 tracking-wide leading-tight">
                Nông sản Nam Bộ
              </div>
              <div className="text-[9px] font-extrabold text-white tracking-wider uppercase pt-0.5 leading-tight">
                KẾT NỐI GIÁ TRỊ VƯƠN XA HƠN
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

export default PreFooterCtaBanner
