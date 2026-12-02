import { Link } from 'react-router-dom'
import { ArrowRight, Handshake, Sprout, Truck, Users } from 'lucide-react'

interface EcosystemRowItem {
  id: string
  number: '01' | '02' | '03' | '04' | '05'
  titleLine1: string
  titleLine2: string
  description: string
  icon: 'farmer' | 'cooperative' | 'technical' | 'buyer' | 'community'
}

const ECOSYSTEM_ROWS: EcosystemRowItem[] = [
  {
    id: 'farmers',
    number: '01',
    titleLine1: '01. Nhà vườn',
    titleLine2: 'và nông hộ',
    description:
      'Lưu trữ thông tin vùng trồng, theo dõi mùa vụ và ghi nhận quá trình chăm sóc để quản lý công việc thuận tiện hơn theo từng giai đoạn.',
    icon: 'farmer',
  },
  {
    id: 'cooperatives',
    number: '02',
    titleLine1: '02. Hợp tác xã',
    titleLine2: 'và vùng trồng',
    description:
      'Hỗ trợ chuẩn hóa thông tin sản xuất, phối hợp quản lý nhiều hộ canh tác và từng bước hình thành dữ liệu vùng trồng rõ ràng hơn.',
    icon: 'cooperative',
  },
  {
    id: 'technical-support',
    number: '03',
    titleLine1: '03. Đơn vị hỗ trợ',
    titleLine2: 'kỹ thuật',
    description:
      'Tạo điều kiện để chuyên gia hoặc đơn vị đồng hành canh tác theo dõi tình trạng cây trồng và hỗ trợ nhà vườn trong quá trình chăm sóc.',
    icon: 'technical',
  },
  {
    id: 'buyers',
    number: '04',
    titleLine1: '04. Đối tác thu mua',
    titleLine2: 'và đầu ra',
    description:
      'Hướng tới kết nối nhu cầu tiêu thụ với thông tin sản xuất phù hợp, giúp việc tìm hiểu nguồn hàng và khả năng cung ứng minh bạch hơn.',
    icon: 'buyer',
  },
  {
    id: 'community',
    number: '05',
    titleLine1: '05. Cộng đồng phát triển',
    titleLine2: 'nông nghiệp',
    description:
      'Mở ra khả năng liên kết với các tổ chức, dự án hoặc chương trình hỗ trợ nông nghiệp nhằm cùng phát triển vùng trồng bền vững.',
    icon: 'community',
  },
]

// Custom authentic icons matching the reference mockup
function FarmerHatIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Conical sun hat */}
      <path d="M2 9.5s3.5-2.5 10-2.5 10 2.5 10 2.5-4-4.5-10-4.5-10 4.5-10 4.5z" />
      {/* Face oval */}
      <path d="M6.5 9.5c0 3.5 2.5 5.5 5.5 5.5s5.5-2 5.5-5.5" />
      {/* Shoulders */}
      <path d="M4 21v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1" />
    </svg>
  )
}

function AgritechLeafGearIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Curved leaf */}
      <path d="M11 20A7.5 7.5 0 0 1 9.5 5.5C15 4.5 17 4 19.5 2c-.5 3.5 0 7-2 11" />
      <path d="M2 21c0-3 1.8-5.5 5-6" />
      {/* Small tech gear node */}
      <circle cx="18" cy="18" r="2.8" />
      <path d="M18 14.2v1" />
      <path d="M18 20.8v1" />
      <path d="M14.7 16.1l.9.5" />
      <path d="M20.4 19.4l.9.5" />
      <path d="M14.7 19.9l.9-.5" />
      <path d="M20.4 16.6l.9-.5" />
    </svg>
  )
}

function renderRowIcon(icon: EcosystemRowItem['icon']) {
  switch (icon) {
    case 'farmer':
      return <FarmerHatIcon className="w-5.5 h-5.5 text-[#087F5B]" />
    case 'cooperative':
      return <Users className="w-5.5 h-5.5 text-[#087F5B]" aria-hidden="true" />
    case 'technical':
      return <AgritechLeafGearIcon className="w-5.5 h-5.5 text-[#087F5B]" />
    case 'buyer':
      return <Handshake className="w-5.5 h-5.5 text-[#087F5B]" aria-hidden="true" />
    case 'community':
      return <Truck className="w-5.5 h-5.5 text-[#087F5B]" aria-hidden="true" />
  }
}

export function EcosystemSection() {
  return (
    <section
      id="ecosystem-section"
      aria-label="Hệ sinh thái MEKAGREEN"
      className="w-full py-12 sm:py-16 lg:py-20 bg-gradient-to-b from-[#F5FAF6] via-[#FAFDF9] to-[#F5FAF6] border-b border-emerald-900/10 relative overflow-hidden"
    >
      {/* Ambient botanical background patterns matching the reference mockup */}
      <div
        className="absolute -top-14 -left-14 w-64 h-64 opacity-15 pointer-events-none text-[#087F5B]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
          <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
        </svg>
      </div>
      <div
        className="absolute -bottom-14 -right-14 w-64 h-64 opacity-15 pointer-events-none text-[#087F5B] rotate-180"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="w-full h-full fill-current">
          <path d="M20,180 C40,100 120,60 180,20 C140,100 100,160 20,180 Z" />
        </svg>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            HEADING CĂN GIỮA — CHUẨN XÁC THEO HÌNH MẪU THAM CHIẾU
            ===================================================================== */}
        <div
          data-aos="fade-up"
          data-aos-duration="800"
          className="section-heading-ecosystem max-w-6xl mx-auto text-center mb-9 sm:mb-11 lg:mb-13"
        >
          {/* Eyebrow Pill */}
          <div className="inline-flex items-center justify-center gap-2 px-3.5 py-1 rounded-full bg-white/95 border border-[#087F5B]/20 shadow-2xs text-[11px] sm:text-xs font-bold uppercase tracking-[0.09em] text-[#087F5B]">
            <Sprout className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
            <span>HÀNH TRÌNH THAM GIA &amp; HỆ SINH THÁI</span>
          </div>

          {/* Main Title: 1 clean line on desktop */}
          <h2 className="mt-3.5 text-[22px] sm:text-[26px] md:text-[29px] lg:text-[32px] xl:text-[34px] font-heading font-extrabold text-[#063D2C] tracking-tight leading-[1.25]">
            Kết nối nhà vườn, hợp tác xã và đối tác thu mua nông sản Nam Bộ
          </h2>

          {/* Description: 2 balanced lines on desktop matching the mockup */}
          <p className="mt-3.5 text-sm sm:text-[15px] lg:text-[15.5px] text-stone-700 leading-relaxed max-w-[900px] mx-auto">
            MEKAGREEN định hình lộ trình rõ ràng cho người trực tiếp sản xuất và đơn vị thu mua, giúp thông tin vùng trồng, <br className="hidden md:inline" />
            mùa vụ và nguồn nông sản dự kiến thu hoạch được chuẩn bị và kết nối thuận tiện hơn.
          </p>
        </div>

        {/* =====================================================================
            HÀNH TRÌNH NGƯỜI DÙNG (DÀNH CHO NÔNG DÂN/HTX & ĐỐI TÁC THU MUA)
            Compact 2-Column User Journey Cards integrated directly into Ecosystem
            ===================================================================== */}
        <div
          data-aos="fade-up"
          data-aos-duration="800"
          className="max-w-[1180px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 mb-9 sm:mb-11"
        >
          {/* Journey 1: Dành cho Nông dân / Hợp tác xã */}
          <div className="rounded-2xl bg-white border border-emerald-900/12 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F5EE] text-[#063D2C] text-xs font-bold">
                  <Sprout className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>Hành trình Nông hộ / HTX</span>
                </span>
                <span className="text-[11px] font-semibold text-[#087F5B] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/70">
                  Canh tác &amp; đầu ra: Đang hoạt động
                </span>
              </div>
              <h3 className="font-heading font-extrabold text-lg sm:text-xl text-[#063D2C]">
                Dành cho Nông dân / Hợp tác xã
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-stone-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#087F5B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>Quản lý thông tin vùng trồng, diện tích, địa bàn hành chính và tiêu chuẩn canh tác.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#087F5B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>Theo dõi mùa vụ và ghi nhận nhật ký chăm sóc theo từng giai đoạn sinh trưởng.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#087F5B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>Đăng tin nguồn nông sản dự kiến thu hoạch qua kiểm duyệt để kết nối đầu ra.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#087F5B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">4</span>
                  <span>Tiếp nhận đề nghị thu mua, xác nhận thỏa thuận hai chiều và chủ động mở liên hệ có kiểm soát.</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 mt-4 border-t border-stone-100 flex items-center justify-between">
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#087F5B] hover:text-[#063D2C] transition-colors"
              >
                <span>Đăng ký tài khoản Nông hộ</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/farming-solutions"
                className="text-xs font-semibold text-stone-500 hover:text-stone-800 transition-colors"
              >
                Xem giải pháp canh tác
              </Link>
            </div>
          </div>

          {/* Journey 2: Dành cho Đối tác thu mua */}
          <div className="rounded-2xl bg-white border border-emerald-900/12 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F5EE] text-[#063D2C] text-xs font-bold">
                  <Handshake className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>Hành trình Đơn vị thu mua</span>
                </span>
                <span className="text-[11px] font-semibold text-[#087F5B] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/70">
                  Kết nối nguồn cung: Đang hoạt động
                </span>
              </div>
              <h3 className="font-heading font-extrabold text-lg sm:text-xl text-[#063D2C]">
                Dành cho Đối tác thu mua
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-stone-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#087F5B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>Tra cứu nguồn nông sản đã duyệt theo nhóm cây trồng, tỉnh/thành Nam Bộ và tiêu chuẩn canh tác.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#087F5B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>Theo dõi sản lượng khả dụng, khung thời gian thu hoạch dự kiến và đăng nhu cầu thu mua.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#087F5B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>Gửi đề nghị thu mua, xác nhận thỏa thuận hai chiều và xem thông tin liên hệ trực tiếp của nhà vườn.</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 mt-4 border-t border-stone-100 flex items-center justify-between">
              <Link
                to="/output-support"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#087F5B] hover:text-[#063D2C] transition-colors"
              >
                <span>Tìm hiểu quy trình kết nối đầu ra</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/register"
                className="text-xs font-semibold text-stone-500 hover:text-stone-800 transition-colors"
              >
                Đăng ký Đối tác
              </Link>
            </div>
          </div>
        </div>

        {/* =====================================================================
            HAI CỘT CHÍNH — KHỐI ẢNH TRÁI VÀ NĂM HÀNG NỘI DUNG PHẢI
            Yêu cầu cốt lõi: Cột ảnh và khối 5 hàng thẳng hàng cả mép trên và mép dưới
            ===================================================================== */}
        <div
          data-aos="fade-up"
          data-aos-duration="850"
          data-aos-delay="50"
          className="ecosystem-showcase-container max-w-[1180px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-12 items-stretch"
        >
          {/* CỘT TRÁI: HÌNH ẢNH NÔNG DÂN VÀ CHUYÊN GIA KỸ THUẬT */}
          <div className="lg:col-span-5 flex flex-col h-full">
            <div className="ecosystem-photo-card relative w-full h-full min-h-[300px] sm:min-h-[380px] lg:min-h-0 rounded-[18px] sm:rounded-[20px] overflow-hidden shadow-xs border border-emerald-950/10 bg-stone-100 flex-1">
              <img
                src="/images/ecosystem/ecosystem-partnership.webp"
                alt="Người nông dân Nam Bộ và chuyên gia kỹ thuật MEKAGREEN cùng quan sát dữ liệu canh tác trên máy tính bảng tại vườn bưởi"
                width={1024}
                height={1024}
                loading="lazy"
                decoding="async"
                style={{ width: '100%', height: '100%', minHeight: '100%' }}
                className="absolute inset-0 w-full h-full min-h-full object-cover object-center select-none pointer-events-none"
              />

              {/* Localized subtle vignette scrim */}
              <div
                className="absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-black/5 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* CỘT PHẢI: ĐÚNG NĂM HÀNG NỘI DUNG CĂN TRỤC DỌC ĐỒNG BỘ */}
          <div className="lg:col-span-7 flex flex-col justify-between divide-y divide-[#087F5B]/15">
            {ECOSYSTEM_ROWS.map((item, idx) => (
              <div
                key={item.id}
                className={`ecosystem-row-item py-3.5 sm:py-4 lg:py-3.5 xl:py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 lg:gap-4.5 ${
                  idx === 0 ? 'first:pt-0' : ''
                } ${idx === ECOSYSTEM_ROWS.length - 1 ? 'last:pb-0' : ''}`}
              >
                {/* 1. Icon Box + 2. Tiêu đề nhóm */}
                <div className="flex items-center gap-3 sm:gap-3.5 shrink-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-[#E8F5EE] border border-[#087F5B]/15 flex items-center justify-center shrink-0 text-[#087F5B] shadow-2xs">
                    {renderRowIcon(item.icon)}
                  </div>

                  {/* Title Container: Uniform width ensuring line 1 & line 2 do not wrap unexpectedly */}
                  <div className="w-auto sm:w-[190px] md:w-[205px] lg:w-[200px] xl:w-[215px] shrink-0">
                    <h3 className="font-heading font-extrabold text-[15px] sm:text-[15.5px] lg:text-[16px] xl:text-[16.5px] text-[#063D2C] leading-snug tracking-tight">
                      <span className="block whitespace-nowrap">{item.titleLine1}</span>
                      <span className="block whitespace-nowrap">{item.titleLine2}</span>
                    </h3>
                  </div>
                </div>

                {/* 3. Đường phân cách dọc nhẹ giữa Tiêu đề và Mô tả */}
                <div
                  className="hidden sm:block w-px h-9 lg:h-10 bg-[#087F5B]/20 shrink-0 mx-1 lg:mx-2"
                  aria-hidden="true"
                />

                {/* 4. Mô tả chi tiết */}
                <p className="text-[13.5px] sm:text-[14px] lg:text-[14px] xl:text-[14.5px] text-stone-700 leading-relaxed font-normal flex-1">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export default EcosystemSection
