import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  Lock,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sprout,
} from 'lucide-react'
import { Skeleton } from '../../components/ui'
import type { ProductionArea } from '../../types/productionArea'

interface ProvinceScopeOption {
  code: string
  numberLabel: string
  name: string
  shortTag: string
}

const SOUTHERN_PROVINCES: ProvinceScopeOption[] = [
  { code: 'HCM', numberLabel: '1. TP. Hồ Chí Minh', name: 'TP. Hồ Chí Minh', shortTag: 'Đô thị' },
  { code: 'DN', numberLabel: '2. Đồng Nai', name: 'Đồng Nai', shortTag: 'Sầu riêng' },
  { code: 'TN', numberLabel: '3. Tây Ninh', name: 'Tây Ninh', shortTag: 'Nông CNC' },
  { code: '82', numberLabel: '4. Đồng Tháp', name: 'Đồng Tháp', shortTag: 'Xoài cát' },
  { code: 'VL', numberLabel: '5. Vĩnh Long', name: 'Vĩnh Long', shortTag: 'Cam sành' },
  { code: 'CT', numberLabel: '6. Cần Thơ', name: 'TP. Cần Thơ', shortTag: 'Logistics' },
  { code: 'AG', numberLabel: '7. An Giang', name: 'An Giang', shortTag: 'Lúa & Cây' },
  { code: 'CM', numberLabel: '8. Cà Mau', name: 'Cà Mau', shortTag: 'Hệ sinh thái' },
]

interface StandardFilterOption {
  key: string
  label: string
}

const STANDARD_FILTERS: StandardFilterOption[] = [
  { key: 'ALL', label: 'Tất cả tiêu chuẩn' },
  { key: 'VIETGAP', label: 'VietGAP' },
  { key: 'GLOBALGAP', label: 'GlobalGAP' },
  { key: 'OCOP_SAFE', label: 'Canh tác an toàn / OCOP' },
]

export function ProductionAreasPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  // Initial URL query parameters (?province=&standard=&q=)
  const urlProvince = searchParams.get('province') ?? 'ALL'
  const urlStandard = searchParams.get('standard') ?? 'ALL'
  const urlKeyword = searchParams.get('q') ?? ''
  const searchParamsKey = `${urlProvince}|${urlStandard}|${urlKeyword}`

  const [selectedProvince, setSelectedProvince] = useState<string>(urlProvince || 'ALL')
  const [selectedStandard, setSelectedStandard] = useState<string>(urlStandard || 'ALL')
  const [searchKeyword, setSearchKeyword] = useState<string>(urlKeyword)
  const [lastSyncedKey, setLastSyncedKey] = useState<string>(searchParamsKey)

  if (searchParamsKey !== lastSyncedKey) {
    setLastSyncedKey(searchParamsKey)
    setSelectedProvince(urlProvince || 'ALL')
    setSelectedStandard(urlStandard || 'ALL')
    setSearchKeyword(urlKeyword)
  }

  const syncUrlParams = (nextProvince: string, nextStandard: string, nextKeyword: string) => {
    const next = new URLSearchParams()
    if (nextProvince && nextProvince !== 'ALL') next.set('province', nextProvince)
    if (nextStandard && nextStandard !== 'ALL') next.set('standard', nextStandard)
    if (nextKeyword.trim()) next.set('q', nextKeyword.trim())
    const nextKey = `${nextProvince || 'ALL'}|${nextStandard || 'ALL'}|${nextKeyword.trim()}`
    setLastSyncedKey(nextKey)
    setSearchParams(next, { replace: true })
  }

  // Honest Data Integrity:
  // Backend does not yet expose a Public Production Areas API.
  // Do NOT call private Farmer endpoints (/api/v1/farmer/production-areas) or use fabricated records.
  const [publicAreas] = useState<ProductionArea[]>([])
  const [isLoading] = useState<boolean>(false)
  const [error] = useState<string | null>(null)

  const activeProvinceObj = useMemo(
    () => SOUTHERN_PROVINCES.find((p) => p.code === selectedProvince) ?? null,
    [selectedProvince]
  )

  const activeStandardObj = useMemo(
    () => STANDARD_FILTERS.find((s) => s.key === selectedStandard) ?? STANDARD_FILTERS[0],
    [selectedStandard]
  )

  const hasActiveFilters =
    selectedProvince !== 'ALL' || selectedStandard !== 'ALL' || searchKeyword.trim().length > 0

  const filteredAreas = useMemo(() => {
    return publicAreas.filter((area) => {
      if (selectedProvince !== 'ALL') {
        const provCode = area.commune?.parent?.code ?? area.commune?.parent_code ?? ''
        if (provCode !== selectedProvince) return false
      }
      if (selectedStandard !== 'ALL') {
        const std = (area.farming_standard ?? '').toUpperCase()
        if (!std.includes(selectedStandard)) return false
      }
      if (searchKeyword.trim()) {
        const q = searchKeyword.trim().toLowerCase()
        const matchName = area.name.toLowerCase().includes(q)
        const matchCode = (area.certified_area_code ?? '').toLowerCase().includes(q)
        const matchCommune = (area.commune?.name ?? '').toLowerCase().includes(q)
        if (!matchName && !matchCode && !matchCommune) return false
      }
      return true
    })
  }, [publicAreas, selectedProvince, selectedStandard, searchKeyword])

  const handleSelectProvince = (code: string) => {
    setSelectedProvince(code)
    syncUrlParams(code, selectedStandard, searchKeyword)
  }

  const handleSelectStandard = (stdKey: string) => {
    setSelectedStandard(stdKey)
    syncUrlParams(selectedProvince, stdKey, searchKeyword)
  }

  const handleKeywordChange = (value: string) => {
    setSearchKeyword(value)
    syncUrlParams(selectedProvince, selectedStandard, value)
  }

  const handleResetFilters = () => {
    setSelectedProvince('ALL')
    setSelectedStandard('ALL')
    setSearchKeyword('')
    setLastSyncedKey('ALL|ALL|')
    setSearchParams({}, { replace: true })
  }

  return (
    <div className="bg-[#F8F9F5] text-[#1A2420]">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 w-full pt-4 sm:pt-6 pb-8 sm:pb-12 space-y-4 sm:space-y-6">
        {/* =====================================================================
            SECTION 1: TWO-COLUMN PREMIUM AGRITECH HERO BANNER
            Matches Stitch D4.1 Desktop (7c68755e80cd44af93421d0c521b929f)
            & Mobile (18422bd129c4475fa5e2e8253c2b92c3)
            ===================================================================== */}
        <section aria-label="Giới thiệu Danh bạ Vùng Sản Xuất Nông Sản Nam Bộ">
          <div className="max-w-[1360px] mx-auto rounded-2xl lg:rounded-3xl bg-gradient-to-br from-[#061A0E] via-[#0B2417] to-[#0F3822] p-5 sm:p-8 lg:p-11 border border-emerald-500/20 shadow-xl relative overflow-hidden text-white">
            {/* Subtle Radial Glow & Topographic Dot Pattern */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-45 bg-[radial-gradient(circle_at_28%_38%,rgba(16,185,129,0.18),transparent_62%)]" />
            <div className="absolute inset-0 pointer-events-none opacity-25 bg-[radial-gradient(rgba(52,211,153,0.18)_1px,transparent_1px)] [background-size:24px_24px]" />

            {/* Multi-layered SVG Topographic Elevation Contours & Mekong River Curves (No fake GPS pins) */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
              <svg
                className="w-full h-full object-cover"
                fill="none"
                viewBox="0 0 1200 600"
                preserveAspectRatio="xMidYMid slice"
              >
                {/* Topographic elevation contour lines */}
                <path
                  d="M-100 120 C180 80 340 260 520 210 C700 160 840 290 1300 220"
                  stroke="#34D399"
                  strokeOpacity="0.22"
                  strokeWidth="1.5"
                />
                <path
                  d="M-80 180 C200 140 380 320 560 270 C740 220 880 350 1320 280"
                  stroke="#34D399"
                  strokeDasharray="6 6"
                  strokeOpacity="0.16"
                  strokeWidth="1.2"
                />
                <path
                  d="M-60 240 C220 200 420 380 600 330 C780 280 920 410 1340 340"
                  stroke="#008761"
                  strokeOpacity="0.28"
                  strokeWidth="2"
                />
                <path
                  d="M-40 300 C240 260 460 440 640 390 C820 340 960 470 1360 400"
                  stroke="#10B981"
                  strokeOpacity="0.22"
                  strokeWidth="1.8"
                />
                <path
                  d="M-20 360 C260 320 500 500 680 450 C860 400 1000 530 1380 460"
                  stroke="#008761"
                  strokeOpacity="0.16"
                  strokeWidth="1.2"
                />
                {/* Flowing Mekong river curves */}
                <path
                  d="M150 -50 C300 150 450 300 650 350 C850 400 1000 550 1150 700"
                  stroke="#10B981"
                  strokeOpacity="0.26"
                  strokeWidth="2.5"
                />
                <path
                  d="M180 -50 C330 150 480 300 680 350 C880 400 1030 550 1180 700"
                  stroke="#34D399"
                  strokeOpacity="0.2"
                  strokeWidth="1.1"
                />
                {/* Alluvial elevation isolines */}
                <ellipse
                  cx="880"
                  cy="220"
                  rx="160"
                  ry="80"
                  stroke="#34D399"
                  strokeOpacity="0.18"
                  strokeWidth="1"
                />
                <ellipse
                  cx="880"
                  cy="220"
                  rx="110"
                  ry="55"
                  stroke="#34D399"
                  strokeOpacity="0.2"
                  strokeWidth="1.2"
                />
                <ellipse
                  cx="880"
                  cy="220"
                  rx="60"
                  ry="30"
                  stroke="#10B981"
                  strokeOpacity="0.24"
                  strokeWidth="1.5"
                />
              </svg>
            </div>

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
              {/* Left Column (7 cols): Title, Description & Scope Badges */}
              <div className="lg:col-span-7 space-y-3.5 sm:space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <nav
                    aria-label="Đường dẫn điều hướng"
                    className="flex items-center gap-1.5 text-xs text-emerald-100/85 font-medium"
                  >
                    <Link to="/" className="hover:text-white transition-colors">
                      Trang chủ
                    </Link>
                    <span className="opacity-60">/</span>
                    <span className="text-white font-semibold">Vùng sản xuất</span>
                  </nav>

                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#008761]/25 border border-emerald-400/30 text-emerald-200 text-[11px] font-semibold tracking-wide">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span>DANH BẠ VÙNG TRỒNG &amp; BẢO MẬT VỊ TRÍ</span>
                  </div>
                </div>

                {/* Balanced 2-Line Heading (never orphans words on Desktop or Mobile) */}
                <h1 className="font-heading text-2xl sm:text-3xl lg:text-[38px] xl:text-[40px] font-extrabold tracking-tight leading-[1.18] text-white">
                  <span className="block">Danh bạ Vùng Sản Xuất</span>
                  <span className="block text-emerald-300 lg:text-white">
                    Nông Sản Nam Bộ
                  </span>
                </h1>

                <p className="text-emerald-100/90 text-xs sm:text-sm lg:text-base max-w-xl leading-relaxed font-normal">
                  Tra cứu hồ sơ vùng nguyên liệu, quy mô canh tác và nhóm cây trồng chủ lực tại 8 tỉnh/thành trọng điểm Nam Bộ.
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-1.5 sm:gap-3 text-[10.5px] sm:text-xs text-white/95">
                  <div className="inline-flex items-center gap-1 sm:gap-2 bg-white/10 border border-white/15 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl backdrop-blur-xs whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="sm:hidden">Phạm vi 8 tỉnh/thành</span>
                    <span className="hidden sm:inline">Phạm vi 8 tỉnh/thành Nam Bộ</span>
                  </div>
                  <div className="inline-flex items-center gap-1 sm:gap-2 bg-white/10 border border-white/15 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl backdrop-blur-xs whitespace-nowrap">
                    <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>Bảo mật vị trí GPS cấp xã</span>
                  </div>
                </div>
              </div>

              {/* Right Column (5 cols): Access Scope Distinction Card (Public vs. Farmer Portal) */}
              <div className="lg:col-span-5">
                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 sm:p-6 text-white shadow-xl space-y-3.5">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      <span className="text-[10.5px] sm:text-xs font-bold uppercase tracking-wider text-emerald-200 whitespace-nowrap">
                        PHÂN BIỆT PHẠM VI TRUY CẬP
                      </span>
                    </div>
                    <span className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded bg-white/10 text-white/80 font-mono whitespace-nowrap shrink-0">
                      Quy chế B2B
                    </span>
                  </div>

                  {/* Scope 1: Public Directory */}
                  <div className="p-3 sm:p-3.5 rounded-xl bg-[#07180F]/55 border border-emerald-500/25 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Trang Công Khai</span>
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 bg-emerald-500/20 text-emerald-200 rounded">
                        Đang xem
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-white/80 leading-relaxed">
                      Tra cứu thông tin vùng trồng công khai ở cấp Xã/Phường, bảo vệ vị trí thực địa của nhà vườn.
                    </p>
                  </div>

                  {/* Scope 2: Private Farmer Portal */}
                  <div className="p-3 sm:p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>Cổng Nhà Vườn</span>
                      </span>
                      <span className="text-[10px] font-medium text-emerald-300">
                        Dành cho Nông hộ / HTX
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-white/80 leading-relaxed">
                      Không gian quản trị riêng tư để khai báo diện tích, mùa vụ và nhật ký canh tác.
                    </p>
                    <div className="pt-1">
                      <Link
                        to="/login"
                        className="inline-flex items-center justify-between w-full py-2.5 px-4 rounded-xl bg-[#008761] hover:bg-[#006E4E] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm"
                      >
                        <span>Đăng nhập Cổng Nhà Vườn</span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            SECTION 2: 8-PROVINCE REGIONAL NAVIGATION & STANDARDS FILTER BAR
            Exact 8 Southern Provinces/Cities Scope
            ===================================================================== */}
        <section
          aria-label="Bộ lọc địa bàn 8 tỉnh thành Nam Bộ và tiêu chuẩn canh tác"
          className="max-w-[1360px] mx-auto"
        >
          <div className="bg-white border border-[#E5E9E0] rounded-2xl p-3.5 sm:p-4 lg:p-5 shadow-xs space-y-3.5">
            {/* Mobile Header for 8 Provinces Matrix */}
            <div className="flex lg:hidden items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#008761]" />
                <h2 className="font-heading font-bold text-xs text-[#0B2417] uppercase tracking-wider">
                  ĐỊA BÀN 8 TỈNH TRỌNG ĐIỂM
                </h2>
              </div>
              <span className="text-[11px] font-mono font-semibold text-stone-500 bg-stone-100 px-2.5 py-0.5 rounded-full">
                8 Tỉnh / Thành
              </span>
            </div>

            {/* Mobile 2x4 Matrix (Visible on < lg, matches Stitch Mobile 18422bd129c4475fa5e2e8253c2b92c3) */}
            <div className="grid grid-cols-2 gap-1.5 lg:hidden text-xs font-medium">
              <button
                type="button"
                onClick={() => handleSelectProvince('ALL')}
                aria-pressed={selectedProvince === 'ALL'}
                className={`col-span-2 py-2 px-3 rounded-xl font-heading font-semibold flex items-center justify-between transition-all cursor-pointer ${
                  selectedProvince === 'ALL'
                    ? 'bg-[#0B2417] text-white shadow-xs'
                    : 'bg-[#FAFBF8] text-[#3C4A42] border border-[#E2E6DD] hover:bg-[#F4F5EF]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span>Tất cả 8 Tỉnh/Thành Nam Bộ</span>
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-900/80 text-emerald-200">
                  Đầy đủ
                </span>
              </button>

              {SOUTHERN_PROVINCES.map((prov) => {
                const isSelected = selectedProvince === prov.code
                return (
                  <button
                    key={prov.code}
                    type="button"
                    onClick={() => handleSelectProvince(prov.code)}
                    aria-pressed={isSelected}
                    className={`py-2 px-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-1 text-[11px] cursor-pointer min-w-0 ${
                      isSelected
                        ? 'bg-[#E6F4F0] border-[#008761] text-[#0B2417] font-bold'
                        : 'border-stone-200 bg-stone-50/70 hover:bg-emerald-50/60 text-stone-700'
                    }`}
                  >
                    <span className="truncate font-medium">{prov.numberLabel}</span>
                    <span className="text-[9px] font-mono text-stone-500 shrink-0">
                      {prov.shortTag}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Desktop Horizontal Pill Bar (Visible on lg+, matches Stitch Desktop 7c68755e80cd44af93421d0c521b929f) */}
            <div className="hidden lg:flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold">
              <span className="text-[#64746B] text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap pr-1">
                ĐỊA BÀN (8 TỈNH):
              </span>

              <button
                type="button"
                onClick={() => handleSelectProvince('ALL')}
                aria-pressed={selectedProvince === 'ALL'}
                className={`px-3 py-1.5 rounded-full whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedProvince === 'ALL'
                    ? 'bg-[#0B2417] text-white shadow-xs'
                    : 'bg-[#FAFBF8] hover:bg-[#F4F5EF] text-[#3C4A42] border border-[#E2E6DD]'
                }`}
              >
                <span>Tất cả 8 Tỉnh/Thành Nam Bộ</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    selectedProvince === 'ALL'
                      ? 'bg-white/20 text-white'
                      : 'bg-stone-200/80 text-stone-700'
                  }`}
                >
                  8
                </span>
              </button>

              {SOUTHERN_PROVINCES.map((prov) => {
                const isSelected = selectedProvince === prov.code
                return (
                  <button
                    key={prov.code}
                    type="button"
                    onClick={() => handleSelectProvince(prov.code)}
                    aria-pressed={isSelected}
                    className={`px-2.5 py-1.5 rounded-full whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#008761] text-white shadow-xs'
                        : 'bg-[#FAFBF8] hover:bg-[#F4F5EF] text-[#3C4A42] border border-[#E2E6DD]'
                    }`}
                  >
                    <span>{prov.numberLabel}</span>
                  </button>
                )
              })}
            </div>

            {/* Secondary Filter Row: Farming Standards & Keyword Search */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 sm:gap-3 pt-2.5 sm:pt-3 border-t border-[#F0F3EC] text-xs">
              {/* Standard Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="text-[#7A8A80] font-medium whitespace-nowrap hidden sm:inline">
                  Tiêu chuẩn:
                </span>
                {STANDARD_FILTERS.map((std) => {
                  const isActive = selectedStandard === std.key
                  return (
                    <button
                      key={std.key}
                      type="button"
                      onClick={() => handleSelectStandard(std.key)}
                      aria-pressed={isActive}
                      className={`min-h-[34px] px-3 py-1.5 rounded-full sm:rounded-lg text-xs whitespace-nowrap transition-colors cursor-pointer inline-flex items-center ${
                        isActive
                          ? 'bg-[#008761]/10 text-[#008761] font-semibold border border-[#008761]/30'
                          : 'bg-white hover:bg-[#FAFBF8] text-[#4D5B53] border border-[#E0E5DC]'
                      }`}
                    >
                      {std.label}
                    </button>
                  )
                })}
              </div>

              {/* Keyword Search Input */}
              <div className="flex items-center gap-2 w-full md:w-80">
                <div className="relative flex-1">
                  <Search
                    className="w-3.5 h-3.5 text-[#8A9990] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchKeyword}
                    onChange={(e) => handleKeywordChange(e.target.value)}
                    placeholder="Tìm theo cây trồng, mã vùng hoặc Xã..."
                    aria-label="Tìm kiếm vùng sản xuất theo cây trồng, mã vùng hoặc Xã"
                    className="w-full pl-8 pr-3.5 py-2 rounded-xl bg-[#FAFBF8] border border-[#DFE4DB] focus:outline-none focus:border-[#008761] focus:bg-white text-xs text-[#2A3530] placeholder:text-[#8A9990] transition-all"
                  />
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    title="Đặt lại bộ lọc"
                    className="px-2.5 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[#0B2417] text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-stone-500" aria-hidden="true" />
                    <span className="hidden sm:inline">Đặt lại</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            SECTION 3: PRIVACY ARCHITECTURE & COMMUNE-LEVEL DISCLOSURE PRINCIPLES
            Desktop: 3 Cards | Mobile: Compact Privacy Banner + 2-Col Split
            ===================================================================== */}
        <section
          aria-label="Nguyên tắc công khai thông tin và bảo mật vị trí vườn trồng"
          className="max-w-[1360px] mx-auto"
        >
          {/* Desktop 3-Column Disclosure Cards */}
          <div className="hidden md:grid md:grid-cols-3 gap-4">
            {/* Card 01 */}
            <div className="bg-white border border-[#E2E7DD] rounded-2xl p-5 shadow-xs space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#008761]/10 text-[#008761] flex items-center justify-center font-bold text-xs shrink-0">
                  01
                </div>
                <h2 className="font-heading text-sm font-bold text-[#0B2417]">
                  01. Thông tin công khai
                </h2>
              </div>
              <p className="text-xs text-[#526058] leading-relaxed">
                Bao gồm: Tên định danh vùng trồng, Tỉnh/Thành - Xã/Phường, nhóm cây trồng chính vụ, quy chuẩn canh tác tự kê khai và diện tích quy hoạch gộp.
              </p>
            </div>

            {/* Card 02 */}
            <div className="bg-white border border-emerald-500/30 rounded-2xl p-5 shadow-xs space-y-2 relative overflow-hidden bg-gradient-to-b from-white to-[#F6FAF8]">
              <div className="absolute -right-6 -bottom-6 w-20 h-20 bg-[#008761]/5 rounded-full pointer-events-none" />
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#008761] text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <h2 className="font-heading text-sm font-bold text-[#0B2417]">
                  02. Bảo mật vị trí vườn trồng
                </h2>
              </div>
              <p className="text-xs text-[#526058] leading-relaxed">
                Tọa độ GPS thực địa của nông hộ được che chở mặc định, không bao giờ xuất hiện trên danh bạ công khai nhằm bảo vệ an ninh và sự riêng tư cho nhà vườn.
              </p>
            </div>

            {/* Card 03 */}
            <div className="bg-white border border-[#E2E7DD] rounded-2xl p-5 shadow-xs space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#008761]/10 text-[#008761] flex items-center justify-center font-bold text-xs shrink-0">
                  03
                </div>
                <h2 className="font-heading text-sm font-bold text-[#0B2417]">
                  03. Đồng bộ từ Hồ sơ Nhà vườn
                </h2>
              </div>
              <p className="text-xs text-[#526058] leading-relaxed">
                Dữ liệu vùng sản xuất chỉ được đồng bộ hiển thị sau khi đã được Nông hộ / HTX kích hoạt và qua khâu phê duyệt xác thực từ hệ thống máy chủ Backend.
              </p>
            </div>
          </div>

          {/* Mobile Compact GPS Privacy Banner (Matches Stitch Mobile 18422bd129c4475fa5e2e8253c2b92c3) */}
          <div className="md:hidden bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/80 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <div className="w-6 h-6 rounded-full bg-[#008761] text-white flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-heading font-bold text-xs text-[#0B2417]">
                  Bảo mật vị trí vườn trồng
                </h2>
                <p className="text-[11px] text-stone-600 leading-snug mt-0.5">
                  Tọa độ thực địa không bao giờ hiển thị trên danh bạ công khai nhằm bảo vệ đời sống và an ninh của nông dân.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-stone-600">
              <div className="p-2.5 rounded-xl bg-white/90 border border-emerald-100">
                <strong className="text-[#0B2417] block font-heading mb-0.5">Công khai:</strong>
                <span>Cấp Xã/Phường, diện tích quy hoạch, tiêu chuẩn tự kê khai.</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/90 border border-emerald-100">
                <strong className="text-[#0B2417] block font-heading mb-0.5">Bảo mật:</strong>
                <span>Vị trí thửa đất chính xác, tọa độ ranh giới hộ cá thể.</span>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            SECTION 4: PRODUCTION AREAS DIRECTORY RESULTS (Loading / Error / Empty / List)
            ===================================================================== */}
        <section
          aria-label="Danh sách hồ sơ vùng sản xuất công khai"
          className="max-w-[1360px] mx-auto"
        >
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-[#E2E7DD] rounded-2xl p-5 space-y-3 shadow-xs"
                >
                  <Skeleton className="h-5 w-2/3 rounded-lg" />
                  <Skeleton className="h-4 w-1/2 rounded-lg" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="bg-white border border-red-200 rounded-3xl p-8 sm:p-10 text-center shadow-xs">
              <div className="max-w-md mx-auto space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="font-heading text-lg font-extrabold text-[#0B2417]">
                  Không thể tải danh bạ vùng sản xuất
                </h2>
                <p className="text-xs sm:text-sm text-[#55645C] leading-relaxed">{error}</p>
              </div>
            </div>
          ) : filteredAreas.length === 0 ? (
            <div className="bg-white border border-[#E2E7DD] rounded-2xl sm:rounded-3xl p-6 sm:p-10 lg:p-12 shadow-xs text-center">
              <div className="max-w-xl mx-auto space-y-4">
                {/* Clean Agritech Emblem Icon (Matches Stitch D4.1 Desktop & Mobile) */}
                <div className="relative mx-auto w-16 h-16 sm:w-22 sm:h-22 rounded-2xl sm:rounded-3xl bg-[#F0F6F3] border border-emerald-500/20 flex items-center justify-center shadow-inner">
                  <div className="absolute inset-0 rounded-2xl sm:rounded-3xl border border-emerald-500/10 scale-110 pointer-events-none" />
                  <svg
                    className="w-9 h-9 sm:w-11 sm:h-11 text-[#008761]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 48 48"
                    aria-hidden="true"
                  >
                    <path
                      d="M8 36C14 33 20 33 26 36C32 39 38 39 44 36"
                      strokeLinecap="round"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M8 42C14 39 20 39 26 42C32 45 38 45 44 42"
                      strokeLinecap="round"
                      strokeOpacity="0.5"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M24 10C24 10 24 28 24 30"
                      strokeLinecap="round"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M24 16C28 14 34 16 34 22C34 26 28 26 24 26"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.2"
                    />
                    <path
                      d="M24 20C20 18 14 20 14 26C14 30 20 30 24 30"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.2"
                    />
                    <circle cx="36" cy="12" fill="#008761" r="7" stroke="white" strokeWidth="2" />
                    <path
                      d="M34 12V11C34 9.9 34.9 9 36 9C37.1 9 38 9.9 38 11V12M33 12H39V15H33V12Z"
                      fill="white"
                    />
                  </svg>
                </div>

                {/* Status Badge */}
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EDF3EF] text-[#008761] text-[10.5px] sm:text-xs font-bold tracking-wide">
                  <span className="w-2 h-2 rounded-full bg-[#008761] shrink-0" />
                  <span>
                    {hasActiveFilters
                      ? `ĐANG LỌC: ${activeProvinceObj ? activeProvinceObj.name.toUpperCase() : '8 TỈNH/THÀNH'} • ${activeStandardObj.label.toUpperCase()}`
                      : 'TRẠNG THÁI DỮ LIỆU CÔNG KHAI'}
                  </span>
                </div>

                {/* Title */}
                <h2 className="font-heading text-[16.5px] sm:text-2xl font-extrabold text-[#0B2417] tracking-tight">
                  Chưa có hồ sơ vùng sản xuất công khai
                </h2>

                {/* Honest Description */}
                <p className="text-xs sm:text-sm text-[#55645C] leading-relaxed max-w-lg mx-auto">
                  {hasActiveFilters
                    ? 'Hiện tại hệ thống chưa kết nối API danh bạ vùng sản xuất công khai từ Backend nên chưa có hồ sơ vùng trồng hiển thị theo bộ lọc đang chọn. Các hồ sơ vùng trồng do nhà vườn đăng ký tại Cổng Nông Dân sẽ hiển thị tại đây sau khi tích hợp API chính thức.'
                    : 'Hiện tại hệ thống chưa kết nối API danh bạ vùng sản xuất công khai. Các hồ sơ vùng trồng do nhà vườn đăng ký tại Cổng Nông Dân sẽ hiển thị tại đây sau khi tích hợp API chính thức.'}
                </p>

                {/* Primary Actions (Only real routes) */}
                <div className="pt-2 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                  <Link
                    to="/output-support"
                    className="w-full sm:w-auto px-4 sm:px-5 py-2.5 rounded-xl bg-[#0B2417] hover:bg-[#14452F] text-white text-xs font-bold transition-all shadow-xs inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <ShoppingBag className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                    <span>Khám phá Hỗ trợ đầu ra</span>
                  </Link>

                  <Link
                    to="/farmer/production-areas"
                    className="w-full sm:w-auto px-3.5 sm:px-5 py-2.5 rounded-xl bg-[#F4F5EF] hover:bg-[#EAECE2] text-[#0B2417] border border-[#D5DCD0] text-[11.5px] sm:text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Dành cho Nhà Vườn: Khai báo Vùng Trồng</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </Link>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-[#3C4A42] text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-stone-500" aria-hidden="true" />
                      <span>Đặt lại bộ lọc địa bàn</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Ready-to-render Public Production Area Cards when Backend Public API is connected */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredAreas.map((area) => (
                <article
                  key={area.id}
                  className="bg-white border border-[#E2E7DD] hover:border-[#008761]/50 rounded-2xl p-5 shadow-xs transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E6F4F0] text-[#008761] text-[11px] font-bold">
                        <Sprout className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{area.farming_standard || 'Canh tác tiêu chuẩn'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#008761]" aria-hidden="true" />
                        <span>GPS bảo mật cấp xã</span>
                      </span>
                    </div>

                    <h3 className="font-heading font-bold text-base text-[#0B2417]">
                      {area.name}
                    </h3>

                    <p className="text-xs text-[#526058] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#008761] shrink-0" aria-hidden="true" />
                      <span>
                        {area.commune?.name ?? 'Cấp Xã/Phường'}
                        {area.commune?.parent?.name ? `, ${area.commune.parent.name}` : ''}
                      </span>
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#F0F3EC] flex items-center justify-between text-xs">
                    <span className="text-stone-500">Quy mô canh tác:</span>
                    <span className="font-heading font-bold text-[#0B2417]">
                      {area.area_value} {area.area_unit}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default ProductionAreasPage
