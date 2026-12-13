import { Link } from 'react-router-dom'
import { Sprout } from 'lucide-react'
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'

/**
 * PublicFooter — Forest Green Agritech Theme (#063D2C)
 * Specification Requirements:
 * - Neutral, accurate regional network text ("MẠNG LƯỚI KẾT NỐI NAM BỘ")
 * - 0 placeholder social links or fake icons
 * - Clean semantic links to existing pages (/marketplace, /map, /production-areas, /trace, /for-farmers)
 * - Clear contrast for WCAG AA compliance
 */
export function PublicFooter() {
  const { openChat } = useMekaAiChat()

  return (
    <footer
      className="bg-[#063D2C] text-[#F1F5F9] border-t border-emerald-800/40 pt-12 sm:pt-14 pb-8 relative overflow-hidden"
    >
      {/* Decorative organic leaf watermarks in bottom corners */}
      <div
        className="absolute -bottom-16 -left-16 w-64 h-64 pointer-events-none opacity-10 text-emerald-600"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
          <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
          <path d="M50,190 C90,130 150,90 190,40 C170,120 120,170 50,190 Z" opacity="0.6" />
        </svg>
      </div>

      <div
        className="absolute -bottom-16 -right-16 w-64 h-64 pointer-events-none opacity-10 text-emerald-600"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="w-full h-full fill-current rotate-90">
          <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
          <path d="M50,190 C90,130 150,90 190,40 C170,120 120,170 50,190 Z" opacity="0.6" />
        </svg>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Main 5-Column Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-6 pb-10 border-b border-white/10">
          {/* Group 1: MEKAGREEN Brand (lg:col-span-4) */}
          <div className="lg:col-span-4 space-y-3.5 pr-0 lg:pr-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#087F5B] text-white flex items-center justify-center font-bold shadow-xs">
                <Sprout className="w-5 h-5 stroke-[2.4]" aria-hidden="true" />
              </div>
              <div className="flex flex-col">
                <span className="font-heading font-extrabold text-xl text-white tracking-tight leading-none">
                  MEKAGREEN
                </span>
                <span className="text-[10px] font-bold text-emerald-300 tracking-wider uppercase pt-0.5">
                  Nông sản Nam Bộ
                </span>
              </div>
            </div>

            <p className="text-xs text-stone-200/90 leading-relaxed max-w-sm">
              MEKAGREEN hỗ trợ nhà vườn quản lý canh tác, chăm sóc cây trồng bằng công nghệ và mở rộng cơ hội kết nối đầu ra nông sản Nam Bộ.
            </p>
          </div>

          {/* Group 2: Khám phá (lg:col-span-2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-emerald-300">
              Khám phá
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  to="/farming-solutions"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Giải pháp canh tác</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/farming-tools"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Công cụ nông vụ</span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openChat}
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group cursor-pointer"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Meka AI</span>
                </button>
              </li>
              <li>
                <Link
                  to="/map"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Bản đồ nông nghiệp</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/output-support"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Hỗ trợ đầu ra</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Group 3: Hỗ trợ (lg:col-span-2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-emerald-300">
              Hỗ trợ
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  to="/guide"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Hướng dẫn sử dụng</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/guide#faq"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Câu hỏi thường gặp</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/about#lien-he"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Liên hệ &amp; hỗ trợ</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Group 4: Chính sách (lg:col-span-2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-emerald-300">
              Chính sách
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  to="/guide#bao-mat"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Bảo mật tọa độ &amp; dữ liệu</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/guide#dieu-khoan"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Điều khoản dịch vụ</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/output-support"
                  className="text-stone-200/90 hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <span className="text-[#B4E878] text-[10px] group-hover:translate-x-0.5 transition-transform">›</span>
                  <span>Quy định kết nối đầu ra</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Group 5: Mạng lưới kết nối Nam Bộ (lg:col-span-2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-emerald-300">
              Vùng trồng Nam Bộ
            </h4>
            <p className="text-xs text-stone-200/90 leading-relaxed">
              Đồng hành cùng nhà vườn và hợp tác xã tại các vùng cây ăn trái trọng điểm khu vực Đông Nam Bộ và Đồng bằng sông Cửu Long.
            </p>
            <div className="pt-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 text-[11px] font-medium text-emerald-200 border border-white/15">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B4E878]" aria-hidden="true" />
                Hỗ trợ canh tác &amp; đầu ra
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Copyright Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-300">
          <p className="text-center sm:text-left text-stone-200">
            © 2026 MEKAGREEN — Đồng hành cùng nhà nông Nam Bộ.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 font-medium text-stone-200">
            <Link to="/guide#bao-mat" className="hover:text-emerald-300 hover:underline transition-colors">
              Bảo vệ quyền riêng tư
            </Link>
            <span className="text-emerald-600" aria-hidden="true">|</span>
            <Link to="/guide#dieu-khoan" className="hover:text-emerald-300 hover:underline transition-colors">
              Điều khoản sử dụng
            </Link>
            <span className="text-emerald-600" aria-hidden="true">|</span>
            <span className="text-emerald-300 font-semibold">
              Khu vực: Đông Nam Bộ &amp; ĐBSCL
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default PublicFooter
