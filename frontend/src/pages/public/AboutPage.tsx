import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowDown,
  Calendar,
  CheckCircle2,
  Flag,
  Handshake,
  Layers,
  Loader2,
  Pause,
  Play,
  Send,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Sprout,
  TrendingUp,
  Users,
  Wheat,
} from 'lucide-react'
import { smoothScrollTo } from '../../utils/smoothScroll'
import { contactSubmissionService } from '../../services/api/contactSubmissionService'
import { parseApiValidationError } from '../../utils/apiError'

// Import optimized WebP authentic photography assets
import farmerMangoImg from '../../assets/about-farmer-mango.webp'
import farmerRambutanImg from '../../assets/about-farmer-rambutan.webp'
import farmerThumbImg from '../../assets/about-farmer-thumb.webp'
import buyerLogisticsImg from '../../assets/about-buyer-logistics.webp'
import partnerHandshakeImg from '../../assets/about-partner-handshake.webp'
import contactMangoBranchImg from '../../assets/about-contact-mango-branch.webp'

export function AboutPage() {
  const pageContainerRef = useRef<HTMLDivElement>(null)
  const heroPinRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  const [isPlaying, setIsPlaying] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return false
    }
    return true
  })
  const userPausedManuallyRef = useRef(false)
  const autoPausedByScrollRef = useRef(false)

  // Handle Video Autoplay with catch for strict browser policies and reduced motion
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) {
      video.pause()
      return
    }

    const playPromise = video.play()
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          setIsPlaying(true)
        })
        .catch((err) => {
          if (err?.name !== 'AbortError') {
            console.warn('Hero video autoplay blocked or deferred by browser:', err)
          }
          setIsPlaying(false)
        })
    }
  }, [])

  // Offscreen Video Auto-Pause via IntersectionObserver (frees GPU/CPU decoding during scroll)
  // Respects user manual pause choice and Reduced Motion settings; never restarts video from 0
  useEffect(() => {
    const heroEl = heroPinRef.current
    const video = videoRef.current
    if (!heroEl || !video) return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return

        if (!entry.isIntersecting) {
          // Off-screen: pause video to free up GPU/CPU decoding resources
          if (!video.paused) {
            video.pause()
            autoPausedByScrollRef.current = true
            setIsPlaying(false)
          }
        } else {
          // In-screen: resume only if it was auto-paused by scroll and not manually paused
          if (autoPausedByScrollRef.current && !userPausedManuallyRef.current) {
            const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
            if (!prefersReducedMotion) {
              video.play().then(() => setIsPlaying(true)).catch(() => {})
              autoPausedByScrollRef.current = false
            }
          }
        }
      },
      { threshold: 0.05 }
    )

    observer.observe(heroEl)
    return () => observer.disconnect()
  }, [])

  // Toggle Video Play / Pause (records manual user choice)
  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return

    if (video.paused) {
      userPausedManuallyRef.current = false
      autoPausedByScrollRef.current = false
      video.play().then(() => setIsPlaying(true)).catch(() => {})
    } else {
      userPausedManuallyRef.current = true
      video.pause()
      setIsPlaying(false)
    }
  }

  const scrollToStory = () => {
    smoothScrollTo('#mekagreen-intro', { offset: 0 })
  }

  const scrollToContact = () => {
    smoothScrollTo('#lien-he', { offset: -88 })
  }

  const [contactForm, setContactForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    message: '',
  })
  const [contactFieldErrors, setContactFieldErrors] = useState<Record<string, string>>({})
  const [contactSubmitting, setContactSubmitting] = useState(false)
  const [contactSubmitError, setContactSubmitError] = useState<string | null>(null)
  const [contactSuccess, setContactSuccess] = useState<string | null>(null)

  const handleContactFieldChange = (
    field: 'full_name' | 'email' | 'phone' | 'message',
    value: string
  ) => {
    setContactForm((prev) => ({ ...prev, [field]: value }))
    if (contactFieldErrors[field]) {
      setContactFieldErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
    if (contactSubmitError) {
      setContactSubmitError(null)
    }
  }

  const handleContactSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    const trimmed = {
      full_name: contactForm.full_name.trim(),
      email: contactForm.email.trim(),
      phone: contactForm.phone.trim(),
      message: contactForm.message.trim(),
    }

    const clientErrors: Record<string, string> = {}
    if (trimmed.full_name.length < 2) {
      clientErrors.full_name = 'Vui lòng nhập họ và tên (tối thiểu 2 ký tự).'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed.email)) {
      clientErrors.email = 'Vui lòng nhập địa chỉ email hợp lệ.'
    }
    if (!/^[0-9+\-\s().]{8,25}$/.test(trimmed.phone)) {
      clientErrors.phone = 'Vui lòng nhập số điện thoại hợp lệ (8–25 ký tự số).'
    }
    if (trimmed.message.length < 10) {
      clientErrors.message = 'Vui lòng nhập nội dung trao đổi (tối thiểu 10 ký tự).'
    }

    if (Object.keys(clientErrors).length > 0) {
      setContactFieldErrors(clientErrors)
      setContactSubmitError('Vui lòng kiểm tra lại các thông tin còn thiếu hoặc chưa đúng định dạng.')
      return
    }

    try {
      setContactSubmitting(true)
      setContactSubmitError(null)
      setContactFieldErrors({})
      const res = await contactSubmissionService.submitPublic(trimmed)
      setContactSuccess(res.message)
      setContactForm({ full_name: '', email: '', phone: '', message: '' })
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể gửi thông tin lúc này. Vui lòng thử lại sau ít phút.'
      )
      setContactFieldErrors(parsed.fieldErrors)
      setContactSubmitError(parsed.message)
    } finally {
      setContactSubmitting(false)
    }
  }

  return (
    <div ref={pageContainerRef} className="w-full bg-[#F8FAF6] text-stone-900 overflow-x-hidden selection:bg-[#B4E878] selection:text-[#063D2C]">
      {/* =========================================================================
          HERO SECTION — Full Screen Cinematic Video + Opening Narrative
          ========================================================================= */}
      <section
        ref={heroPinRef}
        data-header-dark-zone
        aria-label="Giới thiệu MEKAGREEN"
        className="relative w-full h-[100svh] min-h-[620px] flex flex-col justify-between overflow-hidden select-none bg-[#063D2C]"
      >
        {/* Background Fullscreen Video */}
        <video
          ref={videoRef}
          muted
          loop
          playsInline
          preload="auto"
          poster="/images/about-hero-poster.webp"
          className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none"
          aria-hidden="true"
        >
          <source src="/videos/mekagreen-about-hero.mp4" type="video/mp4" />
          {/* Fallback image if video element is unsupported */}
          <img
            src="/images/about-hero-poster.webp"
            alt="Vùng trồng cây ăn trái Nam Bộ nhìn từ trên cao"
            className="w-full h-full object-cover"
          />
        </video>

        {/* Refined Vignette Gradient: Deep contrast on text area (left/top), letting natural orchard depth breathe on right/center */}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#063D2C]/85 via-[#063D2C]/45 to-black/20 z-10 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-[#063D2C]/85 z-10 pointer-events-none"
          aria-hidden="true"
        />

        {/* Hero Foreground Container: Opening Title, Description & Dual CTAs */}
        <div className="relative z-20 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-20 flex flex-col justify-center items-start text-left text-white">
          <div data-aos="fade-up" data-aos-duration="800" className="w-full">
            {/* Eyebrow badge */}
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-400/30 text-emerald-300 text-sm sm:text-[15px] lg:text-base font-black uppercase tracking-wider mb-4 sm:mb-6 shadow-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B4E878]" aria-hidden="true" />
              <span>VỀ CHÚNG TÔI</span>
            </div>

            {/* Main Title */}
            <h1 className="font-heading font-black text-3xl sm:text-4xl md:text-5xl lg:text-[3.25rem] text-white tracking-tight leading-[1.18] max-w-3xl drop-shadow-md mb-4 sm:mb-5">
              <span>Từ thông tin vùng trồng</span>
              <span className="block text-[#A3E635] mt-1 sm:mt-1.5">
                đến kết nối nguồn cung nông sản
              </span>
            </h1>

            {/* Description */}
            <p className="text-base sm:text-lg md:text-xl text-emerald-50 leading-relaxed max-w-2xl font-normal drop-shadow-xs mb-6 sm:mb-8">
              MEKAGREEN hướng tới hỗ trợ nhà vườn Nam Bộ quản lý thông tin vùng sản xuất, chuẩn bị nguồn nông sản dự kiến thu hoạch và kết nối với các đơn vị thu mua một cách minh bạch.
            </p>

            {/* Dual CTAs */}
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={scrollToStory}
                className="h-11 sm:h-12 px-6 sm:px-7 rounded-full bg-[#087F5B] hover:bg-[#063D2C] text-white font-bold text-sm sm:text-base inline-flex items-center gap-2 shadow-lg hover:shadow-emerald-900/50 transition-[background-color,box-shadow,transform] active:scale-[0.98] cursor-pointer"
              >
                <span>Tìm hiểu câu chuyện</span>
                <ArrowDown className="w-4 h-4 stroke-[2.4]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={scrollToContact}
                className="h-11 sm:h-12 px-6 sm:px-7 rounded-full bg-emerald-950/55 hover:bg-emerald-950/75 text-white font-bold text-sm sm:text-base border border-white/50 hover:border-white inline-flex items-center gap-2 transition-[background-color,border-color,transform] active:scale-[0.98] cursor-pointer"
              >
                <span>Xem thông tin tiếp nhận</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Center: Scroll to explore indicator */}
        <div
          className="absolute bottom-6 sm:bottom-8 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 text-white/90 pointer-events-none"
        >
          <div className="w-5 h-8 sm:w-6 sm:h-9 rounded-full border-2 border-white/70 flex items-start justify-center p-1 shadow-xs">
            <span className="w-1 h-2 rounded-full bg-[#B4E878]" />
          </div>
          <span className="text-xs sm:text-sm font-semibold tracking-wide drop-shadow-xs">
            Cuộn để tìm hiểu tiếp
          </span>
          <ArrowDown className="w-3.5 h-3.5 text-white/80 -mt-0.5" />
        </div>

        {/* Bottom Right: Play / Pause Video Toggle Button */}
        <div
          className="absolute bottom-6 sm:bottom-8 right-4 sm:right-8 z-30 pointer-events-auto"
        >
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Tạm dừng video nền' : 'Phát tiếp video nền'}
            title={isPlaying ? 'Tạm dừng video' : 'Phát video'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-stone-950/65 hover:bg-stone-950/85 border border-white/30 hover:border-white/60 text-white flex items-center justify-center transition-[background-color,border-color] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B4E878] focus-visible:outline-offset-2"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-white text-white" />
            ) : (
              <Play className="w-4 h-4 fill-white text-white translate-x-0.5" />
            )}
          </button>
        </div>
      </section>

      {/* =========================================================================
          MISSION SECTION — SỨ MỆNH KẾT NỐI (Dedicated Editorial Storytelling)
          ========================================================================= */}
      <section
        id="mekagreen-intro"
        aria-label="Sứ mệnh kết nối"
        className="relative w-full pt-24 sm:pt-28 lg:pt-32 pb-20 sm:pb-24 lg:pb-28 bg-[#F5F9F2] bg-[radial-gradient(circle_at_50%_0%,rgba(180,232,120,0.16),transparent_65%)] border-b border-emerald-950/8 overflow-hidden"
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          {/* Subtle vertical editorial bridge from Hero */}
          <div
            className="w-px h-10 sm:h-12 bg-gradient-to-b from-[#087F5B]/45 to-[#087F5B]/10 mx-auto mb-6 sm:mb-8"
            aria-hidden="true"
          />

          {/* Beat 1: Eyebrow "SỨ MỆNH KẾT NỐI" */}
          <div
            data-aos="fade-up"
            data-aos-duration="700"
            data-aos-delay="0"
            className="inline-flex items-center justify-center gap-3 sm:gap-4"
          >
            <span className="h-px w-8 sm:w-12 bg-[#087F5B]/35" aria-hidden="true" />
            <span className="text-sm sm:text-[15px] lg:text-base font-black uppercase tracking-wider text-[#087F5B]">
              CÂU CHUYỆN KHỞI ĐẦU
            </span>
            <span className="h-px w-8 sm:w-12 bg-[#087F5B]/35" aria-hidden="true" />
          </div>

          {/* Beat 2: Large Editorial Heading */}
          <h2
            data-aos="fade-up"
            data-aos-duration="800"
            data-aos-delay="120"
            className="mt-5 sm:mt-6 font-heading font-black text-3xl sm:text-4xl md:text-5xl lg:text-[3.25rem] text-[#063D2C] tracking-tight leading-[1.15] text-balance"
          >
            Câu chuyện từ{' '}
            <span className="text-[#087F5B]">vườn cây ăn trái Nam Bộ</span>
          </h2>

          {/* Beat 3: Supporting Narrative Paragraph */}
          <div
            data-aos="fade-up"
            data-aos-duration="850"
            data-aos-delay="240"
            className="mt-6 sm:mt-8 max-w-2xl mx-auto space-y-5"
          >
            <p className="text-base sm:text-lg md:text-xl text-stone-800 leading-[1.85] font-normal text-pretty">
              Tại các vùng cây ăn trái Nam Bộ, mỗi vụ mùa gắn liền với diện tích thửa vườn, giống cây, thời điểm xử lý ra hoa và kỳ thu hoạch dự kiến. Khi những thông tin này chỉ lưu rải rác trong sổ tay hoặc trí nhớ, nhà vườn thường mất nhiều thời gian để tổng hợp lại diện tích đang canh tác hay ước tính sản lượng sắp cắt trái.
              <br /><br />
              Đến gần kỳ thu hoạch, việc chia sẻ thông tin lô hàng với đơn vị thu mua hoặc tìm thêm đầu mối tiêu thụ mới cũng gặp hạn chế nếu thiếu dữ liệu sản xuất được chuẩn bị sẵn. Ngược lại, các đối tác thu mua cũng cần nguồn thông tin rõ ràng, có nguồn gốc khai báo và thời điểm cập nhật cụ thể để chủ động lên kế hoạch hợp tác.
              <br /><br />
              MEKAGREEN bắt đầu từ nhu cầu thiết thực đó: hỗ trợ nhà vườn quản lý thông tin vùng trồng có hệ thống, từng bước chuẩn bị dữ liệu mùa vụ để phục vụ kết nối nguồn cung nông sản về sau.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 text-sm sm:text-[15.5px] font-bold text-[#063D2C]">
              <span>Quản lý thông tin vùng trồng</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#087F5B]" aria-hidden="true" />
              <span>Chuẩn bị nguồn cung thu hoạch</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#087F5B]" aria-hidden="true" />
              <span>Hỗ trợ kết nối đối tác thu mua</span>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 01 — MEKAGREEN LÀ AI? (Editorial Redesign: Text Left — Photo Right)
          ========================================================================= */}
      <section
        id="mekagreen-who-we-are"
        aria-label="Giới thiệu về MEKAGREEN"
        className="w-full py-20 sm:py-28 bg-[#FAFDF8] bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-emerald-100/40 via-[#FAFDF8] to-[#EFF6EB] scroll-mt-24 relative overflow-hidden"
      >
        {/* Subtle decorative foliage silhouette in top left */}
        <div
          className="absolute -top-10 -left-10 w-72 h-72 pointer-events-none opacity-20 text-emerald-600"
          aria-hidden="true"
        >
          <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
            <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
            <path d="M50,190 C90,130 150,90 190,40 C170,120 120,170 50,190 Z" opacity="0.6" />
          </svg>
        </div>

        <div className="max-w-7xl xl:max-w-[1360px] 2xl:max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 about-reveal-section-1 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
            {/* Left Column: Narrative, Heading & Cohesive Value Strip (Text Left ~48%) */}
            <div data-aos="fade-right" data-aos-duration="800" className="lg:col-span-6 space-y-7 order-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-emerald-100/90 border border-emerald-300/60 text-[#087F5B] text-sm sm:text-[15px] lg:text-base font-black tracking-wider uppercase shadow-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#087F5B]" aria-hidden="true" />
                  <span>VỀ MEKAGREEN</span>
                </div>
                <h2 className="font-heading font-black text-3xl sm:text-4xl lg:text-5xl text-[#063D2C] tracking-tight leading-[1.12]">
                  Bắt đầu từ việc <span className="text-[#087F5B]">quản lý vùng trồng</span>
                </h2>
              </div>

              <p className="text-base sm:text-lg text-stone-800 leading-[1.8] font-normal max-w-xl">
                MEKAGREEN hỗ trợ lưu trữ hồ sơ nông hộ và thông tin các thửa vườn canh tác. Người làm vườn có thể khai báo diện tích (ha hoặc m²), địa chỉ hành chính, mã tự quản lý nội bộ, mã số vùng trồng chính thức (nếu có) và tiêu chuẩn canh tác tự kê khai.
                <br /><br />
                Hệ thống áp dụng nguyên tắc không công khai tọa độ GPS chi tiết trên bản đồ mở nhằm bảo vệ quyền riêng tư của nhà nông, đồng thời phát triển lộ trình theo dõi mùa vụ và kết nối nguồn cung nông sản với đơn vị thu mua.
              </p>

              {/* Connected Unified Value Strip */}
              <div className="pt-2">
                <div className="bg-white/95 border border-emerald-900/15 rounded-2xl shadow-sm hover:shadow-md transition-shadow p-2 sm:p-2.5 flex flex-col sm:flex-row items-stretch divide-y sm:divide-y-0 sm:divide-x divide-emerald-950/10">
                  <div className="p-3 sm:px-4 sm:py-3 flex items-center gap-3.5 flex-1">
                    <div className="w-11 h-11 rounded-xl bg-emerald-100/90 text-[#087F5B] flex items-center justify-center shrink-0 shadow-xs">
                      <Share2 className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[13px] sm:text-sm font-black text-[#087F5B] uppercase tracking-wider">Hồ sơ nông hộ</div>
                      <div className="text-[15px] sm:text-base font-black text-[#063D2C] leading-snug">Quản lý sản xuất</div>
                    </div>
                  </div>

                  <div className="p-3 sm:px-4 sm:py-3 flex items-center gap-3.5 flex-1">
                    <div className="w-11 h-11 rounded-xl bg-emerald-100/90 text-[#087F5B] flex items-center justify-center shrink-0 shadow-xs">
                      <Layers className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[13px] sm:text-sm font-black text-[#087F5B] uppercase tracking-wider">Vùng sản xuất</div>
                      <div className="text-[15px] sm:text-base font-black text-[#063D2C] leading-snug">Khai báo diện tích</div>
                    </div>
                  </div>

                  <div className="p-3 sm:px-4 sm:py-3 flex items-center gap-3.5 flex-1">
                    <div className="w-11 h-11 rounded-xl bg-emerald-100/90 text-[#087F5B] flex items-center justify-center shrink-0 shadow-xs">
                      <Calendar className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[13px] sm:text-sm font-black text-[#087F5B] uppercase tracking-wider">Vị trí địa lý</div>
                      <div className="text-[15px] sm:text-base font-black text-[#063D2C] leading-snug">Bảo vệ tọa độ riêng tư</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Hero Farmer Photo with Editorial Framing (Photo Right ~52%) */}
            <div data-aos="fade-left" data-aos-duration="850" data-aos-delay="80" className="lg:col-span-6 flex justify-center order-2 h-full">
              <div className="relative w-full h-full max-w-lg lg:max-w-none p-2.5 sm:p-3 bg-white rounded-[36px] shadow-2xl border border-emerald-950/10 group flex flex-col">
                <div className="relative w-full h-full min-h-[380px] sm:min-h-[420px] lg:min-h-[460px] xl:min-h-[490px] rounded-[28px] overflow-hidden bg-emerald-950/5 flex-1">
                  <img
                    src={farmerMangoImg}
                    alt="Nông dân Nam Bộ chăm sóc và thu hoạch vườn xoài cát"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full !h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 ease-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
                  {/* Floating Context Story Tag */}
                  <div className="absolute bottom-4 left-4 right-4 sm:right-auto bg-white px-4 py-2.5 rounded-2xl shadow-lg border border-emerald-900/10 flex items-center gap-3">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="text-sm sm:text-[14.5px] font-black text-[#063D2C]">
                      Vườn cây ăn trái Nam Bộ — Quản lý thông tin vùng trồng
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 02 — SỨ MỆNH, TẦM NHÌN VÀ GIÁ TRỊ CỐT LÕI (Owner Approved 2-Column Redesign)
          ========================================================================= */}
      <section
        aria-label="Sứ mệnh, tầm nhìn và giá trị cốt lõi"
        className="w-full bg-gradient-to-r from-[#042417] via-[#063D2C] to-[#042417] text-white py-16 sm:py-20 lg:py-24 relative overflow-hidden border-y border-emerald-500/20"
      >
        {/* Subtle radial ambient highlight */}
        <div
          className="absolute inset-0 pointer-events-none opacity-25 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-emerald-500/20 via-transparent to-transparent"
          aria-hidden="true"
        />

        <div className="max-w-7xl xl:max-w-[1360px] 2xl:max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 xl:gap-16 items-center">
            {/* Cột trái: Giới thiệu (~42% desktop) */}
            <div
              data-aos="fade-right"
              data-aos-duration="800"
              className="lg:col-span-5 space-y-5 text-left"
            >
              <h2 className="font-heading font-black text-3xl sm:text-4xl md:text-5xl lg:text-[44px] xl:text-[50px] text-[#FDFCF7] tracking-tight leading-[1.15]">
                <span>Sứ mệnh gìn giữ,</span>
                <span className="block text-[#B4E878] mt-1 sm:mt-2">
                  tầm nhìn vươn xa
                </span>
              </h2>

              {/* Dấu nhấn nhỏ dưới tiêu đề */}
              <div
                className="w-14 sm:w-16 h-1 bg-[#B4E878] rounded-full"
                aria-hidden="true"
              />

              <p className="text-base sm:text-lg text-emerald-50/95 leading-[1.7] font-normal max-w-xl text-pretty">
                Mỗi mùa vụ đều có những thông tin và kinh nghiệm cần được lưu lại. MEKAGREEN bắt đầu từ việc giúp nhà vườn quản lý thông tin vùng trồng, tạo nền tảng để phát triển các công cụ theo dõi mùa vụ và chuẩn bị cho kế hoạch đầu ra.
              </p>
            </div>

            {/* Cột phải: Ba khối nội dung xếp dọc (~58% desktop) */}
            <div
              data-aos="fade-left"
              data-aos-duration="850"
              data-aos-delay="80"
              className="lg:col-span-7 space-y-4 sm:space-y-5"
            >
              {/* Khối 1: Sứ mệnh */}
              <div className="w-full p-5 sm:p-6 lg:p-6 rounded-2xl bg-[#084230]/75 border border-emerald-500/25 flex items-center gap-4 sm:gap-6 shadow-sm hover:border-emerald-400/40 transition-colors">
                <div className="w-12 sm:w-14 shrink-0 flex items-center justify-center text-[#B4E878]">
                  <Sprout className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.2]" aria-hidden="true" />
                </div>
                <div className="w-px self-stretch bg-emerald-500/30 shrink-0" aria-hidden="true" />
                <div className="space-y-1.5 flex-1 min-w-0 text-left">
                  <h3 className="font-heading font-black text-xl sm:text-2xl text-white tracking-tight">
                    Sứ mệnh
                  </h3>
                  <p className="text-emerald-50 text-base sm:text-[16.5px] leading-relaxed font-normal">
                    Hỗ trợ nhà vườn Nam Bộ quản lý thông tin vùng sản xuất và tạo nền tảng kết nối nguồn cung nông sản với đối tác thu mua.
                  </p>
                </div>
              </div>

              {/* Khối 2: Tầm nhìn */}
              <div className="w-full p-5 sm:p-6 lg:p-6 rounded-2xl bg-[#084230]/75 border border-emerald-500/25 flex items-center gap-4 sm:gap-6 shadow-sm hover:border-emerald-400/40 transition-colors">
                <div className="w-12 sm:w-14 shrink-0 flex items-center justify-center text-[#B4E878]">
                  <TrendingUp className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.2]" aria-hidden="true" />
                </div>
                <div className="w-px self-stretch bg-emerald-500/30 shrink-0" aria-hidden="true" />
                <div className="space-y-1.5 flex-1 min-w-0 text-left">
                  <h3 className="font-heading font-black text-xl sm:text-2xl text-white tracking-tight">
                    Tầm nhìn
                  </h3>
                  <p className="text-emerald-50 text-base sm:text-[16.5px] leading-relaxed font-normal">
                    Hướng tới một hệ sinh thái nông nghiệp số nơi thông tin sản xuất và nhu cầu tiêu thụ được kết nối minh bạch, thuận tiện.
                  </p>
                </div>
              </div>

              {/* Khối 3: Giá trị cốt lõi */}
              <div className="w-full p-5 sm:p-6 lg:p-6 rounded-2xl bg-[#084230]/75 border border-emerald-500/25 flex items-center gap-4 sm:gap-6 shadow-sm hover:border-emerald-400/40 transition-colors">
                <div className="w-12 sm:w-14 shrink-0 flex items-center justify-center text-[#B4E878]">
                  <Layers className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.2]" aria-hidden="true" />
                </div>
                <div className="w-px self-stretch bg-emerald-500/30 shrink-0" aria-hidden="true" />
                <div className="space-y-2 flex-1 min-w-0 text-left">
                  <h3 className="font-heading font-black text-xl sm:text-2xl text-white tracking-tight">
                    Giá trị cốt lõi
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 sm:gap-x-6 gap-y-2 pt-0.5">
                    {[
                      'Nhà vườn là trung tâm',
                      'Minh bạch thông tin',
                      'Dễ sử dụng',
                      'Bảo vệ quyền riêng tư',
                    ].map((val) => (
                      <div key={val} className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-[#B4E878] shrink-0" aria-hidden="true" />
                        <span className="text-white font-bold text-base sm:text-[16.5px] leading-snug">
                          {val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 03 — VÌ SAO MEKAGREEN RA ĐỜI? (Editorial: Photo Left — Text Right)
          ========================================================================= */}
      <section
        aria-label="Bối cảnh nông nghiệp - Vì sao MEKAGREEN ra đời"
        className="w-full py-20 sm:py-28 bg-gradient-to-b from-[#FFFFFF] via-[#F8FAF5] to-[#EEF5EB] border-b border-emerald-950/10 relative overflow-hidden"
      >
        <div className="max-w-7xl xl:max-w-[1360px] 2xl:max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 about-reveal-section-3 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
            {/* Left: Large Photo of Rambutan Harvest with Double Border (Photo Left ~50%) */}
            <div data-aos="fade-right" data-aos-duration="850" className="lg:col-span-6 flex justify-center order-2 lg:order-1 h-full">
              <div className="relative w-full h-full max-w-lg lg:max-w-none p-2.5 sm:p-3 bg-white rounded-[36px] shadow-2xl border border-emerald-950/10 group flex flex-col">
                <div className="relative w-full h-full min-h-[380px] sm:min-h-[420px] lg:min-h-[460px] xl:min-h-[490px] rounded-[28px] overflow-hidden bg-emerald-950/5 flex-1">
                  <img
                    src={farmerRambutanImg}
                    alt="Nông dân thu hoạch chôm chôm chín tại vườn Nam Bộ"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full !h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 ease-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
                  {/* Floating Context Story Tag */}
                  <div className="absolute bottom-4 left-4 right-4 sm:right-auto bg-white px-4 py-2.5 rounded-2xl shadow-lg border border-emerald-900/10 flex items-center gap-3">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    <span className="text-sm sm:text-[14.5px] font-black text-[#063D2C]">
                      Vườn cây ăn trái Nam Bộ — Theo dõi quá trình sản xuất
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: 4 Narrative Editorial Story Rows (Text Right ~50%) */}
            <div data-aos="fade-left" data-aos-duration="800" data-aos-delay="80" className="lg:col-span-6 space-y-6 order-1 lg:order-2 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-amber-100/90 border border-amber-300/70 text-amber-900 text-sm sm:text-[15px] lg:text-base font-black tracking-wider uppercase shadow-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600" aria-hidden="true" />
                  <span>BỐI CẢNH THỰC TẾ</span>
                </div>
                <h2 className="font-heading font-black text-3xl sm:text-4xl lg:text-[3.05rem] text-[#063D2C] tracking-tight leading-[1.14]">
                  Những trăn trở từ vùng trồng đến đầu ra
                </h2>
              </div>

              <div className="space-y-5 pt-1">
                {/* 1. Thông tin diện tích và mùa vụ chưa được tập hợp rõ ràng */}
                <div className="flex items-start gap-4 sm:gap-5 pb-5 border-b border-emerald-900/10">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100/90 border border-emerald-200/80 text-[#087F5B] flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <Layers className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C] leading-snug">
                      Thông tin diện tích và mùa vụ chưa được tập hợp rõ ràng
                    </h3>
                    <p className="text-base text-stone-800 leading-relaxed font-normal">
                      Diện tích từng thửa vườn, cơ cấu cây trồng và lịch thời vụ thường nằm rải rác, khiến việc đối chiếu và quản lý tổng thể nông hộ tốn nhiều công sức.
                    </p>
                  </div>
                </div>

                {/* 2. Thông tin về sản lượng và thời gian thu hoạch khó chia sẻ hiệu quả */}
                <div className="flex items-start gap-4 sm:gap-5 pb-5 border-b border-emerald-900/10">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100/90 border border-emerald-200/80 text-[#087F5B] flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <Calendar className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C] leading-snug">
                      Thông tin về sản lượng và thời gian thu hoạch khó chia sẻ hiệu quả
                    </h3>
                    <p className="text-base text-stone-800 leading-relaxed font-normal">
                      Khi thiếu hồ sơ mùa vụ chuẩn bị trước, việc thông báo sản lượng dự kiến và khung thời gian cắt trái cho đối tác thu mua thường bị động.
                    </p>
                  </div>
                </div>

                {/* 3. Nhà vườn cần thêm cơ hội tiếp cận đơn vị thu mua */}
                <div className="flex items-start gap-4 sm:gap-5 pb-5 border-b border-emerald-900/10">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100/90 border border-emerald-200/80 text-[#087F5B] flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <Share2 className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C] leading-snug">
                      Nhà vườn cần thêm cơ hội tiếp cận đơn vị thu mua
                    </h3>
                    <p className="text-base text-stone-800 leading-relaxed font-normal">
                      Bên cạnh các mối tiêu thụ quen thuộc, người trồng mong muốn có thêm kênh giới thiệu nguồn nông sản dự kiến thu hoạch tới các đơn vị thu mua phù hợp.
                    </p>
                  </div>
                </div>

                {/* 4. Đối tác cần thông tin nguồn nông sản rõ ràng */}
                <div className="flex items-start gap-4 sm:gap-5">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100/90 border border-emerald-200/80 text-[#087F5B] flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <ShieldCheck className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C] leading-snug">
                      Đối tác cần thông tin nguồn nông sản rõ ràng
                    </h3>
                    <p className="text-base text-stone-800 leading-relaxed font-normal">
                      Đơn vị thu mua cần dữ liệu có nguồn gốc vùng trồng tự khai báo, quy mô sản xuất và thời điểm cập nhật cụ thể để đánh giá mức độ phù hợp trước khi liên hệ.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 04 — HÀNH TRÌNH PHÁT TRIỂN (Complete Timeline Redesign)
          ========================================================================= */}
      <section
        aria-label="Hành trình phát triển"
        className="w-full py-20 sm:py-26 bg-gradient-to-b from-[#F2F8F1] via-[#E8F3E6] to-[#DCEBD9] relative overflow-hidden border-b border-emerald-950/10 about-timeline-container"
      >
        {/* Scenic Organic Rolling Hills Illustration in Background */}
        <div className="absolute inset-0 pointer-events-none opacity-20 text-emerald-700" aria-hidden="true">
          <svg viewBox="0 0 1440 320" className="w-full h-full object-cover" preserveAspectRatio="none">
            <path
              d="M0,192L48,181.3C96,171,192,149,288,154.7C384,160,480,192,576,197.3C672,203,768,181,864,160C960,139,1056,117,1152,122.7C1248,128,1344,160,1392,176L1440,192L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
              fill="currentColor"
            />
          </svg>
        </div>

        <div className="max-w-7xl xl:max-w-[1360px] 2xl:max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-14 relative z-10">
          {/* Header */}
          <div data-aos="fade-up" data-aos-duration="750" className="space-y-3 text-center max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-emerald-100/90 border border-emerald-300/70 text-[#087F5B] text-sm sm:text-[15px] lg:text-base font-black tracking-wider uppercase shadow-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-[#087F5B]" aria-hidden="true" />
              <span>LỘ TRÌNH PHÁT TRIỂN</span>
            </div>
            <h2 className="font-heading font-black text-3xl sm:text-4xl lg:text-[2.85rem] text-[#063D2C] tracking-tight">
              Từ quản lý canh tác đến kết nối đầu ra
            </h2>
            <p className="text-base sm:text-lg text-stone-800 leading-relaxed max-w-xl mx-auto font-normal">
              Các giai đoạn phát triển kỹ thuật được sắp xếp theo thứ tự ưu tiên, tập trung hoàn thiện nền tảng dữ liệu cơ sở trước khi thử nghiệm các tính năng nâng cao.
            </p>
          </div>

          {/* Desktop Horizontal Timeline Track (lg:block) */}
          <div className="hidden lg:block relative pt-4">
            {/* Continuous Horizontal Gradient Track Line */}
            <div
              className="absolute top-[32px] left-[6%] right-[6%] h-2.5 bg-gradient-to-r from-emerald-600 via-[#087F5B] to-emerald-700 rounded-full shadow-inner z-0"
              aria-hidden="true"
            />

            <div className="grid grid-cols-4 gap-6 xl:gap-7 relative z-10">
              {/* Milestone 1: Quản lý vùng sản xuất */}
              <div data-aos="fade-up" data-aos-duration="750" data-aos-delay="0" className="about-timeline-item flex flex-col items-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-white shadow-xl border-4 border-[#087F5B] flex items-center justify-center text-[#087F5B] group hover:scale-105 transition-transform duration-300">
                  <div className="w-11 h-11 rounded-full bg-[#087F5B] text-white flex items-center justify-center shadow-sm">
                    <Sprout className="w-6 h-6 stroke-[2.4]" aria-hidden="true" />
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-6 xl:p-7 shadow-md hover:shadow-xl border border-emerald-950/10 hover:-translate-y-1.5 transition-[transform,box-shadow] duration-300 w-full flex-1 flex flex-col justify-between text-left relative overflow-hidden group">
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-emerald-500" />
                  <div className="absolute -top-1 -right-2 text-5xl font-black text-emerald-950/5 select-none pointer-events-none tracking-tighter">
                    01
                  </div>
                  <div className="space-y-3 relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase tracking-wider">Giai đoạn 01</span>
                      <span className="inline-block px-3.5 py-1 rounded-full text-[13px] sm:text-sm font-black bg-emerald-100 text-[#06452F] border border-emerald-300">
                        Đang hoạt động
                      </span>
                    </div>
                    <h3 className="font-heading font-black text-xl sm:text-[22px] text-[#063D2C] leading-snug">
                      Quản lý vùng sản xuất
                    </h3>
                    <p className="text-[15.5px] sm:text-base text-stone-800 leading-relaxed font-normal">
                      Xây dựng hồ sơ nông hộ, khai báo diện tích vùng trồng, vị trí hành chính và áp dụng nguyên tắc bảo vệ tọa độ riêng tư của nhà vườn.
                    </p>
                  </div>
                </div>
              </div>

              {/* Milestone 2: Quản lý mùa vụ và thông tin thu hoạch */}
              <div data-aos="fade-up" data-aos-duration="750" data-aos-delay="90" className="about-timeline-item flex flex-col items-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-white shadow-xl border-4 border-[#087F5B] flex items-center justify-center text-[#087F5B] group hover:scale-105 transition-transform duration-300">
                  <div className="w-11 h-11 rounded-full bg-[#087F5B] text-white flex items-center justify-center shadow-sm">
                    <Layers className="w-6 h-6 stroke-[2.4]" aria-hidden="true" />
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-6 xl:p-7 shadow-md hover:shadow-xl border border-emerald-950/10 hover:-translate-y-1.5 transition-[transform,box-shadow] duration-300 w-full flex-1 flex flex-col justify-between text-left relative overflow-hidden group">
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#087F5B]" />
                  <div className="absolute -top-1 -right-2 text-5xl font-black text-emerald-950/5 select-none pointer-events-none tracking-tighter">
                    02
                  </div>
                  <div className="space-y-3 relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase tracking-wider">Giai đoạn 02</span>
                      <span className="inline-block px-3.5 py-1 rounded-full text-[13px] sm:text-sm font-black bg-emerald-100 text-[#06452F] border border-emerald-300">
                        Đang hoạt động
                      </span>
                    </div>
                    <h3 className="font-heading font-black text-xl sm:text-[22px] text-[#063D2C] leading-snug">
                      Quản lý mùa vụ và thông tin thu hoạch
                    </h3>
                    <p className="text-[15.5px] sm:text-base text-stone-800 leading-relaxed font-normal">
                      Lập kế hoạch mùa vụ gắn với từng khu vườn, ghi nhận nhật ký chăm sóc và theo dõi sản lượng, thời gian thu hoạch dự kiến.
                    </p>
                  </div>
                </div>
              </div>

              {/* Milestone 3: Kết nối nguồn cung nông sản */}
              <div data-aos="fade-up" data-aos-duration="750" data-aos-delay="180" className="about-timeline-item flex flex-col items-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-white shadow-xl border-4 border-[#087F5B] flex items-center justify-center text-[#087F5B] group hover:scale-105 transition-transform duration-300">
                  <div className="w-11 h-11 rounded-full bg-[#087F5B] text-white flex items-center justify-center shadow-sm">
                    <Flag className="w-6 h-6 stroke-[2.4]" aria-hidden="true" />
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-6 xl:p-7 shadow-md hover:shadow-xl border border-emerald-950/10 hover:-translate-y-1.5 transition-[transform,box-shadow] duration-300 w-full flex-1 flex flex-col justify-between text-left relative overflow-hidden group">
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#087F5B]" />
                  <div className="absolute -top-1 -right-2 text-5xl font-black text-emerald-950/5 select-none pointer-events-none tracking-tighter">
                    03
                  </div>
                  <div className="space-y-3 relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase tracking-wider">Giai đoạn 03</span>
                      <span className="inline-block px-3.5 py-1 rounded-full text-[13px] sm:text-sm font-black bg-emerald-100 text-[#06452F] border border-emerald-300">
                        Đang hoạt động
                      </span>
                    </div>
                    <h3 className="font-heading font-black text-xl sm:text-[22px] text-[#063D2C] leading-snug">
                      Kết nối nguồn cung nông sản
                    </h3>
                    <p className="text-[15.5px] sm:text-base text-stone-800 leading-relaxed font-normal">
                      Nhà vườn đăng nguồn cung qua kiểm duyệt; đơn vị thu mua tra cứu, gửi đề nghị, xác nhận thỏa thuận hai chiều và mở liên hệ có kiểm soát.
                    </p>
                  </div>
                </div>
              </div>

              {/* Milestone 4: Hỗ trợ kỹ thuật và công nghệ nâng cao */}
              <div data-aos="fade-up" data-aos-duration="750" data-aos-delay="270" className="about-timeline-item flex flex-col items-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-white shadow-xl border-4 border-[#087F5B] flex items-center justify-center text-[#087F5B] group hover:scale-105 transition-transform duration-300">
                  <div className="w-11 h-11 rounded-full bg-[#087F5B] text-white flex items-center justify-center shadow-sm">
                    <TrendingUp className="w-6 h-6 stroke-[2.4]" aria-hidden="true" />
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-6 xl:p-7 shadow-md hover:shadow-xl border border-emerald-950/10 hover:-translate-y-1.5 transition-[transform,box-shadow] duration-300 w-full flex-1 flex flex-col justify-between text-left relative overflow-hidden group">
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-purple-500" />
                  <div className="absolute -top-1 -right-2 text-5xl font-black text-emerald-950/5 select-none pointer-events-none tracking-tighter">
                    04
                  </div>
                  <div className="space-y-3 relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase tracking-wider">Giai đoạn 04</span>
                      <span className="inline-block px-3.5 py-1 rounded-full text-[13px] sm:text-sm font-black bg-purple-100 text-purple-900 border border-purple-300">
                        Đang mở rộng
                      </span>
                    </div>
                    <h3 className="font-heading font-black text-xl sm:text-[22px] text-[#063D2C] leading-snug">
                      Hỗ trợ kỹ thuật và công nghệ bổ trợ
                    </h3>
                    <p className="text-[15.5px] sm:text-base text-stone-800 leading-relaxed font-normal">
                      Thư viện cây trồng có nguồn thẩm định và trợ lý tham khảo Meka AI đã hoạt động với các cây trọng điểm, tiếp tục mở rộng thêm hồ sơ kỹ thuật cây trồng Nam Bộ.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Dedicated Vertical Timeline (< lg) */}
          <div className="lg:hidden relative pl-12 space-y-8">
            {/* Vertical Track Line */}
            <div className="absolute left-[23px] top-6 bottom-6 w-1 bg-[#087F5B] rounded-full" aria-hidden="true" />

            {/* Mobile Item 1 */}
            <div data-aos="fade-up" data-aos-duration="700" data-aos-delay="0" className="about-timeline-item relative">
              <div className="absolute -left-12 top-2 w-12 h-12 rounded-full bg-white border-4 border-[#087F5B] flex items-center justify-center shadow-md">
                <Sprout className="w-5 h-5 text-[#087F5B] stroke-[2.4]" />
              </div>
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-emerald-950/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase">Giai đoạn 01</span>
                  <span className="px-3 py-0.5 rounded-full text-[13px] sm:text-sm font-black bg-emerald-100 text-[#06452F]">Đang hoạt động</span>
                </div>
                <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C]">Quản lý vùng sản xuất</h3>
                <p className="text-base text-stone-800 leading-relaxed font-normal">
                  Xây dựng hồ sơ nông hộ, khai báo diện tích vùng trồng, vị trí hành chính và áp dụng nguyên tắc bảo vệ tọa độ riêng tư của nhà vườn.
                </p>
              </div>
            </div>

            {/* Mobile Item 2 */}
            <div data-aos="fade-up" data-aos-duration="700" data-aos-delay="70" className="about-timeline-item relative">
              <div className="absolute -left-12 top-2 w-12 h-12 rounded-full bg-white border-4 border-[#087F5B] flex items-center justify-center shadow-md">
                <Layers className="w-5 h-5 text-[#087F5B] stroke-[2.4]" />
              </div>
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-emerald-950/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase">Giai đoạn 02</span>
                  <span className="px-3 py-0.5 rounded-full text-[13px] sm:text-sm font-black bg-emerald-100 text-[#06452F]">Đang hoạt động</span>
                </div>
                <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C]">Quản lý mùa vụ và thông tin thu hoạch</h3>
                <p className="text-base text-stone-800 leading-relaxed font-normal">
                  Lập kế hoạch mùa vụ gắn với từng khu vườn, ghi nhận nhật ký chăm sóc và theo dõi sản lượng, thời gian thu hoạch dự kiến.
                </p>
              </div>
            </div>

            {/* Mobile Item 3 */}
            <div data-aos="fade-up" data-aos-duration="700" data-aos-delay="140" className="about-timeline-item relative">
              <div className="absolute -left-12 top-2 w-12 h-12 rounded-full bg-white border-4 border-[#087F5B] flex items-center justify-center shadow-md">
                <Flag className="w-5 h-5 text-[#087F5B] stroke-[2.4]" />
              </div>
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-emerald-950/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase">Giai đoạn 03</span>
                  <span className="px-3 py-0.5 rounded-full text-[13px] sm:text-sm font-black bg-emerald-100 text-[#06452F]">Đang hoạt động</span>
                </div>
                <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C]">Kết nối nguồn cung nông sản</h3>
                <p className="text-base text-stone-800 leading-relaxed font-normal">
                  Nhà vườn đăng nguồn cung qua kiểm duyệt; đơn vị thu mua tra cứu, gửi đề nghị, xác nhận thỏa thuận hai chiều và mở liên hệ có kiểm soát.
                </p>
              </div>
            </div>

            {/* Mobile Item 4 */}
            <div data-aos="fade-up" data-aos-duration="700" data-aos-delay="210" className="about-timeline-item relative">
              <div className="absolute -left-12 top-2 w-12 h-12 rounded-full bg-white border-4 border-[#087F5B] flex items-center justify-center shadow-md">
                <TrendingUp className="w-5 h-5 text-[#087F5B] stroke-[2.4]" />
              </div>
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-emerald-950/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] sm:text-sm font-black text-emerald-950 uppercase">Giai đoạn 04</span>
                  <span className="px-3 py-0.5 rounded-full text-[13px] sm:text-sm font-black bg-purple-100 text-purple-900">Đang mở rộng</span>
                </div>
                <h3 className="font-heading font-black text-lg sm:text-xl text-[#063D2C]">Hỗ trợ kỹ thuật và công nghệ bổ trợ</h3>
                <p className="text-base text-stone-800 leading-relaxed font-normal">
                  Thư viện cây trồng có nguồn thẩm định và trợ lý tham khảo Meka AI đã hoạt động với các cây trọng điểm, tiếp tục mở rộng thêm hồ sơ kỹ thuật cây trồng Nam Bộ.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 05 — ĐỒNG HÀNH CÙNG NHỮNG MẮT XÍCH TRONG CHUỖI NÔNG SẢN (Forest Green)
          ========================================================================= */}
      <section
        aria-label="Các mắt xích trong chuỗi nông sản"
        className="w-full py-20 sm:py-28 bg-gradient-to-b from-[#052619] via-[#063825] to-[#042016] text-white relative overflow-hidden about-stakeholders-container border-b border-emerald-950/20"
      >
        {/* Decorative Botanical Leaf Silhouettes framing the top corners */}
        <div
          className="absolute top-0 left-0 w-56 sm:w-72 h-56 sm:h-72 pointer-events-none opacity-20 text-emerald-400"
          aria-hidden="true"
        >
          <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
            <path d="M0,0 C60,40 100,100 120,180 C80,160 40,120 0,60 Z" />
            <path d="M20,0 C80,60 140,110 180,160 C130,150 70,110 20,40 Z" opacity="0.6" />
          </svg>
        </div>
        <div
          className="absolute top-0 right-0 w-56 sm:w-72 h-56 sm:h-72 pointer-events-none opacity-20 text-emerald-400 -scale-x-100"
          aria-hidden="true"
        >
          <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
            <path d="M0,0 C60,40 100,100 120,180 C80,160 40,120 0,60 Z" />
            <path d="M20,0 C80,60 140,110 180,160 C130,150 70,110 20,40 Z" opacity="0.6" />
          </svg>
        </div>

        <div className="max-w-7xl xl:max-w-[1360px] 2xl:max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-16 relative z-10">
          {/* Header */}
          <div data-aos="fade-up" data-aos-duration="750" className="space-y-3 text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#B4E878]/15 border border-[#B4E878]/30 text-[#B4E878] text-sm sm:text-[15px] lg:text-base font-black tracking-wider uppercase shadow-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B4E878]" aria-hidden="true" />
              <span>CÁC ĐỐI TƯỢNG LIÊN QUAN</span>
            </div>
            <h2 className="font-heading font-black text-3xl sm:text-4xl lg:text-[2.85rem] text-white tracking-tight leading-tight">
              Từ khu vườn đến thị trường
            </h2>
            <p className="text-base sm:text-lg text-emerald-50 leading-relaxed max-w-2xl mx-auto font-normal">
              MEKAGREEN xác định rõ đối tượng trung tâm là người trực tiếp sản xuất, đồng thời định hướng liên kết với các mắt xích liên quan trong chuỗi nông sản.
            </p>
          </div>

          {/* 3 Prestigious Stakeholder Profile Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 xl:gap-9">
            {/* 1. Nhà vườn / Hợp tác xã */}
            <div data-aos="fade-up" data-aos-duration="800" data-aos-delay="0" className="flex">
              <div className="about-stakeholder-card w-full rounded-[28px] bg-white text-stone-900 overflow-hidden shadow-2xl border border-white/20 hover:-translate-y-2 transition-[transform,box-shadow] duration-300 group flex flex-col justify-between">
                <div>
                  <div className="aspect-[16/10] w-full overflow-hidden bg-emerald-950/5 relative">
                    <img
                      src={farmerThumbImg}
                      alt="Nhà vườn và Hợp tác xã Nam Bộ"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-700 ease-out"
                    />
                    <div className="absolute top-3.5 left-3.5 bg-[#042417]/95 text-white px-3.5 py-1.5 rounded-full text-[13px] sm:text-sm font-black flex items-center gap-2 border border-white/30 shadow-sm">
                      <span className="w-2 h-2 rounded-full bg-[#B4E878]" />
                      <span>Chủ thể canh tác</span>
                    </div>
                  </div>
                  <div className="p-7 lg:p-8 space-y-4">
                    <div className="flex items-center gap-3.5 text-[#087F5B]">
                      <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#087F5B] flex items-center justify-center shrink-0">
                        <Sprout className="w-5 h-5 stroke-[2.4]" aria-hidden="true" />
                      </div>
                      <h3 className="font-heading font-black text-xl sm:text-[23px] text-[#063D2C] leading-snug">
                        Nông dân / Hợp tác xã
                      </h3>
                    </div>
                    <p className="text-base text-stone-800 leading-relaxed font-normal">
                      Người trực tiếp quản lý thông tin nông hộ, khai báo diện tích vùng trồng, theo dõi mùa vụ và chủ động chuẩn bị thông tin nguồn cung nông sản dự kiến thu hoạch.
                    </p>
                  </div>
                </div>
                <div className="p-7 lg:p-8 pt-0">
                  <Link
                    to="/farming-solutions"
                    className="w-full inline-flex items-center justify-between px-5 py-3.5 rounded-xl bg-emerald-50 hover:bg-[#087F5B] text-[#087F5B] hover:text-white font-black text-sm sm:text-base transition-[background-color,color,border-color] duration-300 group/btn border border-emerald-200/80 hover:border-transparent shadow-xs"
                  >
                    <span>Xem Giải pháp canh tác</span>
                    <span className="group-hover/btn:translate-x-1 transition-transform" aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* 2. Đơn vị thu mua / Đối tác tiêu thụ */}
            <div data-aos="fade-up" data-aos-duration="800" data-aos-delay="110" className="flex">
              <div className="about-stakeholder-card w-full rounded-[28px] bg-white text-stone-900 overflow-hidden shadow-2xl border border-white/20 hover:-translate-y-2 transition-[transform,box-shadow] duration-300 group flex flex-col justify-between">
                <div>
                  <div className="aspect-[16/10] w-full overflow-hidden bg-emerald-950/5 relative">
                    <img
                      src={buyerLogisticsImg}
                      alt="Đơn vị thu mua và kiểm định chất lượng nông sản"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-700 ease-out"
                    />
                    <div className="absolute top-3.5 left-3.5 bg-[#042417]/95 text-white px-3.5 py-1.5 rounded-full text-[13px] sm:text-sm font-black flex items-center gap-2 border border-white/30 shadow-sm">
                      <span className="w-2 h-2 rounded-full bg-[#B4E878]" />
                      <span>Định hướng kết nối</span>
                    </div>
                  </div>
                  <div className="p-7 lg:p-8 space-y-4">
                    <div className="flex items-center gap-3.5 text-[#087F5B]">
                      <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#087F5B] flex items-center justify-center shrink-0">
                        <ShoppingCart className="w-5 h-5 stroke-[2.4]" aria-hidden="true" />
                      </div>
                      <h3 className="font-heading font-black text-xl sm:text-[23px] text-[#063D2C] leading-snug">
                        Đơn vị thu mua / Đối tác tiêu thụ
                      </h3>
                    </div>
                    <p className="text-base text-stone-800 leading-relaxed font-normal">
                      Các doanh nghiệp, thương lái và cơ sở chế biến cần tìm nguồn nông sản theo mùa vụ, tham khảo thông tin vùng trồng tự khai báo và gửi đề nghị hợp tác thu mua.
                    </p>
                  </div>
                </div>
                <div className="p-7 lg:p-8 pt-0">
                  <Link
                    to="/output-support"
                    className="w-full inline-flex items-center justify-between px-5 py-3.5 rounded-xl bg-emerald-50 hover:bg-[#087F5B] text-[#087F5B] hover:text-white font-black text-sm sm:text-base transition-[background-color,color,border-color] duration-300 group/btn border border-emerald-200/80 hover:border-transparent shadow-xs"
                  >
                    <span>Tìm hiểu Kết nối đầu ra</span>
                    <span className="group-hover/btn:translate-x-1 transition-transform" aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* 3. Đối tác kỹ thuật hỗ trợ nông nghiệp */}
            <div data-aos="fade-up" data-aos-duration="800" data-aos-delay="220" className="flex">
              <div className="about-stakeholder-card w-full rounded-[28px] bg-white text-stone-900 overflow-hidden shadow-2xl border border-white/20 hover:-translate-y-2 transition-[transform,box-shadow] duration-300 group flex flex-col justify-between">
                <div>
                  <div className="aspect-[16/10] w-full overflow-hidden bg-emerald-950/5 relative">
                    <img
                      src={partnerHandshakeImg}
                      alt="Đối tác hợp tác phát triển nông nghiệp số"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-700 ease-out"
                    />
                    <div className="absolute top-3.5 left-3.5 bg-[#042417]/95 text-white px-3.5 py-1.5 rounded-full text-[13px] sm:text-sm font-black flex items-center gap-2 border border-white/30 shadow-sm">
                      <span className="w-2 h-2 rounded-full bg-[#B4E878]" />
                      <span>Định hướng phối hợp</span>
                    </div>
                  </div>
                  <div className="p-7 lg:p-8 space-y-4">
                    <div className="flex items-center gap-3.5 text-[#087F5B]">
                      <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#087F5B] flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5 stroke-[2.4]" aria-hidden="true" />
                      </div>
                      <h3 className="font-heading font-black text-xl sm:text-[23px] text-[#063D2C] leading-snug">
                        Đối tác kỹ thuật hỗ trợ nông nghiệp
                      </h3>
                    </div>
                    <p className="text-base text-stone-800 leading-relaxed font-normal">
                      Mở rộng cơ hội trao đổi chuyên môn với các kỹ sư nông nghiệp và đơn vị kỹ thuật nhằm chuẩn hóa tài liệu hướng dẫn canh tác cây ăn trái Nam Bộ trên hệ thống.
                    </p>
                  </div>
                </div>
                <div className="p-7 lg:p-8 pt-0">
                  <button
                    type="button"
                    onClick={scrollToContact}
                    className="w-full inline-flex items-center justify-between px-5 py-3.5 rounded-xl bg-emerald-50 hover:bg-[#087F5B] text-[#087F5B] hover:text-white font-black text-sm sm:text-base transition-[background-color,color,border-color] duration-300 group/btn border border-emerald-200/80 hover:border-transparent shadow-xs cursor-pointer"
                  >
                    <span>Xem trạng thái tiếp nhận</span>
                    <span className="group-hover/btn:translate-x-1 transition-transform" aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 06 — LIÊN HỆ HỢP TÁC (Natural Agricultural Editorial Layout)
          Anchor targets: #lien-he and #hop-tac
          Visual reference: media_1793628834727_205ed87f.jpg
          ========================================================================= */}
      <section
        id="lien-he"
        aria-label="Liên hệ hợp tác cùng MEKAGREEN"
        className="w-full relative scroll-mt-24 overflow-hidden pt-16 sm:pt-20 lg:pt-24 pb-24 sm:pb-28 lg:pb-32 bg-[#052619]"
      >
        {/* Invisible secondary anchor for #hop-tac compatibility */}
        <span id="hop-tac" className="absolute -top-24 left-0" aria-hidden="true" />

        {/* Panoramic Background Photo — Edge-to-edge sunlit mango orchard */}
        <img
          src={contactMangoBranchImg}
          alt="Vườn xoài Nam Bộ trĩu quả dưới ánh nắng tự nhiên"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-center z-0 pointer-events-none"
          aria-hidden="true"
        />

        {/* Targeted Atmospheric Vignette Overlay:
            - Left: Forest vignette for pristine text legibility
            - Center & Right: Sunlit orchard and vibrant green mangoes remain bright, sharp and natural
            - Bottom: Fully transparent to prevent artificial letterbox bars or dark void bands */}
        <div
          className="absolute inset-0 w-full h-full bg-gradient-to-b from-[#041F14]/85 via-[#041F14]/35 to-transparent lg:bg-gradient-to-r lg:from-[#041F14]/90 lg:via-[#041F14]/40 lg:to-black/20 z-10 pointer-events-none"
          aria-hidden="true"
        />

        <div className="max-w-7xl xl:max-w-[1360px] 2xl:max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 relative z-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* LEFT COLUMN: Agricultural Story (~50% width on Desktop) */}
            <div data-aos="fade-right" data-aos-duration="800" className="lg:col-span-6 space-y-6 lg:space-y-7 text-white">
              {/* Eyebrow Badge */}
              <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#063D2C]/90 border border-emerald-400/40 text-emerald-300 text-sm sm:text-[15px] lg:text-base font-black uppercase tracking-wider shadow-sm">
                <span className="text-emerald-400">🌿</span>
                <span>LIÊN HỆ &amp; GÓP Ý</span>
              </div>

              {/* Heading */}
              <div className="space-y-2">
                <h2 className="font-heading font-black text-3xl sm:text-4xl lg:text-[2.85rem] text-white tracking-tight leading-[1.15]">
                  Gửi thông tin và <span className="text-[#A3E635]">nhu cầu trao đổi</span>
                </h2>
                {/* Organic curved underline accent */}
                <div className="w-16 h-1 bg-[#A3E635] rounded-full" aria-hidden="true" />
              </div>

              {/* Natural Short Narrative */}
              <p className="text-base sm:text-lg text-white/95 leading-relaxed font-normal max-w-xl">
                Nhà vườn, hợp tác xã và đơn vị thu mua có thể gửi câu hỏi, góp ý tính năng hoặc nhu cầu trao đổi trực tiếp qua biểu mẫu bên cạnh. Yêu cầu của bạn được lưu trực tiếp vào hệ thống quản trị MEKAGREEN để theo dõi và xử lý.
              </p>

              {/* 3 Target Groups / Features with Elegant Circular Badges & Dividers */}
              <div className="pt-2">
                <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-xl divide-x divide-white/20">
                  {/* Feature 1: Tiếp nhận trực tuyến */}
                  <div className="pr-2 sm:pr-4 space-y-2.5">
                    <div className="w-11 h-11 rounded-full border border-white/40 bg-[#041F14]/70 flex items-center justify-center text-emerald-300 shadow-sm">
                      <Sprout className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-sm sm:text-[15.5px] font-black text-white leading-snug">Tiếp nhận trực tuyến</div>
                    </div>
                  </div>

                  {/* Feature 2: Lưu nhận nhanh chóng */}
                  <div className="px-2 sm:px-4 space-y-2.5">
                    <div className="w-11 h-11 rounded-full border border-white/40 bg-[#041F14]/70 flex items-center justify-center text-emerald-300 shadow-sm">
                      <Handshake className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-sm sm:text-[15.5px] font-black text-white leading-snug">Lưu nhận nhanh chóng</div>
                    </div>
                  </div>

                  {/* Feature 3: Quản trị viên theo dõi */}
                  <div className="pl-2 sm:pl-4 space-y-2.5">
                    <div className="w-11 h-11 rounded-full border border-white/40 bg-[#041F14]/70 flex items-center justify-center text-emerald-300 shadow-sm">
                      <Wheat className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-sm sm:text-[15.5px] font-black text-white leading-snug">Quản trị viên theo dõi</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Live Contact Form Floating Card (~50% width on Desktop) */}
            <div data-aos="fade-left" data-aos-duration="850" data-aos-delay="100" className="lg:col-span-6 flex justify-center lg:justify-end">
              <div className="w-full max-w-xl bg-[#FDFCF7] p-6 sm:p-8 lg:p-9 rounded-[32px] shadow-2xl border border-white/80 space-y-5 text-stone-900">
                {/* Header Title & Status Badge */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pb-3 border-b border-stone-200/70">
                  <div className="min-w-0">
                    <h3 className="font-heading font-black text-lg sm:text-[22px] text-[#063D2C] leading-snug">
                      Biểu mẫu tiếp nhận thông tin
                    </h3>
                    <div className="w-10 h-0.5 bg-[#087F5B] rounded-full mt-1.5" />
                  </div>
                  <span className="inline-flex items-center shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-xs sm:text-[13px] font-black bg-[#E9F7EE] text-[#065F46] border border-[#BFE6CE]">
                    Đang mở tiếp nhận
                  </span>
                </div>

                {contactSuccess ? (
                  <div
                    id="contact-submit-success"
                    role="status"
                    aria-live="polite"
                    className="py-7 px-5 sm:px-6 rounded-2xl bg-[#F3FAF6] border border-[#CBEAD7] text-center space-y-4"
                  >
                    <div className="w-14 h-14 mx-auto rounded-full bg-[#E1F5EA] border border-[#B7E4CA] flex items-center justify-center">
                      <CheckCircle2 className="w-7 h-7 text-[#087F5B]" aria-hidden="true" />
                    </div>
                    <div className="space-y-2 max-w-md mx-auto">
                      <p className="font-heading font-black text-xl sm:text-2xl text-[#063D2C] leading-snug">
                        Cảm ơn bạn đã gửi thông tin
                      </p>
                      <p className="text-sm sm:text-[15.5px] text-stone-700 leading-relaxed">
                        {contactSuccess}
                      </p>
                    </div>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setContactSuccess(null)}
                        className="h-11 px-6 rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white font-bold text-sm sm:text-[15px] transition-colors shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2"
                      >
                        Gửi thêm thông tin khác
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} noValidate className="space-y-4">
                    {/* Field 1 & 2: Họ và tên & Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="fullName" className="text-sm sm:text-[14.5px] font-black text-stone-900 block">
                          Họ và tên <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          id="fullName"
                          name="full_name"
                          value={contactForm.full_name}
                          onChange={(e) => handleContactFieldChange('full_name', e.target.value)}
                          disabled={contactSubmitting}
                          maxLength={120}
                          autoComplete="name"
                          placeholder="Nhập họ và tên"
                          aria-invalid={Boolean(contactFieldErrors.full_name)}
                          className={`w-full h-11 px-3.5 rounded-xl border text-sm bg-white text-stone-900 placeholder:text-stone-400 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B] disabled:opacity-60 ${
                            contactFieldErrors.full_name ? 'border-red-400' : 'border-stone-200/90'
                          }`}
                        />
                        {contactFieldErrors.full_name && (
                          <p className="text-xs font-semibold text-red-600">{contactFieldErrors.full_name}</p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="email" className="text-sm sm:text-[14.5px] font-black text-stone-900 block">
                          Email <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="email"
                          id="email"
                          name="email"
                          value={contactForm.email}
                          onChange={(e) => handleContactFieldChange('email', e.target.value)}
                          disabled={contactSubmitting}
                          maxLength={160}
                          autoComplete="email"
                          placeholder="Nhập email liên hệ"
                          aria-invalid={Boolean(contactFieldErrors.email)}
                          className={`w-full h-11 px-3.5 rounded-xl border text-sm bg-white text-stone-900 placeholder:text-stone-400 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B] disabled:opacity-60 ${
                            contactFieldErrors.email ? 'border-red-400' : 'border-stone-200/90'
                          }`}
                        />
                        {contactFieldErrors.email && (
                          <p className="text-xs font-semibold text-red-600">{contactFieldErrors.email}</p>
                        )}
                      </div>
                    </div>

                    {/* Field 3: Số điện thoại */}
                    <div className="space-y-1.5">
                      <label htmlFor="phone" className="text-sm sm:text-[14.5px] font-black text-stone-900 block">
                        Số điện thoại <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        id="phone"
                        name="phone"
                        value={contactForm.phone}
                        onChange={(e) => handleContactFieldChange('phone', e.target.value)}
                        disabled={contactSubmitting}
                        maxLength={25}
                        autoComplete="tel"
                        placeholder="Ví dụ: 0912 345 678"
                        aria-invalid={Boolean(contactFieldErrors.phone)}
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm bg-white text-stone-900 placeholder:text-stone-400 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B] disabled:opacity-60 ${
                          contactFieldErrors.phone ? 'border-red-400' : 'border-stone-200/90'
                        }`}
                      />
                      {contactFieldErrors.phone && (
                        <p className="text-xs font-semibold text-red-600">{contactFieldErrors.phone}</p>
                      )}
                    </div>

                    {/* Field 4: Tin nhắn / Nhu cầu hợp tác */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="message" className="text-sm sm:text-[14.5px] font-black text-stone-900 block">
                          Tin nhắn / Nhu cầu hợp tác <span className="text-red-500">*</span>
                        </label>
                        <span className="text-xs font-medium text-stone-500">
                          {contactForm.message.length}/2000
                        </span>
                      </div>
                      <textarea
                        id="message"
                        name="message"
                        rows={3}
                        value={contactForm.message}
                        onChange={(e) => handleContactFieldChange('message', e.target.value)}
                        disabled={contactSubmitting}
                        maxLength={2000}
                        placeholder="Cho chúng tôi biết nhu cầu hoặc nội dung bạn muốn trao đổi..."
                        aria-invalid={Boolean(contactFieldErrors.message)}
                        className={`w-full p-3.5 rounded-xl border text-sm bg-white text-stone-900 placeholder:text-stone-400 resize-none shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#087F5B]/30 focus:border-[#087F5B] disabled:opacity-60 ${
                          contactFieldErrors.message ? 'border-red-400' : 'border-stone-200/90'
                        }`}
                      />
                      {contactFieldErrors.message && (
                        <p className="text-xs font-semibold text-red-600">{contactFieldErrors.message}</p>
                      )}
                    </div>

                    {/* Error Notice Box */}
                    {contactSubmitError && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold flex items-start gap-2.5"
                      >
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{contactSubmitError}</span>
                      </div>
                    )}

                    {/* Submit Button */}
                    <div className="pt-1">
                      <button
                        id="contact-submit-btn"
                        type="submit"
                        disabled={contactSubmitting}
                        className="w-full h-12 rounded-xl bg-[#087F5B] hover:bg-[#06694B] active:bg-[#05583F] text-white font-black text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2"
                      >
                        {contactSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Đang gửi thông tin...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                            <span>Gửi thông tin</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Expansive Organic Green Wave Transition to PublicFooter
            - Replaces tiny 24px flat line with layered agricultural landscape contours
            - Layer 1 base fills with #063D2C (matching footer background) for seamless zero-gap transition
            - Layer 2 rolling emerald curve with natural Mekong garden topography
            - Layer 3 delicate lime highlight accent crest
            - Layer 4 soft brush stroke accent under floating card */}
        <div
          className="absolute bottom-0 left-0 right-0 h-20 sm:h-24 lg:h-28 z-15 pointer-events-none overflow-hidden"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 1440 112"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full block"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="waveBaseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#042216" />
                <stop offset="45%" stopColor="#063D2C" />
                <stop offset="100%" stopColor="#063D2C" />
              </linearGradient>
              <linearGradient id="waveEmeraldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0E4E35" stopOpacity="0.95" />
                <stop offset="35%" stopColor="#15803D" stopOpacity="0.9" />
                <stop offset="70%" stopColor="#166534" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#063D2C" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="waveHighlightGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.2" />
                <stop offset="25%" stopColor="#A3E635" stopOpacity="0.8" />
                <stop offset="55%" stopColor="#4ADE80" stopOpacity="0.6" />
                <stop offset="85%" stopColor="#10B981" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#063D2C" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="brushAccentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#C2E59C" stopOpacity="0" />
                <stop offset="30%" stopColor="#C2E59C" stopOpacity="0.35" />
                <stop offset="70%" stopColor="#A7F3D0" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#86EFAC" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Layer 1: Dark Forest Base Wave connecting directly to #063D2C footer */}
            <path
              d="M0,112 L1440,112 L1440,40 C1200,68 950,30 720,52 C480,76 240,20 0,56 Z"
              fill="url(#waveBaseGrad)"
            />

            {/* Layer 2: Vibrant Rolling Emerald Wave (Mekong agricultural contour) */}
            <path
              d="M0,112 L1440,112 L1440,56 C1220,80 1020,46 780,68 C540,90 280,32 0,68 Z"
              fill="url(#waveEmeraldGrad)"
            />

            {/* Layer 3: Delicate Organic Accent Crest Line */}
            <path
              d="M0,68 C280,32 540,90 780,68 C1020,46 1220,80 1440,56"
              stroke="url(#waveHighlightGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Layer 4: Soft artistic brush swoosh under the right card area */}
            <path
              d="M750,86 C920,58 1150,66 1360,82 C1200,98 960,102 750,86 Z"
              fill="url(#brushAccentGrad)"
            />
          </svg>
        </div>
      </section>
    </div>
  )
}

export default AboutPage
