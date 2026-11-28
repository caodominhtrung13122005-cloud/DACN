import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Sprout } from 'lucide-react'

import { CinematicChaptersSection } from '../../components/home/CinematicChaptersSection'
import { SolutionsCarouselSection } from '../../components/home/SolutionsCarouselSection'
import { EcosystemSection } from '../../components/home/EcosystemSection'
import { PartnerCollaborationBanner } from '../../components/common/PartnerCollaborationBanner'
import { FloatingQuickActions } from '../../components/common/FloatingQuickActions'
import { refreshAOS } from '../../utils/smoothScroll'

// Responsive WebP Hero Images (800w for mobile, 1600w for desktop — clean landscape without embedded UI)
import heroImg800Webp from '../../assets/hero-mekong-orchard-800.webp'
import heroImg1600Webp from '../../assets/hero-mekong-orchard-1600.webp'

interface FarmingChallengeItem {
  id: string
  number: '01' | '02' | '03'
  contextTag: string
  title: string
  description: string
  imageSrc: string
  imageAlt: string
  objectPositionClass: string
}

const FARMING_CHALLENGES: FarmingChallengeItem[] = [
  {
    id: 'challenge-area-season',
    number: '01',
    contextTag: 'Diện tích • Giống cây • Mùa vụ',
    title: 'Thông tin vùng trồng và mùa vụ chưa tập trung?',
    description:
      'Diện tích thửa vườn, giống cây và lịch mùa vụ khi chưa được lưu trữ rõ ràng sẽ gây khó khăn cho việc theo dõi sản xuất qua từng năm.',
    imageSrc: '/images/challenges/challenge-03-orchard-logbook.webp',
    imageAlt:
      'Nhà vườn ghi chép và tổng hợp thông tin diện tích vùng trồng, lịch mùa vụ trực tiếp tại vườn',
    objectPositionClass: 'object-center',
  },
  {
    id: 'challenge-harvest-info',
    number: '02',
    contextTag: 'Sản lượng • Thời gian thu hoạch',
    title: 'Khó chia sẻ thông tin nguồn thu hoạch?',
    description:
      'Thông tin về sản lượng dự kiến và khung thời gian thu hoạch nếu chưa được chuẩn bị sớm sẽ khó chia sẻ hiệu quả tới các đơn vị thu mua.',
    imageSrc: '/images/challenges/challenge-02-growth-contrast.webp',
    imageAlt:
      'Theo dõi đà sinh trưởng và ước tính sản lượng trái trước kỳ thu hoạch tại vườn cây ăn trái Nam Bộ',
    objectPositionClass: 'object-center',
  },
  {
    id: 'challenge-buyer-connection',
    number: '03',
    contextTag: 'Nhà vườn • Đối tác thu mua',
    title: 'Cần thêm cơ hội tiếp cận đơn vị thu mua?',
    description:
      'Nhà vườn cần kênh kết nối có kiểm soát với đơn vị thu mua, trong khi đối tác cần thông tin nguồn nông sản có nguồn gốc khai báo rõ ràng.',
    imageSrc: '/images/challenges/challenge-01-abnormal-signs.webp',
    imageAlt:
      'Kiểm tra chất lượng nông sản tại vườn nhằm chuẩn bị thông tin minh bạch trước khi kết nối đơn vị thu mua',
    objectPositionClass: 'object-center',
  },
]

export function HomePage() {
  const homeRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    refreshAOS()
  }, [])

  return (
    <div ref={homeRef} className="text-stone-900 bg-[#FAFAF7]">
      <div data-header-dark-zone>
        {/* =========================================================================
            SECTION 1: HERO SECTION (Clean Photographic Background + Transparent Glass)
            No embedded UI, no ghost text, verified clean landscape
            ========================================================================= */}
        <section className="relative min-h-[600px] sm:min-h-[660px] lg:min-h-screen lg:min-h-[100svh] flex items-center overflow-hidden">
          {/* Hero Background Image Container */}
          <div className="absolute inset-0 z-0 overflow-hidden">
            <picture className="mekagreen-hero-picture">
              <source
                type="image/webp"
                srcSet={`${heroImg800Webp} 800w, ${heroImg1600Webp} 1600w`}
                sizes="(max-width: 768px) 800px, 1600px"
              />
              <img
                src={heroImg1600Webp}
                srcSet={`${heroImg800Webp} 800w, ${heroImg1600Webp} 1600w`}
                sizes="(max-width: 768px) 800px, 1600px"
                width={1600}
                height={900}
                fetchPriority="high"
                decoding="async"
                alt="Cảnh quan miệt vườn Nam Bộ trù phú bên dòng sông uốn lượn lúc hoàng hôn (Hình ảnh minh họa tạo bởi AI, biểu trưng vùng trồng Nam Bộ)"
                className="mekagreen-hero-kenburns"
              />
            </picture>
            {/* Controlled dark gradient from left to transparent right:
                Protects text readability on left while preserving vivid orchard scenery on right */}
            <div className="absolute inset-0 bg-gradient-to-r from-stone-950/80 via-stone-950/50 to-stone-950/20 lg:from-stone-950/70 lg:via-stone-950/35 lg:via-40% lg:to-transparent pointer-events-none" />
          </div>

          {/* Hero Content (pt-28 to clear the Floating Glass Header smoothly) */}
          <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 lg:pt-36 pb-16 sm:pb-20">
            <div className="max-w-3xl lg:max-w-[820px]">
              {/* Pill Badge */}
              <div
                data-aos="fade-down"
                data-aos-duration="750"
                className="hero-pill-badge inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-950/75 border border-white/25 text-emerald-200 text-xs font-semibold mb-6 shadow-sm"
              >
                <Sprout className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span className="tracking-wider uppercase font-semibold">NỀN TẢNG NÔNG NGHIỆP SỐ NAM BỘ</span>
              </div>

              {/* Main Headline */}
              <h1
                data-aos="fade-up"
                data-aos-duration="800"
                data-aos-delay="50"
                className="hero-headline font-heading font-extrabold text-3xl sm:text-4xl lg:text-[44px] xl:text-[48px] text-white tracking-tight leading-[1.18] drop-shadow-sm"
              >
                <span className="hero-headline-left block">
                  Quản lý vùng trồng rõ ràng
                </span>
                <span className="sr-only"> – </span>
                <span className="hero-headline-right block mt-1 sm:mt-1.5">
                  Kết nối nguồn cung hiệu quả
                </span>
              </h1>

              {/* Description */}
              <p
                data-aos="fade-up"
                data-aos-duration="800"
                data-aos-delay="110"
                className="hero-description mt-4 sm:mt-5 text-base sm:text-lg text-emerald-100/95 max-w-2xl leading-relaxed font-normal"
              >
                MEKAGREEN hướng tới hỗ trợ nhà vườn quản lý thông tin sản xuất, chuẩn bị nguồn thu hoạch và kết nối với các đối tác thu mua nông sản tại Nam Bộ.
              </p>

              {/* Primary & Secondary CTA Buttons */}
              <div
                data-aos="fade-up"
                data-aos-duration="800"
                data-aos-delay="170"
                className="hero-cta-group mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-4"
              >
                <Link
                  to="/farming-solutions"
                  className="w-full sm:w-auto text-base font-semibold shadow-lg px-7 py-3.5 bg-emerald-700 hover:bg-emerald-600 border border-emerald-500/30 text-white rounded-xl flex items-center justify-center gap-2.5 transition-[background-color,box-shadow,transform] active:scale-[0.98]"
                >
                  <span>Khám phá giải pháp</span>
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </Link>
                <Link
                  to="/output-support"
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl font-heading font-semibold text-base text-white bg-stone-950/35 border border-white/60 hover:border-white hover:bg-white/15 transition-colors flex items-center justify-center cursor-pointer"
                >
                  Tìm hiểu kết nối đầu ra
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================================
            SECTION 2: CINEMATIC STORYTELLING SECTION — 3 CHAPTERS
            Official Approved Architecture: 3 Full-bleed Native Scroll Chapters
            ========================================================================= */}
        <CinematicChaptersSection />
      </div>

      {/* =========================================================================
          SECTION 3: THẤU HIỂU NHÀ VƯỜN — 3 TÌNH HUỐNG CANH TÁC THỰC TẾ
          Centered Header + 3 Editorial Agricultural Storytelling Cards
          ========================================================================= */}
      <section className="farming-challenges-section relative py-13 sm:py-16 bg-[#F5F2E9] border-b border-stone-300/50 overflow-hidden">
        {/* Warm ambient orchard light wash */}
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(8,127,91,0.06)_0%,transparent_65%)] pointer-events-none"
          aria-hidden="true"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Centered Prominent Section Header */}
          <div
            data-aos="fade-up"
            data-aos-duration="800"
            className="section-heading-challenges max-w-5xl mx-auto text-center mb-8 sm:mb-10"
          >
            <div className="inline-flex items-center justify-center gap-2.5 text-xs font-bold uppercase tracking-[0.08em] text-[#087F5B]">
              <span className="w-6 h-0.5 bg-[#087F5B] rounded-full" aria-hidden="true" />
              <span>THẤU HIỂU NHÀ VƯỜN</span>
              <span className="w-6 h-0.5 bg-[#087F5B] rounded-full" aria-hidden="true" />
            </div>

            <h2 className="mt-3 text-[26px] sm:text-3xl lg:text-[2.05rem] xl:text-[2.2rem] font-heading font-extrabold text-[#063D2C] tracking-tight leading-[1.22]">
              Từ quản lý vùng sản xuất đến chuẩn bị nguồn cung đầu ra
            </h2>

            <p className="mt-3 text-sm sm:text-[15px] text-stone-700 leading-relaxed max-w-2xl mx-auto text-pretty">
              Tập hợp rõ thông tin diện tích, theo dõi mùa vụ và chuẩn bị dữ liệu thu hoạch giúp nhà vườn Nam Bộ chủ động hơn khi kết nối với đơn vị thu mua.
            </p>
          </div>

          {/* 3 Editorial Agricultural Storytelling Cards — 1 col mobile, 2 col tablet, 3 col horizontal desktop */}
          <div className="farming-challenges-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch">
            {FARMING_CHALLENGES.map((item, idx) => (
              <article
                key={item.id}
                data-aos="fade-up"
                data-aos-duration="750"
                data-aos-delay={idx * 80}
                className={`farming-challenge-card group relative bg-white rounded-2xl overflow-hidden border border-emerald-950/12 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-[transform,box-shadow] duration-200 flex flex-col ${
                  idx === 2 ? 'md:col-span-2 lg:col-span-1' : ''
                }`}
              >
                {/* Authentic Agricultural Photograph (16:10 Ratio) */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-200">
                  <img
                    src={item.imageSrc}
                    alt={item.imageAlt}
                    width={960}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full object-cover ${item.objectPositionClass} group-hover:scale-[1.03] transition-transform duration-300`}
                  />

                  {/* Localized edge scrim */}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#05291D]/45 via-transparent to-black/10 pointer-events-none"
                    aria-hidden="true"
                  />

                  {/* 01 / 02 / 03 Badge */}
                  <div className="absolute top-3.5 left-3.5 z-10">
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center min-w-[2.25rem] h-8 px-2.5 rounded-lg bg-[#063D2C]/88 backdrop-blur-xs border border-white/25 font-heading font-extrabold text-sm text-[#D8F5A2] tracking-tight shadow-xs select-none"
                    >
                      {item.number}
                    </span>
                  </div>

                  {/* Context Tag Pill */}
                  <div className="absolute bottom-3 left-3.5 right-3.5 z-10 flex items-center">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide text-white bg-[#063D2C]/80 backdrop-blur-xs border border-white/20 shadow-xs">
                      {item.contextTag}
                    </span>
                  </div>
                </div>

                {/* Editorial Content Body */}
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between bg-white border-t border-emerald-950/8">
                  <div>
                    <h3 className="font-heading font-extrabold text-[18px] sm:text-[19.5px] text-[#063D2C] tracking-[-0.015em] leading-snug mb-2.5">
                      {item.title}
                    </h3>
                    <p className="text-sm sm:text-[14.5px] text-stone-700 leading-relaxed font-normal">
                      {item.description}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 4: KHÁM PHÁ GIẢI PHÁP MEKAGREEN — SLIDER 4 CHỨC NĂNG TƯƠNG TÁC
          Card 01: Quản lý vùng trồng và mùa vụ (/farming-solutions)
          Card 02: Kết nối nguồn cung nông sản (/output-support - Đang phát triển)
          Card 03: Bản đồ nông nghiệp Nam Bộ (/map - Ảnh tĩnh trên cao, NO Leaflet embed)
          Card 04: Meka AI (/farming-solutions/ai - Đang phát triển)
          ========================================================================= */}
      <SolutionsCarouselSection />

      {/* =========================================================================
          SECTION 5: HỆ SINH THÁI MEKAGREEN (Đồng hành phát triển bền vững)
          Khối hình ảnh đối tác thực tế (trái) và 5 nhóm đối tượng sinh thái (phải)
          ========================================================================= */}
      <EcosystemSection />

      {/* =========================================================================
          SECTION 6: PARTNER COLLABORATION BANNER (Đồng hành cùng MEKAGREEN)
          ========================================================================= */}
      <PartnerCollaborationBanner />

      {/* =========================================================================
          SECTION 7: FLOATING MEKA AI QUICK ACTIONS (Strictly UI-Only)
          ========================================================================= */}
      <FloatingQuickActions />
    </div>
  )
}

export default HomePage
