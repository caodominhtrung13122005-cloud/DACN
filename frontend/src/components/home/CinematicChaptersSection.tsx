import { useEffect, useRef } from 'react'

import scene1Img from '../../assets/story-scene-1-terroir.webp'
import scene2Img from '../../assets/story-scene-2-harvest.webp'
import scene3Img from '../../assets/story-scene-3-mekong.webp'

interface ChapterData {
  id: string
  stepNumber: string
  badgeText: string
  titleLine1: string
  titleLine2: string
  description: string
  image: string
  imageAlt: string
  activeDotIndex: number
  desktopGradientClass: string
  mobileGradientClass: string
  topVignetteClass: string
  bottomVignetteClass: string
}

const CHAPTERS: ChapterData[] = [
  {
    id: 'chapter-01',
    stepNumber: '01',
    badgeText: '01 / QUẢN LÝ CANH TÁC —',
    titleLine1: 'TỪ VÙNG ĐẤT',
    titleLine2: 'ĐẾN MÙA VỤ XANH',
    description:
      'Số hóa hồ sơ vùng trồng, theo dõi lịch thời vụ và ghi nhận dữ liệu canh tác bài bản ngay từ đầu vụ.',
    image: scene1Img,
    imageAlt: 'Vùng đất phù sa và vườn cây ăn trái Nam Bộ',
    activeDotIndex: 0,
    desktopGradientClass:
      'bg-gradient-to-r from-[#021308]/75 via-[#021308]/42 via-38% to-transparent to-68%',
    mobileGradientClass:
      'bg-gradient-to-r from-[#021308]/80 via-[#021308]/55 to-[#021308]/20',
    topVignetteClass:
      'h-16 bg-gradient-to-b from-[#021308]/30 to-transparent',
    bottomVignetteClass:
      'h-16 bg-gradient-to-t from-[#021308]/35 to-transparent',
  },
  {
    id: 'chapter-02',
    stepNumber: '02',
    badgeText: '02 / NGUỒN THU HOẠCH —',
    titleLine1: 'CHUẨN BỊ MÙA VỤ,',
    titleLine2: 'CHIA SẺ NGUỒN THU HOẠCH',
    description:
      'Theo dõi tiến độ mùa vụ, ước tính sản lượng và chuẩn bị thông tin đợt thu hoạch rõ ràng trước khi kết nối với đơn vị thu mua.',
    image: scene2Img,
    imageAlt: 'Theo dõi mùa vụ và chuẩn bị nguồn nông sản dự kiến thu hoạch tại Nam Bộ',
    activeDotIndex: 1,
    desktopGradientClass:
      'bg-gradient-to-r from-[#021308]/85 via-[#021308]/55 via-35% to-transparent to-60%',
    mobileGradientClass:
      'bg-gradient-to-r from-[#021308]/88 via-[#021308]/65 to-[#021308]/25',
    topVignetteClass:
      'h-16 bg-gradient-to-b from-[#021308]/30 to-transparent',
    bottomVignetteClass:
      'h-16 bg-gradient-to-t from-[#021308]/35 to-transparent',
  },
  {
    id: 'chapter-03',
    stepNumber: '03',
    badgeText: '03 / KẾT NỐI ĐẦU RA —',
    titleLine1: 'TỪ VÙNG SẢN XUẤT',
    titleLine2: 'ĐẾN ĐỐI TÁC THU MUA',
    description:
      'Hỗ trợ kết nối thông tin nguồn nông sản giữa nhà vườn và đơn vị thu mua tại Nam Bộ trên cơ sở dữ liệu vùng trồng minh bạch.',
    image: scene3Img,
    imageAlt: 'Dòng sông Mekong và kết nối đầu ra nông sản Nam Bộ',
    activeDotIndex: 2,
    desktopGradientClass:
      'bg-gradient-to-r from-[#021308]/80 via-[#021308]/45 via-38% to-transparent to-65%',
    mobileGradientClass:
      'bg-gradient-to-r from-[#021308]/82 via-[#021308]/55 to-[#021308]/20',
    topVignetteClass:
      'h-16 bg-gradient-to-b from-[#021308]/25 to-transparent',
    bottomVignetteClass:
      'h-16 bg-gradient-to-t from-[#021308]/30 to-transparent',
  },
]

export function CinematicChaptersSection() {
  const containerRef = useRef<HTMLElement | null>(null)

  // Asynchronous image pre-decoding off the main thread
  useEffect(() => {
    const images = [scene1Img, scene2Img, scene3Img]
    images.forEach((src) => {
      const img = new Image()
      img.src = src
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {})
      }
    })
  }, [])

  return (
    <section
      ref={containerRef}
      data-story-section="cinematic-chapters"
      className="cinematic-chapters-section relative w-full bg-[#021308] text-white divide-y divide-emerald-950/40"
    >
      {CHAPTERS.map((chapter, index) => (
        <article
          key={chapter.id}
          id={chapter.id}
          data-chapter-index={index + 1}
          className="chapter-card relative w-full min-h-[460px] sm:min-h-[520px] lg:min-h-[88vh] flex items-center overflow-hidden"
        >
          {/* 1. INDEPENDENT FULL-BLEED BACKGROUND IMAGE (Zero gap, pure cover) */}
          <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
            <img
              src={chapter.image}
              alt={chapter.imageAlt}
              className="w-full h-full min-h-full object-cover object-center"
              loading={index === 0 ? 'eager' : 'lazy'}
              decoding="async"
            />

            {/* Asymmetric cinematic gradient protection */}
            {/* Desktop Left-to-Right protection: Tailored per chapter */}
            <div className={`absolute inset-0 ${chapter.desktopGradientClass} pointer-events-none z-10 hidden lg:block`} />

            {/* Mobile Full-width readable gradient tint */}
            <div className={`absolute inset-0 ${chapter.mobileGradientClass} pointer-events-none z-10 lg:hidden`} />

            {/* Top and Bottom soft atmospheric edge vignettes */}
            <div className={`absolute inset-x-0 top-0 ${chapter.topVignetteClass} pointer-events-none z-10`} />
            <div className={`absolute inset-x-0 bottom-0 ${chapter.bottomVignetteClass} pointer-events-none z-10`} />
          </div>

          {/* 2. STABLE FOREGROUND CONTENT */}
          <div className="relative z-20 w-full max-w-7xl mx-auto px-6 lg:px-8 py-16 sm:py-20 lg:py-24 flex items-center">
            <div
              data-aos={index === 1 ? 'fade-right' : 'fade-up'}
              data-aos-duration="850"
              className="chapter-content relative w-full max-w-3xl flex items-start gap-6 lg:gap-9"
            >
              {/* Elegant Vertical Dot Indicator */}
              <div
                className="flex flex-col items-center justify-between h-32 pt-2 pb-2 shrink-0 select-none"
                aria-hidden="true"
              >
                {/* Dot 1 */}
                <div className="relative w-4 h-4 flex items-center justify-center">
                  <span className="w-2.5 h-2.5 rounded-full bg-white/35" />
                  {chapter.activeDotIndex === 0 && (
                    <span className="absolute inset-0 rounded-full bg-[#F59E0B] shadow-[0_0_14px_rgba(245,158,11,0.65)] scale-100" />
                  )}
                </div>

                <span className="w-[2px] h-10 bg-white/20" />

                {/* Dot 2 */}
                <div className="relative w-4 h-4 flex items-center justify-center">
                  <span className="w-2.5 h-2.5 rounded-full bg-white/35" />
                  {chapter.activeDotIndex === 1 && (
                    <span className="absolute inset-0 rounded-full bg-[#F59E0B] shadow-[0_0_14px_rgba(245,158,11,0.65)] scale-100" />
                  )}
                </div>

                <span className="w-[2px] h-10 bg-white/20" />

                {/* Dot 3 */}
                <div className="relative w-4 h-4 flex items-center justify-center">
                  <span className="w-2.5 h-2.5 rounded-full bg-white/35" />
                  {chapter.activeDotIndex === 2 && (
                    <span className="absolute inset-0 rounded-full bg-[#F59E0B] shadow-[0_0_14px_rgba(245,158,11,0.65)] scale-100" />
                  )}
                </div>
              </div>

              {/* Typography Block */}
              <div className="flex-1">
                <span className="text-amber-400 font-mono text-xs sm:text-sm font-bold tracking-widest uppercase block mb-3">
                  {chapter.badgeText}
                </span>

                <h2 className="font-heading font-extrabold text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-[1.14]">
                  <span className="block text-white">{chapter.titleLine1}</span>
                  <span className="block text-emerald-400 bg-gradient-to-r from-emerald-300 to-teal-200 bg-clip-text text-transparent mt-1">
                    {chapter.titleLine2}
                  </span>
                </h2>

                <p className="mt-4 text-base sm:text-lg text-emerald-100/90 leading-relaxed font-normal max-w-xl">
                  {chapter.description}
                </p>

                {/* Chapter Progress Cue (Subtle textual cue) */}
                <div className="mt-6 flex items-center gap-2 text-xs font-mono text-emerald-300/60 uppercase tracking-wider">
                  <span>Chương {chapter.stepNumber}</span>
                  <span className="text-white/20">/</span>
                  <span>03 Chương Hành Trình</span>
                </div>
              </div>
            </div>
          </div>
        </article>
      ))}
    </section>
  )
}

export default CinematicChaptersSection

