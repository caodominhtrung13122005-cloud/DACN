import { Link } from 'react-router-dom'
import { ArrowRight, Handshake } from 'lucide-react'

/**
 * PartnerCollaborationBanner — Full-Width Deep Forest Green Partnership CTA Band
 * Implements TASK: MEKAGREEN-P1B-PARTNERSHIP-CTA-018-R4
 * Design Reference: media_1794117926339_0cf7909a.jpg
 *
 * Specifications:
 * - 100% full-width band (width: 100%, bg: #105B3E) spanning entire viewport width
 * - 0 rounded corners, 0 outer white backgrounds, 0 card wrappers, 0 side gaps
 * - Seamlessly contacts Footer directly below (no white gap in between)
 * - Inner content container: max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 lg:py-16
 * - Left ~75%:
 *   - Eyebrow: "| KẾT NỐI HỢP TÁC" (13–14px, #86EFAC)
 *   - Heading: "Đồng hành cùng nhà vườn, kết nối giá trị nông sản" (34–38px, bold, text-white)
 *   - Description: "MEKAGREEN chào đón các đơn vị cùng hỗ trợ nhà vườn phát triển canh tác và mở rộng cơ hội kết nối đầu ra tại Nam Bộ." (16–16.5px, text-emerald-100/90)
 * - Right ~25%:
 *   - Button: "Liên hệ hợp tác" (bg-white, text-[#105B3E], h: 50–52px, rounded-xl, whitespace-nowrap) -> /about#lien-he
 */
export function PartnerCollaborationBanner() {
  return (
    <section
      aria-label="Đồng hành cùng nhà vườn MEKAGREEN"
      className="w-full bg-[#105B3E] relative overflow-hidden"
    >
      {/* Subtle organic leaf watermark on the left matching reference mockup */}
      <div
        className="absolute -bottom-16 -left-16 w-80 h-80 pointer-events-none opacity-15 text-emerald-400"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
          <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
          <path d="M50,190 C90,130 150,90 190,40 C170,120 120,170 50,190 Z" opacity="0.6" />
        </svg>
      </div>

      <div
        className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 lg:py-16 relative z-10"
        data-aos="fade-up"
        data-aos-duration="750"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-10 xl:gap-12">
          {/* Vế Trái: ~75% trên desktop (Eyebrow -> Tiêu đề lớn -> Mô tả) */}
          <div className="w-full lg:w-[73%] xl:w-[75%] space-y-2.5 sm:space-y-3">
            {/* Eyebrow Label: 13-14px */}
            <div className="flex items-center gap-2 text-[13px] sm:text-[14px] font-bold uppercase tracking-[0.09em] text-[#86EFAC] select-none">
              <span className="w-1 h-3.5 bg-[#86EFAC] rounded-full inline-block" aria-hidden="true" />
              <span>KẾT NỐI HỢP TÁC</span>
            </div>

            {/* Main Heading: 34-38px on desktop */}
            <h2 className="font-heading font-extrabold text-[24px] sm:text-[28px] md:text-[32px] lg:text-[35px] xl:text-[38px] text-white tracking-tight leading-[1.2] text-balance lg:text-left">
              Đồng hành cùng nhà vườn, kết nối giá trị nông sản
            </h2>

            {/* Description: 16-16.5px */}
            <p className="text-[15px] sm:text-[16px] lg:text-[16.5px] text-emerald-100/90 leading-relaxed max-w-3xl font-normal pt-0.5">
              MEKAGREEN chào đón các đơn vị cùng hỗ trợ nhà vườn phát triển canh tác và mở rộng cơ hội kết nối đầu ra tại Nam Bộ.
            </p>
          </div>

          {/* Vế Phải: ~25% trên desktop — Nút trắng duy nhất (h: 50-52px, căn giữa theo chiều dọc) */}
          <div className="w-full lg:w-[27%] xl:w-[25%] flex items-center justify-start lg:justify-end shrink-0 pt-2 lg:pt-0">
            <Link
              to="/about#lien-he"
              className="w-full sm:w-auto h-[50px] sm:h-[52px] inline-flex items-center justify-center gap-2.5 px-7 sm:px-8 rounded-xl bg-white hover:bg-emerald-50 text-[#105B3E] font-bold text-[15.5px] sm:text-[16px] shadow-sm hover:shadow-md transition-all active:scale-[0.98] group text-center cursor-pointer whitespace-nowrap"
            >
              <Handshake className="w-5 h-5 text-[#105B3E] shrink-0" aria-hidden="true" />
              <span>Liên hệ hợp tác</span>
              <ArrowRight className="w-4.5 h-4.5 text-[#105B3E] shrink-0 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export default PartnerCollaborationBanner
