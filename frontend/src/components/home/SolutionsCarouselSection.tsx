import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Compass, Sparkles, Sprout, TrendingUp } from 'lucide-react'
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'

interface SolutionSlideItem {
  id: string
  number: '01' | '02' | '03' | '04'
  category: string
  title: string
  description: string
  imageSrc: string
  imageAlt: string
  badge: 'Đang hoạt động' | 'Trợ lý tham khảo' | 'Đang phát triển' | 'Lộ trình'
  link?: string
  action?: 'open_meka_ai'
  linkText?: string
  icon: typeof Sprout
}

const SOLUTION_SLIDES: SolutionSlideItem[] = [
  {
    id: 'orchard-management',
    number: '01',
    category: 'QUẢN LÝ VÙNG SẢN XUẤT',
    title: 'Quản lý vùng trồng và mùa vụ',
    description:
      'Khai báo diện tích vùng trồng, vị trí hành chính, tiêu chuẩn canh tác, theo dõi mùa vụ và ghi nhận nhật ký chăm sóc theo từng khu vườn.',
    imageSrc: '/images/solutions/solution-01-orchard-management.webp',
    imageAlt:
      'Kỹ thuật viên nông nghiệp sử dụng máy tính bảng quản lý dữ liệu vùng trồng bưởi da xanh',
    badge: 'Đang hoạt động',
    link: '/farming-solutions',
    linkText: 'Khám phá giải pháp',
    icon: Sprout,
  },
  {
    id: 'output-support',
    number: '02',
    category: 'KẾT NỐI ĐẦU RA',
    title: 'Kết nối nguồn cung nông sản',
    description:
      'Nhà vườn đăng nguồn nông sản dự kiến thu hoạch qua kiểm duyệt; đơn vị thu mua tra cứu, gửi đề nghị và xác nhận thỏa thuận hai chiều có kiểm soát.',
    imageSrc: '/images/solutions/solution-05-output-support.webp',
    imageAlt:
      'Hoạt động kiểm tra chất lượng xoài và đóng thùng tại trung tâm thu mua nông sản Vĩnh Long',
    badge: 'Đang hoạt động',
    link: '/output-support',
    linkText: 'Tìm hiểu kết nối đầu ra',
    icon: TrendingUp,
  },
  {
    id: 'agricultural-map',
    number: '03',
    category: 'KHÁM PHÁ ĐỊA BÀN',
    title: 'Bản đồ nông nghiệp Nam Bộ',
    description:
      'Tra cứu tổng hợp nguồn cung đã công bố theo 8 tỉnh/thành Nam Bộ, bảo vệ mặc định tọa độ GPS riêng tư của từng nhà vườn.',
    imageSrc: '/images/solutions/solution-04-agricultural-map.webp',
    imageAlt:
      'Toàn cảnh trên cao những cánh đồng xanh ngắt và dòng kênh thủy lợi tại khu vực Nam Bộ',
    badge: 'Đang hoạt động',
    link: '/map',
    linkText: 'Xem bản đồ nông nghiệp',
    icon: Compass,
  },
  {
    id: 'meka-ai',
    number: '04',
    category: 'CÔNG NGHỆ BỔ TRỢ',
    title: 'Meka AI',
    description:
      'Trợ lý hỏi đáp kỹ thuật cây trồng dạng tham khảo dựa trên thư viện tài liệu đã thẩm định trên MEKAGREEN; không thay thế khuyến cáo trực tiếp của kỹ sư nông nghiệp.',
    imageSrc: '/images/solutions/solution-02-ai-care.webp',
    imageAlt:
      'Kỹ thuật viên nông nghiệp quan sát và kiểm tra sức khỏe lá cây bưởi trong vườn dưới ánh nắng',
    badge: 'Trợ lý tham khảo',
    action: 'open_meka_ai',
    linkText: 'Mở trợ lý Meka AI',
    icon: Sparkles,
  },
]

export function SolutionsCarouselSection() {
  const { openChatWithPrompt } = useMekaAiChat()
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])

  const [activeIndex, setActiveIndex] = useState(0)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)

  // Drag state suppression to prevent accidental navigation when dragging
  const isPointerDownRef = useRef(false)
  const startXRef = useRef(0)
  const startScrollLeftRef = useRef(0)
  const hasDraggedRef = useRef(false)

  // Sync scroll positions, active index, and navigation button availability
  const updateScrollState = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return

    const { scrollLeft, scrollWidth, clientWidth } = el
    const maxScroll = scrollWidth - clientWidth

    setCanScrollLeft(scrollLeft > 8)
    setCanScrollRight(scrollLeft < maxScroll - 8)

    if (maxScroll <= 0) {
      setActiveIndex(0)
      return
    }

    // Map scroll progress smoothly to 0..3 active index
    const scrollFraction = Math.max(0, Math.min(1, scrollLeft / maxScroll))
    const mappedIndex = Math.round(scrollFraction * (SOLUTION_SLIDES.length - 1))
    setActiveIndex(mappedIndex)
  }, [])

  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return

    updateScrollState()

    const handleScroll = () => {
      updateScrollState()
    }

    el.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', updateScrollState)

    return () => {
      el.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', updateScrollState)
    }
  }, [updateScrollState])

  // Get current dynamic step based on first card width + gap
  const getScrollStep = () => {
    const el = scrollContainerRef.current
    if (!el) return 500
    const firstCard = cardRefs.current[0]
    const secondCard = cardRefs.current[1]
    if (firstCard && secondCard) {
      return secondCard.offsetLeft - firstCard.offsetLeft
    }
    return el.clientWidth * 0.8
  }

  // Scroll to explicit index (for pagination dots)
  const scrollToIndex = (index: number) => {
    const el = scrollContainerRef.current
    if (!el) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const maxScroll = el.scrollWidth - el.clientWidth
    let targetScroll = 0

    if (index === 0) {
      targetScroll = 0
    } else if (index === SOLUTION_SLIDES.length - 1) {
      targetScroll = maxScroll
    } else {
      const step = getScrollStep()
      targetScroll = Math.min(maxScroll, Math.max(0, index * step))
    }

    el.scrollTo({
      left: targetScroll,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }

  const handlePrev = () => {
    const el = scrollContainerRef.current
    if (!el) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const step = getScrollStep()
    const targetScroll = Math.max(0, el.scrollLeft - step)

    el.scrollTo({
      left: targetScroll,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }

  const handleNext = () => {
    const el = scrollContainerRef.current
    if (!el) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const maxScroll = el.scrollWidth - el.clientWidth
    const step = getScrollStep()
    const targetScroll = Math.min(maxScroll, el.scrollLeft + step)

    el.scrollTo({
      left: targetScroll,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }

  // Keyboard navigation when container is focused
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      handlePrev()
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      handleNext()
    }
  }

  // Mouse Drag / Pointer handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const el = scrollContainerRef.current
    if (!el) return

    isPointerDownRef.current = true
    startXRef.current = e.clientX
    startScrollLeftRef.current = el.scrollLeft
    hasDraggedRef.current = false
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerDownRef.current) return
    const el = scrollContainerRef.current
    if (!el) return

    const dx = e.clientX - startXRef.current
    if (Math.abs(dx) > 6) {
      hasDraggedRef.current = true
      // Disable snap during active drag for fluid feel
      el.style.scrollSnapType = 'none'
      el.scrollLeft = startScrollLeftRef.current - dx
    }
  }

  const handlePointerUp = () => {
    if (!isPointerDownRef.current) return
    isPointerDownRef.current = false
    const el = scrollContainerRef.current
    if (el) {
      // Re-enable CSS scroll snap
      el.style.scrollSnapType = 'x mandatory'
    }
  }

  // Prevent link click when user dragged the slider
  const handleCardClickCapture = (e: React.MouseEvent) => {
    if (hasDraggedRef.current) {
      e.preventDefault()
      e.stopPropagation()
      hasDraggedRef.current = false
    }
  }

  return (
    <section
      id="solutions-carousel-section"
      aria-label="Khám phá giải pháp MEKAGREEN"
      className="w-full py-12 sm:py-16 bg-gradient-to-b from-[#F5FAF6] via-[#FAFDF9] to-[#F5FAF6] border-b border-emerald-900/10 relative overflow-hidden"
    >
      {/* Ambient botanical background patterns (subtle, 0 horizontal overflow) */}
      <div
        className="absolute -top-12 -left-12 w-56 h-56 opacity-10 pointer-events-none text-[#087F5B]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
          <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
        </svg>
      </div>
      <div
        className="absolute -bottom-12 -right-12 w-56 h-56 opacity-10 pointer-events-none text-[#087F5B] rotate-180"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
          <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
        </svg>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            TIÊU ĐỀ SECTION CĂN GIỮA — ĐÚNG YÊU CẦU OWNER
            Desktop 34-40px, Mobile 26-30px, không rớt dòng cọc cạch
            ===================================================================== */}
        <div
          data-aos="fade-up"
          data-aos-duration="800"
          className="section-heading-carousel max-w-4xl mx-auto text-center mb-7 sm:mb-9"
        >
          <div className="inline-flex items-center justify-center gap-2.5 px-3.5 py-1 rounded-full bg-white/90 border border-[#087F5B]/20 shadow-2xs text-[11px] sm:text-xs font-bold uppercase tracking-[0.09em] text-[#087F5B]">
            <Sprout className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
            <span>GIẢI PHÁP MEKAGREEN</span>
          </div>

          <h2 className="mt-3.5 text-[26px] sm:text-3xl md:text-[34px] lg:text-[38px] xl:text-[40px] font-heading font-extrabold text-[#063D2C] tracking-tight leading-[1.2] text-balance">
            Khám phá giải pháp MEKAGREEN
          </h2>

          <p className="mt-3.5 text-sm sm:text-[15.5px] text-stone-700 leading-relaxed max-w-[680px] mx-auto text-pretty">
            Ưu tiên quản lý thông tin vùng trồng, chuẩn bị nguồn cung nông sản dự kiến thu hoạch và kết nối đơn vị thu mua, kết hợp các công nghệ bổ trợ theo lộ trình.
          </p>
        </div>

        {/* =====================================================================
            SLIDER CONTROLS BAR (Counter & Navigation Buttons)
            Prev & Next buttons with hover, disabled states and accessible labels
            ===================================================================== */}
        <div className="flex items-center justify-between mb-5 sm:mb-6 max-w-[1180px] mx-auto px-1">
          <div className="text-xs sm:text-sm font-medium text-stone-600 flex items-center gap-2">
            <span className="font-heading font-bold text-[#063D2C] text-sm sm:text-base">
              {String(activeIndex + 1).padStart(2, '0')}
            </span>
            <span className="text-stone-300">/</span>
            <span className="text-stone-500">
              {String(SOLUTION_SLIDES.length).padStart(2, '0')}
            </span>
            <span className="hidden sm:inline text-stone-400 font-normal ml-1">
              • Vuốt hoặc kéo chuột để khám phá
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              disabled={!canScrollLeft}
              aria-label="Xem giải pháp trước"
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border transition-all duration-200 cursor-pointer ${
                canScrollLeft
                  ? 'bg-white text-[#063D2C] border-stone-200 shadow-xs hover:bg-emerald-50 hover:border-[#087F5B]/50 hover:shadow-sm active:scale-95'
                  : 'bg-stone-100 text-stone-400 border-stone-200/60 cursor-not-allowed opacity-45'
              }`}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={!canScrollRight}
              aria-label="Xem giải pháp tiếp theo"
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border transition-all duration-200 cursor-pointer ${
                canScrollRight
                  ? 'bg-white text-[#063D2C] border-stone-200 shadow-xs hover:bg-emerald-50 hover:border-[#087F5B]/50 hover:shadow-sm active:scale-95'
                  : 'bg-stone-100 text-stone-400 border-stone-200/60 cursor-not-allowed opacity-45'
              }`}
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* =====================================================================
            INTERACTIVE CAROUSEL TRACK — LARGE VISUAL CARDS
            Desktop (≥ 1280px): 2 large cards + peek of next card (~500px wide, ~510px high)
            Tablet (768–1024px): ~1.5–2 cards (380–440px wide)
            Mobile (~390px): 1 main card + 10–15% peek (315px wide responsive)
            ===================================================================== */}
        <div
          ref={scrollContainerRef}
          tabIndex={0}
          role="region"
          aria-label="Danh sách giải pháp MEKAGREEN"
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="solutions-carousel-track flex items-stretch gap-5 sm:gap-6 overflow-x-auto snap-x snap-mandatory scrollbar-none py-2 px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]/40 rounded-[22px] select-none max-w-[1180px] mx-auto cursor-grab active:cursor-grabbing"
          style={{
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {SOLUTION_SLIDES.map((item, idx) => {
            const Icon = item.icon
            const isClickable = Boolean(item.link || item.action)

            const CardContent = (
              <article className="group relative bg-white rounded-[18px] sm:rounded-[20px] overflow-hidden border border-emerald-950/10 shadow-xs hover:shadow-xl hover:border-[#087F5B]/45 transition-all duration-300 flex flex-col h-full">
                {/* Visual Header Image (~55% of card height: 275px on desktop, 245px on tablet, 215px on mobile) */}
                <div className="relative h-[215px] sm:h-[245px] lg:h-[275px] w-full overflow-hidden bg-stone-200 shrink-0">
                  <img
                    src={item.imageSrc}
                    alt={item.imageAlt}
                    width={960}
                    height={600}
                    loading={idx < 2 ? 'eager' : 'lazy'}
                    decoding="async"
                    draggable={false}
                    style={{ minHeight: '100%' }}
                    className="absolute inset-0 w-full h-full min-h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-500 ease-out select-none pointer-events-none"
                  />

                  {/* Gentle localized gradient scrim at top and bottom */}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/30 pointer-events-none"
                    aria-hidden="true"
                  />

                  {/* Clean Single Badge: Number & Category Pill */}
                  <div className="absolute top-3.5 left-3.5 z-10">
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#063D2C]/88 backdrop-blur-xs border border-white/20 font-heading font-extrabold text-xs text-[#D8F5A2] tracking-wide shadow-xs">
                      <Icon className="w-3.5 h-3.5 text-[#D8F5A2]" aria-hidden="true" />
                      <span>{item.number}</span>
                      <span className="w-1 h-1 rounded-full bg-emerald-400/80" aria-hidden="true" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                        {item.category}
                      </span>
                    </span>
                  </div>

                  {/* Status Badge (if applicable) */}
                  {item.badge && (
                    <div className="absolute top-3.5 right-3.5 z-10">
                      <span
                        className={`text-[11px] uppercase font-bold px-3 py-1 rounded-full backdrop-blur-xs border shadow-2xs ${
                          item.badge === 'Đang hoạt động'
                            ? 'bg-emerald-600/95 text-white border-emerald-300/40'
                            : item.badge === 'Trợ lý tham khảo'
                              ? 'bg-sky-600/95 text-white border-sky-300/40'
                              : item.badge === 'Lộ trình'
                                ? 'bg-[#E8F5EE]/95 text-[#063D2C] border-[#087F5B]/30'
                                : 'bg-amber-500/90 text-white border-amber-300/40'
                        }`}
                      >
                        {item.badge}
                      </span>
                    </div>
                  )}
                </div>

                {/* Card Body (~45% of card height: padding 24-28px, equal height across all cards) */}
                <div className="p-5 sm:p-6 lg:p-7 flex-1 flex flex-col justify-between bg-white">
                  <div>
                    <h3 className="font-heading font-extrabold text-[19px] sm:text-[21px] lg:text-[23px] text-[#063D2C] tracking-tight leading-snug mb-2.5 group-hover:text-[#087F5B] transition-colors text-balance">
                      {item.title}
                    </h3>
                    <p className="text-[14px] sm:text-[15px] lg:text-[15.5px] text-stone-600 leading-relaxed font-normal">
                      {item.description}
                    </p>
                  </div>

                  {/* Card Action Footer — Aligned across all 4 cards */}
                  <div className="mt-5 pt-4 border-t border-stone-100 flex items-center justify-between text-sm font-semibold">
                    {isClickable && (item.link || item.action) ? (
                      <span className="inline-flex items-center gap-2 text-[#087F5B] group-hover:text-[#063D2C] transition-colors">
                        <span>{item.linkText || 'Khám phá'}</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-stone-500">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        <span>Định hướng phát triển Meka AI</span>
                      </span>
                    )}

                    <span className="text-xs font-mono text-stone-400">
                      MEKAGREEN
                    </span>
                  </div>
                </div>
              </article>
            )

            return (
              <div
                key={item.id}
                ref={(node) => {
                  cardRefs.current[idx] = node
                }}
                className="w-[82vw] max-w-[315px] sm:max-w-none sm:w-[380px] md:w-[440px] lg:w-[480px] xl:w-[500px] shrink-0 snap-start h-[470px] sm:h-[490px] lg:h-[510px]"
                onClickCapture={handleCardClickCapture}
              >
                {isClickable && item.action === 'open_meka_ai' ? (
                  <button
                    type="button"
                    onClick={() =>
                      openChatWithPrompt({
                        prompt:
                          'Tôi muốn tìm hiểu kỹ thuật canh tác và chăm sóc cây trồng Nam Bộ trên MEKAGREEN.',
                      })
                    }
                    className="block w-full h-full text-left focus-visible:outline-2 focus-visible:outline-[#087F5B] focus-visible:outline-offset-2 rounded-[20px] cursor-pointer"
                  >
                    {CardContent}
                  </button>
                ) : isClickable && item.link ? (
                  <Link
                    to={item.link}
                    className="block h-full focus-visible:outline-2 focus-visible:outline-[#087F5B] focus-visible:outline-offset-2 rounded-[20px]"
                    draggable={false}
                  >
                    {CardContent}
                  </Link>
                ) : (
                  <div className="h-full cursor-default">{CardContent}</div>
                )}
              </div>
            )
          })}
        </div>

        {/* =====================================================================
            PAGINATION INDICATORS / PROGRESS DOTS
            4 visual dots reflecting active card on all devices
            ===================================================================== */}
        <div className="mt-6 sm:mt-8 flex items-center justify-center gap-2">
          {SOLUTION_SLIDES.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToIndex(idx)}
              aria-label={`Chuyển tới giải pháp ${idx + 1}: ${item.title}`}
              className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                idx === activeIndex
                  ? 'w-8 bg-[#087F5B]'
                  : 'w-2.5 bg-stone-300 hover:bg-stone-400'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

export default SolutionsCarouselSection
