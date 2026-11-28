import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  Compass,
  MapPin,
  Sprout,
  Store,
} from 'lucide-react'

export interface MegaMenuPanelProps {
  isOpen: boolean
  onClose: (eventOrOptions?: React.MouseEvent | { restoreFocus?: boolean }) => void
  onMouseEnter?: () => void
  onMouseLeave?: () => void
}

export function MegaMenuPanel({
  isOpen,
  onClose,
  onMouseEnter,
  onMouseLeave,
}: MegaMenuPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  // Close on Escape key press and restore focus to trigger element
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose({ restoreFocus: true })
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  // Crop commodities (filtered by keyword)
  const cropItems = [
    { name: 'Sầu riêng (Ri6, Monthong)', tag: 'Đang vào vụ', query: 'Sầu riêng', color: 'text-amber-700 bg-amber-50' },
    { name: 'Xoài cát Hòa Lộc', tag: 'Chính vụ', query: 'Xoài cát', color: 'text-orange-700 bg-orange-50' },
    { name: 'Bưởi da xanh', tag: 'Quanh năm', query: 'Bưởi da xanh', color: 'text-emerald-700 bg-emerald-50' },
    { name: 'Cam sành Tam Bình', tag: 'Thu hoạch rộ', query: 'Cam sành', color: 'text-lime-700 bg-lime-50' },
    { name: 'Mít ruột đỏ Indo', tag: 'Đang xuất bán', query: 'Mít', color: 'text-rose-700 bg-rose-50' },
  ]

  // Regional areas (filtered by province code or keyword)
  const regionItems = [
    { name: 'Tỉnh Đồng Tháp (Mã 82)', detail: 'Mỹ Đức Tây, Cao Lãnh, Lấp Vò', param: 'province=82' },
    { name: 'Tỉnh Vĩnh Long', detail: 'Tam Bình, Bình Minh, Chợ Lách', param: 'province=VL' },
    { name: 'TP. Cần Thơ', detail: 'Phong Điền, Thới Lai, Cờ Đỏ', param: 'province=CT' },
    { name: 'Tỉnh An Giang', detail: 'Tri Tôn, Chợ Mới, Thoại Sơn', param: 'province=AG' },
    { name: 'TP. Hồ Chí Minh & lân cận', detail: 'Đông Nam Bộ & Kết nối tiêu thụ', param: 'province=HCM' },
  ]

  // Harvest timeline windows (filtered by harvest query)
  const harvestItems = [
    { label: 'Cắt trái gấp trong 15 ngày', sub: 'Chủ động xe và kho lạnh ngay', param: 'harvest=15', badge: 'Gấp', badgeColor: 'bg-rose-100 text-rose-800' },
    { label: 'Thu hoạch trong 30 ngày', sub: 'Thời gian vàng đặt trước thỏa thuận', param: 'harvest=30', badge: 'Chuẩn', badgeColor: 'bg-emerald-100 text-emerald-800' },
    { label: 'Thu hoạch trong 45 ngày', sub: 'Lập kế hoạch bao tiêu trước mùa', param: 'harvest=45', badge: 'Kế hoạch', badgeColor: 'bg-blue-100 text-blue-800' },
    { label: 'Nông sản thu hoạch quanh năm', sub: 'Nguồn cung ổn định liên tục', param: 'keyword=Quanh năm', badge: 'Dài hạn', badgeColor: 'bg-amber-100 text-amber-800' },
  ]

  return (
    <div
      ref={panelRef}
      data-lenis-prevent
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      id="sourcing-nav-dropdown"
      role="region"
      aria-label="Danh mục điều hướng Chợ nguồn cung"
      className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-[780px] max-w-[calc(100vw-32px)] z-50 animate-in fade-in zoom-in-95 duration-150"
    >
      {/* Invisible Hover Bridge Buffer to prevent mouse drop */}
      <div className="absolute -top-4 left-0 right-0 h-4 bg-transparent pointer-events-auto" />

        {/* Panel Card — Clean Frosted Glass (Light Premium Agritech Locked) */}
        <div className="bg-white/95 backdrop-blur-2xl rounded-2xl border border-slate-200/90 shadow-[0_16px_40px_rgba(0,0,0,0.12)] p-5 text-slate-800">
          
          {/* 1. Header Row: "Tất cả nguồn cung" Link */}
          <Link
            to="/marketplace"
            onClick={onClose}
            className="group flex items-center justify-between p-3 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/80 border border-emerald-200/80 transition-colors mb-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Store className="w-4 h-4 stroke-[2.2]" />
              </div>
              <div>
                <div className="font-heading font-bold text-xs sm:text-sm text-emerald-950 flex items-center gap-1.5">
                  <span>Tất cả nguồn cung nông sản</span>
                  <span className="text-[10px] font-semibold px-2 py-0.2 rounded-full bg-emerald-200/80 text-emerald-900">
                    Toàn bộ danh mục
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800/80">
                  Khám phá toàn bộ lô nông sản đang mở kết nối thu mua tại 8 tỉnh thành Nam Bộ
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 text-xs font-bold text-emerald-800 group-hover:translate-x-0.5 transition-transform shrink-0">
              <span>Xem tất cả</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          {/* 2. Main 3-Column Navigation Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4.5 pt-1">
            
            {/* COLUMN 1: THEO LOẠI NÔNG SẢN */}
            <div className="space-y-2 pr-0 md:pr-2 border-b md:border-b-0 md:border-r border-slate-200/80 pb-3 md:pb-0">
              <div className="flex items-center gap-1.5 pb-1 text-slate-900 font-heading font-bold text-xs uppercase tracking-wider">
                <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                <span>Theo loại nông sản</span>
              </div>
              <div className="space-y-0.5">
                {cropItems.map((crop) => (
                  <Link
                    key={crop.name}
                    to={`/marketplace?keyword=${encodeURIComponent(crop.query)}`}
                    onClick={onClose}
                    className="group flex items-center justify-between p-2 rounded-lg hover:bg-slate-100/80 transition-colors"
                  >
                    <span className="text-xs font-medium text-slate-700 group-hover:text-emerald-800 truncate">
                      {crop.name}
                    </span>
                    <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 shrink-0">
                      {crop.tag}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* COLUMN 2: THEO KHU VỰC VÙNG TRỒNG */}
            <div className="space-y-2 pr-0 md:pr-2 border-b md:border-b-0 md:border-r border-slate-200/80 pb-3 md:pb-0">
              <div className="flex items-center gap-1.5 pb-1 text-slate-900 font-heading font-bold text-xs uppercase tracking-wider">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                <span>Theo khu vực</span>
              </div>
              <div className="space-y-0.5">
                {regionItems.map((reg) => (
                  <Link
                    key={reg.name}
                    to={`/marketplace?${reg.param}`}
                    onClick={onClose}
                    className="group block p-2 rounded-lg hover:bg-slate-100/80 transition-colors"
                  >
                    <div className="text-xs font-medium text-slate-700 group-hover:text-emerald-800 truncate">
                      {reg.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {reg.detail}
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* COLUMN 3: THEO THỜI GIAN THU HOẠCH */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 pb-1 text-slate-900 font-heading font-bold text-xs uppercase tracking-wider">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                <span>Theo ngày thu hoạch</span>
              </div>
              <div className="space-y-0.5">
                {harvestItems.map((h) => (
                  <Link
                    key={h.label}
                    to={`/marketplace?${h.param}`}
                    onClick={onClose}
                    className="group block p-2 rounded-lg hover:bg-slate-100/80 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-medium text-slate-700 group-hover:text-emerald-800 truncate">
                        {h.label}
                      </span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded shrink-0 ${h.badgeColor}`}>
                        {h.badge}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {h.sub}
                    </div>
                  </Link>
                ))}
              </div>
            </div>

          </div>

          {/* 3. Bottom Footer Strip: Link to GIS Map */}
          <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
            <span className="text-[11px] truncate">
              📍 Dữ liệu vùng trồng chuẩn hóa theo mô hình 8 tỉnh/thành Nam Bộ
            </span>
            <Link
              to="/map"
              onClick={onClose}
              className="font-semibold text-emerald-700 hover:underline flex items-center gap-1 shrink-0 ml-2"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Xem Bản đồ nông sản GIS →</span>
            </Link>
          </div>

        </div>
      </div>
  )
}
