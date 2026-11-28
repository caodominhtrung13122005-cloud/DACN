import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  FileCheck2,
  Filter,
  LayoutGrid,
  List,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import marketplaceHeroImg from '../../assets/marketplace-hero-orchard.webp'
import {
  Button,
  Drawer,
  LISTING_STATUS_CONFIG,
  ListingStatusBadge,
  Pagination,
  QuantityStatus,
  Select,
} from '../../components/ui'
import {
  CROP_GROUP_OPTIONS,
  STANDARD_FILTER_OPTIONS,
  buildMarketplaceFilterChips,
  filterHarvestListings,
  normalizeSouthernProvinceCode,
  type CropGroupKey,
  type MarketplaceActiveChip,
  type StandardFilterKey,
} from '../../features/marketplace/filterUtils'
import { useSouthernProvinces } from '../../features/farming/hooks/useSouthernProvinces'
import type { HarvestListing } from '../../types/harvestListing'
import type { ListingStatus } from '../../types/status'

const ITEMS_PER_PAGE = 8

const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  AVAILABLE: LISTING_STATUS_CONFIG.AVAILABLE.label,
  PARTIALLY_COMMITTED: LISTING_STATUS_CONFIG.PARTIALLY_COMMITTED.label,
  FULLY_COMMITTED: LISTING_STATUS_CONFIG.FULLY_COMMITTED.label,
  CLOSED: LISTING_STATUS_CONFIG.CLOSED.label,
  CANCELLED: LISTING_STATUS_CONFIG.CANCELLED.label,
}

function parseCropGroupsParam(raw: string | null): CropGroupKey[] {
  if (!raw) return []
  const validKeys: CropGroupKey[] = ['EXPORT_FRUIT', 'CITRUS', 'OCOP_SPECIALTY']
  return raw.split(',').filter((k): k is CropGroupKey => validKeys.includes(k as CropGroupKey))
}

function parseStandardsParam(raw: string | null): StandardFilterKey[] {
  if (!raw) return []
  const validKeys: StandardFilterKey[] = ['MSVT', 'VIETGAP_GLOBALGAP', 'GPS_PRIVACY']
  return raw.split(',').filter((k): k is StandardFilterKey => validKeys.includes(k as StandardFilterKey))
}

function parseSortParam(raw: string | null): 'EARLIEST_HARVEST' | 'QUANTITY_DESC' | 'QUANTITY_ASC' {
  if (raw === 'QUANTITY_DESC' || raw === 'QUANTITY_ASC') return raw
  return 'EARLIEST_HARVEST'
}

export function MarketplacePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const searchParamsKey = searchParams.toString()
  const { provinces: southernProvinces, provinceLabelsByCode } = useSouthernProvinces()

  // Filter States synchronized with URL Query Parameters without effect-based cascading renders
  const [lastSyncedParamsKey, setLastSyncedParamsKey] = useState(searchParamsKey)
  const [searchKeyword, setSearchKeyword] = useState(() => searchParams.get('keyword') || '')
  const [selectedProvince, setSelectedProvince] = useState(() => normalizeSouthernProvinceCode(searchParams.get('province')))
  const [selectedHarvestWindow, setSelectedHarvestWindow] = useState(
    () => searchParams.get('harvest') || 'ALL'
  )
  const [selectedStatus, setSelectedStatus] = useState<ListingStatus | 'ALL'>(
    () => (searchParams.get('status') as ListingStatus) || 'ALL'
  )
  const [selectedCropGroups, setSelectedCropGroups] = useState<CropGroupKey[]>(
    () => parseCropGroupsParam(searchParams.get('cropGroups'))
  )
  const [selectedStandards, setSelectedStandards] = useState<StandardFilterKey[]>(
    () => parseStandardsParam(searchParams.get('standards'))
  )
  const [sortBy, setSortBy] = useState<'EARLIEST_HARVEST' | 'QUANTITY_DESC' | 'QUANTITY_ASC'>(
    () => parseSortParam(searchParams.get('sort'))
  )
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>(
    () => (searchParams.get('view') === 'LIST' ? 'LIST' : 'GRID')
  )

  // Mobile Drawer & Pagination States
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)

  // Sync state when URL search params change externally (e.g. Browser Back/Forward or MegaMenu navigation)
  if (searchParamsKey !== lastSyncedParamsKey) {
    setLastSyncedParamsKey(searchParamsKey)
    setSearchKeyword(searchParams.get('keyword') || '')
    setSelectedProvince(normalizeSouthernProvinceCode(searchParams.get('province')))
    setSelectedHarvestWindow(searchParams.get('harvest') || 'ALL')
    setSelectedStatus((searchParams.get('status') as ListingStatus) || 'ALL')
    setSelectedCropGroups(parseCropGroupsParam(searchParams.get('cropGroups')))
    setSelectedStandards(parseStandardsParam(searchParams.get('standards')))
    setSortBy(parseSortParam(searchParams.get('sort')))
    setViewMode(searchParams.get('view') === 'LIST' ? 'LIST' : 'GRID')
    setCurrentPage(1)
  }

  // Unified URL query parameters synchronization helper
  const updateMarketplaceParams = (
    updates: {
      keyword?: string
      province?: string
      harvest?: string
      status?: ListingStatus | 'ALL'
      cropGroups?: CropGroupKey[]
      standards?: StandardFilterKey[]
      sort?: 'EARLIEST_HARVEST' | 'QUANTITY_DESC' | 'QUANTITY_ASC'
      view?: 'GRID' | 'LIST'
    },
    replace = false
  ) => {
    const nextKeyword = updates.keyword !== undefined ? updates.keyword : searchKeyword
    const nextProvince = updates.province !== undefined ? updates.province : selectedProvince
    const nextHarvest = updates.harvest !== undefined ? updates.harvest : selectedHarvestWindow
    const nextStatus = updates.status !== undefined ? updates.status : selectedStatus
    const nextCropGroups = updates.cropGroups !== undefined ? updates.cropGroups : selectedCropGroups
    const nextStandards = updates.standards !== undefined ? updates.standards : selectedStandards
    const nextSort = updates.sort !== undefined ? updates.sort : sortBy
    const nextView = updates.view !== undefined ? updates.view : viewMode

    const nextParams = new URLSearchParams()
    if (nextKeyword.trim()) nextParams.set('keyword', nextKeyword.trim())
    if (nextProvince) nextParams.set('province', normalizeSouthernProvinceCode(nextProvince))
    if (nextHarvest && nextHarvest !== 'ALL') nextParams.set('harvest', nextHarvest)
    if (nextStatus && nextStatus !== 'ALL') nextParams.set('status', nextStatus)
    if (nextCropGroups.length > 0) nextParams.set('cropGroups', nextCropGroups.join(','))
    if (nextStandards.length > 0) nextParams.set('standards', nextStandards.join(','))
    if (nextSort !== 'EARLIEST_HARVEST') nextParams.set('sort', nextSort)
    if (nextView !== 'GRID') nextParams.set('view', nextView)

    setLastSyncedParamsKey(nextParams.toString())
    setSearchParams(nextParams, { replace })
  }

  const handleSearchDockSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    updateMarketplaceParams(
      { keyword: searchKeyword, province: selectedProvince, harvest: selectedHarvestWindow },
      false // push
    )
    setCurrentPage(1)
  }

  const handleProvinceChange = (nextProv: string) => {
    const canonical = normalizeSouthernProvinceCode(nextProv)
    setSelectedProvince(canonical)
    updateMarketplaceParams({ province: canonical }, false) // push
    setCurrentPage(1)
  }

  const handleHarvestChange = (nextHarvest: string) => {
    setSelectedHarvestWindow(nextHarvest)
    updateMarketplaceParams({ harvest: nextHarvest }, false) // push
    setCurrentPage(1)
  }

  const handleStatusChange = (nextStatus: ListingStatus | 'ALL') => {
    setSelectedStatus(nextStatus)
    updateMarketplaceParams({ status: nextStatus }, false) // push
    setCurrentPage(1)
  }

  const toggleCropGroup = (groupKey: CropGroupKey) => {
    const next = selectedCropGroups.includes(groupKey)
      ? selectedCropGroups.filter((k) => k !== groupKey)
      : [...selectedCropGroups, groupKey]
    setSelectedCropGroups(next)
    updateMarketplaceParams({ cropGroups: next }, false) // push
    setCurrentPage(1)
  }

  const toggleStandardFilter = (stdKey: StandardFilterKey) => {
    const next = selectedStandards.includes(stdKey)
      ? selectedStandards.filter((k) => k !== stdKey)
      : [...selectedStandards, stdKey]
    setSelectedStandards(next)
    updateMarketplaceParams({ standards: next }, false) // push
    setCurrentPage(1)
  }

  const handleSortChange = (nextSort: 'EARLIEST_HARVEST' | 'QUANTITY_DESC' | 'QUANTITY_ASC') => {
    setSortBy(nextSort)
    updateMarketplaceParams({ sort: nextSort }, true) // replace
  }

  const handleViewModeChange = (nextView: 'GRID' | 'LIST') => {
    setViewMode(nextView)
    updateMarketplaceParams({ view: nextView }, true) // replace
  }

  // Real data source only (no mock fallback)
  const listings: HarvestListing[] = useMemo(() => [], [])

  // Unified Filter Logic (applies keyword, province, harvest window, status, crop groups, standards & sort)
  const filteredListings = useMemo(() => {
    return filterHarvestListings(listings, {
      searchKeyword,
      selectedProvince,
      selectedHarvestWindow,
      selectedStatus,
      selectedCropGroups,
      selectedStandards,
      sortBy,
    })
  }, [
    listings,
    searchKeyword,
    selectedProvince,
    selectedHarvestWindow,
    selectedStatus,
    selectedCropGroups,
    selectedStandards,
    sortBy,
  ])

  // Pagination Slice
  const totalPages = Math.ceil(filteredListings.length / ITEMS_PER_PAGE) || 1
  const paginatedListings = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return filteredListings.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredListings, currentPage])

  // Canonical Active Filter Chips & Synchronized Filter Count
  const activeFilterChips = useMemo(() => {
    return buildMarketplaceFilterChips({
      searchKeyword,
      selectedProvince,
      selectedHarvestWindow,
      selectedStatus,
      selectedCropGroups,
      selectedStandards,
      statusLabels: LISTING_STATUS_LABELS,
      provinceLabels: provinceLabelsByCode,
    })
  }, [
    searchKeyword,
    selectedProvince,
    selectedHarvestWindow,
    selectedStatus,
    selectedCropGroups,
    selectedStandards,
    provinceLabelsByCode,
  ])

  const activeFiltersCount = activeFilterChips.length

  const handleRemoveFilterChip = (chip: MarketplaceActiveChip) => {
    if (chip.kind === 'keyword') {
      setSearchKeyword('')
      updateMarketplaceParams({ keyword: '' }, false)
    } else if (chip.kind === 'province') {
      setSelectedProvince('')
      updateMarketplaceParams({ province: '' }, false)
    } else if (chip.kind === 'harvest') {
      setSelectedHarvestWindow('ALL')
      updateMarketplaceParams({ harvest: 'ALL' }, false)
    } else if (chip.kind === 'status') {
      setSelectedStatus('ALL')
      updateMarketplaceParams({ status: 'ALL' }, false)
    } else if (chip.kind === 'cropGroup') {
      const next = selectedCropGroups.filter((k) => k !== chip.value)
      setSelectedCropGroups(next)
      updateMarketplaceParams({ cropGroups: next }, false)
    } else if (chip.kind === 'standard') {
      const next = selectedStandards.filter((k) => k !== chip.value)
      setSelectedStandards(next)
      updateMarketplaceParams({ standards: next }, false)
    }
    setCurrentPage(1)
  }

  const handleResetFilters = () => {
    setSearchKeyword('')
    setSelectedProvince('')
    setSelectedHarvestWindow('ALL')
    setSelectedStatus('ALL')
    setSelectedCropGroups([])
    setSelectedStandards([])
    setCurrentPage(1)
    updateMarketplaceParams(
      {
        keyword: '',
        province: '',
        harvest: 'ALL',
        status: 'ALL',
        cropGroups: [],
        standards: [],
      },
      false // push
    )
  }

  return (
    <div className="bg-[#F8F9F5] text-[#1F2E26]">
      {/* MAIN WORKSPACE CONTAINER */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 w-full pt-4 sm:pt-6 pb-8 sm:pb-10">
        {/* =====================================================================
            SECTION 1: PREMIUM AGRITECH HERO BANNER & OVERLAPPING SEARCH DOCK
            Matches Stitch D4.1 Desktop (b120cc5ac0e34275bc10b00bc5f904e2)
            & Mobile (057ed5ab87dd4083baf74335bbd3d0cd)
            ===================================================================== */}
        <section aria-label="Giới thiệu Chợ nguồn cung và Tìm kiếm" className="mb-6 lg:mb-8">
          {/* Hero Banner with High-Resolution Mekong Orchard Panorama */}
          <div className="rounded-2xl lg:rounded-3xl overflow-hidden mx-auto max-w-[1360px] relative pt-6 pb-8 px-5 sm:px-8 lg:pt-12 lg:pb-24 lg:px-10 text-white shadow-xl min-h-[260px] lg:min-h-[380px] flex flex-col justify-end lg:justify-center">
            <img
              src={marketplaceHeroImg}
              alt="Toàn cảnh vùng cây ăn trái trù phú Nam Bộ"
              className="absolute inset-0 w-full h-full object-cover object-center contrast-[1.03] saturate-[1.06]"
            />
            {/* Balanced Forest Green Gradient: High contrast on left 45% for typography, vivid & natural orchard landscape on right 55% */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#061E11]/92 via-[#0B2417]/72 to-[#061E11]/20 lg:bg-gradient-to-r lg:from-[#061E11]/94 lg:via-[#0B2417]/60 lg:to-[#061E11]/10 z-0" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_35%,rgba(0,135,97,0.22),transparent_60%)] z-0 pointer-events-none" />

            <div className="relative z-10 w-full lg:w-[48%] lg:max-w-[580px] space-y-2.5 lg:space-y-0">
              {/* Breadcrumb & Badge */}
              <div className="flex flex-wrap items-center gap-2.5 lg:gap-3 lg:mb-4">
                <nav
                  aria-label="Đường dẫn điều hướng"
                  className="flex items-center gap-1.5 lg:gap-2 text-xs text-emerald-100/90 lg:text-white/80 font-medium"
                >
                  <Link to="/" className="hover:text-white transition-colors">
                    Trang chủ
                  </Link>
                  <span className="opacity-60">/</span>
                  <span className="text-white font-semibold">Chợ nguồn cung</span>
                </nav>

                <div className="inline-flex items-center gap-1.5 lg:gap-2 bg-white/12 backdrop-blur-md border border-white/20 px-2.5 lg:px-3.5 py-1 rounded-full text-[11px] font-semibold text-emerald-100 tracking-wide">
                  <span className="w-2 h-2 rounded-full bg-[#05A376] shadow-xs animate-pulse" />
                  <span className="hidden sm:inline">
                    CHỢ NGUỒN CUNG NÔNG SẢN NAM BỘ • TRƯỚC THU HOẠCH 15–30 NGÀY
                  </span>
                  <span className="sm:hidden">TRƯỚC THU HOẠCH 15–30 NGÀY</span>
                </div>
              </div>

              {/* Heading: Explicitly balanced 2 lines on Desktop & Mobile (never orphans "vụ.") */}
              <h1 className="font-heading font-extrabold text-2xl sm:text-3xl lg:text-[36px] xl:text-[38px] leading-[1.2] text-white lg:mb-3.5 tracking-tight drop-shadow-xs">
                <span className="block">Tìm nguồn cung phù hợp.</span>
                <span className="block text-emerald-300">Kết nối đúng mùa vụ.</span>
              </h1>

              <p className="text-emerald-50/95 text-xs sm:text-sm lg:text-[15px] max-w-xl leading-relaxed font-normal drop-shadow-xs">
                Kết nối trực tiếp thương lái và doanh nghiệp thu mua với nhà vườn, hợp tác xã tại 8 tỉnh/thành trọng điểm Nam Bộ trước ngày cắt trái.
              </p>
            </div>
          </div>

          {/* Elevated Sourcing Search Dock Overlapping Hero */}
          <div className="relative -mt-4 lg:-mt-10 mx-auto max-w-[1300px] bg-white rounded-2xl shadow-xl border border-stone-200/90 p-4 md:p-5 z-20">
            <form
              onSubmit={handleSearchDockSubmit}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center"
            >
              {/* Column 1: Tên nông sản */}
              <div className="sm:col-span-2 lg:col-span-4 relative flex items-center px-3.5 py-2.5 bg-[#F9FAF8] lg:bg-stone-50 hover:bg-stone-100/80 rounded-xl border border-stone-200/90 focus-within:border-[#008761] transition-all">
                <Search
                  className="w-4 h-4 text-stone-400 shrink-0 mr-2.5 pointer-events-none"
                  aria-hidden="true"
                />
                <div className="w-full min-w-0">
                  <label
                    htmlFor="dock-keyword-input"
                    className="block text-[10px] uppercase font-bold text-stone-500 tracking-wider leading-none"
                  >
                    TÊN NÔNG SẢN
                  </label>
                  <input
                    id="dock-keyword-input"
                    type="text"
                    value={searchKeyword}
                    onChange={(e) => {
                      const val = e.target.value
                      setSearchKeyword(val)
                      setCurrentPage(1)
                    }}
                    placeholder="vd: Sầu riêng Ri6, Xoài cát, Bưởi da xanh..."
                    className="w-full bg-transparent text-xs font-semibold text-[#0B2417] placeholder:text-stone-400 focus:outline-none pt-1"
                  />
                </div>
              </div>

              {/* Column 2 & 3 wrapper on mobile (2-col grid on mobile, inline cols on lg) */}
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5 sm:col-span-2 lg:col-span-6 lg:grid-cols-6 lg:gap-3">
                {/* Column 2: Tỉnh / Thành phố */}
                <div className="col-span-1 lg:col-span-3 relative flex items-center px-2.5 sm:px-3.5 py-2.5 bg-[#F9FAF8] lg:bg-stone-50 hover:bg-stone-100/80 rounded-xl border border-stone-200/90 focus-within:border-[#008761] transition-all min-w-0">
                  <span className="hidden lg:inline-flex shrink-0 mr-2 text-stone-400 pointer-events-none">
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="w-full min-w-0">
                    <label
                      htmlFor="dock-province-select"
                      className="block text-[10px] uppercase font-bold text-stone-500 tracking-wider leading-none truncate"
                    >
                      TỈNH / THÀNH PHỐ
                    </label>
                    <select
                      id="dock-province-select"
                      value={selectedProvince}
                      onChange={(e) => handleProvinceChange(e.target.value)}
                      className="w-full bg-transparent text-xs font-semibold text-[#0B2417] focus:outline-none pt-1 cursor-pointer truncate"
                    >
                      <option value="">Toàn vùng Nam Bộ (8 tỉnh/thành)</option>
                      {southernProvinces.map((prov) => (
                        <option key={prov.code} value={prov.code}>
                          {prov.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Column 3: Dải ngày thu hoạch */}
                <div className="col-span-1 lg:col-span-3 relative flex items-center px-2.5 sm:px-3.5 py-2.5 bg-[#F9FAF8] lg:bg-stone-50 hover:bg-stone-100/80 rounded-xl border border-stone-200/90 focus-within:border-[#008761] transition-all min-w-0">
                  <span className="hidden lg:inline-flex shrink-0 mr-2 text-stone-400 pointer-events-none">
                    <Calendar className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="w-full min-w-0">
                    <label
                      htmlFor="dock-harvest-select"
                      className="block text-[10px] uppercase font-bold text-stone-500 tracking-wider leading-none truncate"
                    >
                      DẢI NGÀY THU HOẠCH
                    </label>
                    <select
                      id="dock-harvest-select"
                      value={selectedHarvestWindow}
                      onChange={(e) => handleHarvestChange(e.target.value)}
                      className="w-full bg-transparent text-xs font-semibold text-[#0B2417] focus:outline-none pt-1 cursor-pointer truncate"
                    >
                      <option value="ALL">Tất cả dải ngày (15–45 ngày tới)</option>
                      <option value="15">Trong 15 ngày tới (Sắp cắt trái)</option>
                      <option value="30">Trong 30 ngày tới (Tiếp nhận liên kết)</option>
                      <option value="45">Trong 45 ngày tới (Đang nuôi trái)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Column 4: Nút tìm kiếm */}
              <div className="sm:col-span-2 lg:col-span-2">
                <button
                  type="submit"
                  className="w-full h-[46px] lg:h-[48px] bg-[#008761] hover:bg-[#006E4E] text-white font-heading font-bold text-xs sm:text-sm lg:text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer active:scale-[0.99]"
                >
                  <Search className="w-4 h-4 stroke-[2.4]" aria-hidden="true" />
                  <span>Tìm kiếm nguồn cung</span>
                </button>
              </div>
            </form>

            {/* Mobile Filter Trigger & View Mode Row (visible < lg, matches Stitch Mobile) */}
            <div className="flex lg:hidden items-center justify-between pt-3 mt-3 border-t border-slate-100 text-xs text-slate-600 gap-2">
              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(true)}
                className="flex items-center gap-1.5 font-semibold text-[#0B2417] hover:text-[#008761] transition cursor-pointer min-h-[40px] px-2 py-1.5 rounded-lg active:bg-stone-100"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#008761]" aria-hidden="true" />
                <span>Bộ lọc nguồn cung</span>
                {activeFiltersCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 text-[10px] flex items-center justify-center font-bold">
                    {activeFiltersCount}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-2">
                {/* Mobile Link to Map */}
                <Link
                  to={`/map${searchParamsKey ? `?${searchParamsKey}` : ''}`}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition text-[#0B2417] hover:text-[#008761] border border-stone-200 bg-white shadow-xs"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#008761]" aria-hidden="true" />
                  <span>Bản đồ</span>
                </Link>

                {/* Mobile Grid/List toggle */}
                <div
                  role="group"
                  aria-label="Chế độ hiển thị"
                  className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/80"
                >
                  <button
                    type="button"
                    onClick={() => handleViewModeChange('GRID')}
                    aria-pressed={viewMode === 'GRID'}
                    className={`min-h-[32px] px-2.5 py-1 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                      viewMode === 'GRID'
                        ? 'bg-white text-[#0B2417] shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-medium'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                    <span>Lưới</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleViewModeChange('LIST')}
                    aria-pressed={viewMode === 'LIST'}
                    className={`min-h-[32px] px-2.5 py-1 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                      viewMode === 'LIST'
                        ? 'bg-white text-[#0B2417] shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-medium'
                    }`}
                  >
                    <List className="w-3 h-3" aria-hidden="true" />
                    <span>Dòng</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            SECTION 2: MAIN 2-COLUMN WORKSPACE (3 cols sidebar + 9 cols results)
            ===================================================================== */}
        <div className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          {/* CỘT TRÁI: BỘ LỌC NGUỒN CUNG (Desktop Sidebar) */}
          <aside
            aria-label="Bộ lọc nguồn cung"
            className="hidden lg:block lg:col-span-3 bg-white border border-[#E3E8DE] rounded-2xl p-5 shadow-xs self-start sticky top-24 space-y-5"
          >
            {/* Header Bộ lọc */}
            <div className="flex items-center justify-between pb-3.5 border-b border-[#E3E8DE]">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#008761]" aria-hidden="true" />
                <h2 className="font-heading font-bold text-sm text-[#0B2417]">
                  Bộ lọc nguồn cung
                </h2>
              </div>
              {activeFiltersCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E6F4F0] text-[#008761]">
                  {activeFiltersCount} đang chọn
                </span>
              )}
            </div>

            {/* Nhóm Nông Sản Chủ Lực */}
            <div>
              <h3 className="block text-xs font-bold text-[#0B2417] mb-2.5 uppercase tracking-wide">
                Nhóm Nông Sản Chủ Lực
              </h3>
              <div className="space-y-1.5">
                {CROP_GROUP_OPTIONS.map((group) => {
                  const isChecked = selectedCropGroups.includes(group.key)
                  return (
                    <label
                      key={group.key}
                      className="flex items-center justify-between gap-2 text-xs text-[#3E5246] hover:text-[#0B2417] cursor-pointer p-1.5 rounded-lg hover:bg-stone-50 transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleCropGroup(group.key)}
                          className="w-3.5 h-3.5 text-[#008761] rounded border-stone-300 focus:ring-[#008761] accent-[#008761] shrink-0"
                        />
                        <span className="font-medium leading-snug">{group.label}</span>
                      </span>
                      <span className="text-[11px] text-[#8EA094] font-medium shrink-0 text-right">
                        {group.regionHint}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>

            {/* Trạng Thái Niêm Yết */}
            <div className="pt-4 border-t border-[#E3E8DE]">
              <h3 className="block text-xs font-bold text-[#0B2417] mb-2.5 uppercase tracking-wide">
                Trạng Thái Niêm Yết
              </h3>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-[#3E5246] cursor-pointer p-1.5 rounded-lg hover:bg-stone-50">
                  <input
                    type="radio"
                    name="desktop_supply_status"
                    checked={selectedStatus === 'AVAILABLE'}
                    onChange={() => handleStatusChange('AVAILABLE')}
                    className="text-[#008761] focus:ring-[#008761] accent-[#008761]"
                  />
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#008761]" />
                    <span>{LISTING_STATUS_CONFIG.AVAILABLE.label}</span>
                  </span>
                </label>

                <label className="flex items-center gap-2 text-xs text-[#3E5246] cursor-pointer p-1.5 rounded-lg hover:bg-stone-50">
                  <input
                    type="radio"
                    name="desktop_supply_status"
                    checked={selectedStatus === 'PARTIALLY_COMMITTED'}
                    onChange={() => handleStatusChange('PARTIALLY_COMMITTED')}
                    className="text-[#008761] focus:ring-[#008761] accent-[#008761]"
                  />
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span>{LISTING_STATUS_CONFIG.PARTIALLY_COMMITTED.label}</span>
                  </span>
                </label>

                <label className="flex items-center gap-2 text-xs text-[#3E5246] cursor-pointer p-1.5 rounded-lg hover:bg-stone-50">
                  <input
                    type="radio"
                    name="desktop_supply_status"
                    checked={selectedStatus === 'FULLY_COMMITTED'}
                    onChange={() => handleStatusChange('FULLY_COMMITTED')}
                    className="text-[#008761] focus:ring-[#008761] accent-[#008761]"
                  />
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-stone-400" />
                    <span>{LISTING_STATUS_CONFIG.FULLY_COMMITTED.label}</span>
                  </span>
                </label>

                {selectedStatus !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('ALL')}
                    className="text-[11px] text-[#008761] hover:underline font-medium pl-1.5 pt-1 cursor-pointer"
                  >
                    Hiển thị tất cả trạng thái
                  </button>
                )}
              </div>
            </div>

            {/* Tiêu Chuẩn & Nhật Ký Số */}
            <div className="pt-4 border-t border-[#E3E8DE]">
              <h3 className="block text-xs font-bold text-[#0B2417] mb-2.5 uppercase tracking-wide">
                Tiêu Chuẩn &amp; Nhật Ký Số
              </h3>
              <div className="space-y-2">
                {STANDARD_FILTER_OPTIONS.map((std) => {
                  const isChecked = selectedStandards.includes(std.key)
                  return (
                    <label
                      key={std.key}
                      className="flex items-center gap-2 text-xs text-[#3E5246] hover:text-[#0B2417] cursor-pointer p-1 rounded-lg hover:bg-stone-50"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleStandardFilter(std.key)}
                        className="w-3.5 h-3.5 text-[#008761] rounded border-stone-300 focus:ring-[#008761] accent-[#008761] shrink-0"
                      />
                      <span>{std.label}</span>
                    </label>
                  )
                })}
              </div>
            </div>

            {/* Reset Button */}
            <div className="pt-4 border-t border-[#E3E8DE]">
              <button
                type="button"
                onClick={handleResetFilters}
                className="w-full py-2.5 px-3 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[#4B6053] hover:text-[#0B2417] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-stone-500" aria-hidden="true" />
                <span>Đặt lại bộ lọc</span>
              </button>
            </div>
          </aside>

          {/* CỘT PHẢI: KHU VỰC KẾT QUẢ NGUỒN CUNG */}
          <section aria-label="Danh sách nguồn cung" className="lg:col-span-9 flex flex-col gap-4 min-w-0">
            {/* Top Toolbar */}
            <div className="bg-white border border-[#E3E8DE] rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E6F4F0] text-[#008761] text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0">
                  <span className="w-2 h-2 rounded-full bg-[#008761] shrink-0" />
                  <span>{filteredListings.length} Nguồn cung đang mở</span>
                </span>
                <span className="text-[11px] xl:text-xs text-stone-500 hidden md:inline tracking-[-0.01em] leading-tight">
                  Thông tin nguồn cung sẽ được cập nhật khi hệ thống kết nối dữ liệu công khai từ Backend.
                </span>
              </div>

              <div className="flex items-center gap-2 ml-auto shrink-0">
                <div className="flex items-center gap-1 text-xs min-w-0">
                  <label
                    htmlFor="marketplace-sort-select"
                    className="text-stone-500 font-medium shrink-0 text-[11px] sm:text-xs"
                  >
                    Sắp xếp:
                  </label>
                  <select
                    id="marketplace-sort-select"
                    value={sortBy}
                    onChange={(e) =>
                      handleSortChange(
                        e.target.value as 'EARLIEST_HARVEST' | 'QUANTITY_DESC' | 'QUANTITY_ASC'
                      )
                    }
                    className="bg-stone-50 border border-stone-200 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-[#0B2417] focus:border-[#008761] focus:outline-none cursor-pointer max-w-[148px] sm:max-w-none truncate"
                  >
                    <option value="EARLIEST_HARVEST">Ngày thu hoạch gần nhất</option>
                    <option value="QUANTITY_DESC">Sản lượng khả dụng cao nhất</option>
                    <option value="QUANTITY_ASC">Sản lượng: Ít đến nhiều</option>
                  </select>
                </div>

                {/* Desktop Link to Map */}
                <Link
                  to={`/map${searchParamsKey ? `?${searchParamsKey}` : ''}`}
                  title="Xem trên bản đồ nông sản"
                  className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200/80 bg-white hover:bg-stone-50 text-xs font-semibold text-[#0B2417] shadow-xs transition"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#008761]" aria-hidden="true" />
                  <span className="hidden xl:inline">Bản đồ</span>
                </Link>

                {/* Desktop View Mode Switch */}
                <div
                  role="group"
                  aria-label="Chế độ hiển thị danh sách"
                  className="hidden lg:flex items-center bg-stone-100 p-1 rounded-xl border border-stone-200/80"
                >
                  <button
                    type="button"
                    onClick={() => handleViewModeChange('GRID')}
                    aria-pressed={viewMode === 'GRID'}
                    title="Chế độ Lưới"
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      viewMode === 'GRID'
                        ? 'bg-white shadow-xs text-[#0B2417]'
                        : 'text-stone-500 hover:text-[#0B2417]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleViewModeChange('LIST')}
                    aria-pressed={viewMode === 'LIST'}
                    title="Chế độ Danh sách"
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      viewMode === 'LIST'
                        ? 'bg-white shadow-xs text-[#0B2417]'
                        : 'text-stone-500 hover:text-[#0B2417]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Filter Chips Summary (shown when user applies search/filter) */}
            {activeFiltersCount > 0 && (
              <div
                aria-label="Danh sách tiêu chí đang lọc"
                className="flex flex-wrap items-center gap-2 px-1 text-xs"
              >
                <span className="text-stone-500 font-medium">Tiêu chí đang lọc:</span>
                {activeFilterChips.map((chip) => (
                  <span
                    key={chip.id}
                    data-testid={`active-filter-chip-${chip.id}`}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-[#E3E8DE] text-[#0B2417] font-medium shadow-2xs"
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFilterChip(chip)}
                      aria-label={`Xóa bộ lọc ${chip.label}`}
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full text-stone-400 hover:text-rose-700 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[#008761] hover:underline font-semibold ml-1 cursor-pointer"
                >
                  Xóa bộ lọc ({activeFiltersCount})
                </button>
              </div>
            )}

            {/* RESULTS CONTENT OR HONEST EMPTY STATE */}
            {paginatedListings.length === 0 ? (
              <div className="bg-white border border-[#E3E8DE] rounded-2xl px-4 py-8 sm:px-10 sm:py-10 flex-1 flex flex-col items-center justify-center text-center shadow-xs relative overflow-hidden">
                <div className="max-w-lg mx-auto relative z-10 flex flex-col items-center">
                  {/* Botanical Supply-Chain Emblem */}
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#E8F5E9] border border-[#008761]/20 flex items-center justify-center mb-3.5 sm:mb-4 shadow-xs text-[#008761]">
                    <svg
                      className="w-7 h-7 sm:w-8 sm:h-8 text-[#008761]"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        d="M12 2a9 9 0 0 1 9 9v9a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4a1 1 0 0 0-1-1H10a1 1 0 0 0-1 1v4a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-9a9 9 0 0 1 9-9z"
                        fill="#008761"
                        fillOpacity="0.1"
                      />
                      <path d="M12 7v5" stroke="#008761" strokeWidth="2.2" />
                      <path d="M9 10l3-3 3 3" stroke="#008761" strokeWidth="2.2" />
                      <circle cx="12" cy="15" fill="#0B2417" r="1.5" />
                    </svg>
                  </div>

                  {/* Honest Backend Status / Filter State Badge */}
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 border border-stone-200/80 text-[#3E5246] text-[10.5px] sm:text-[11px] font-semibold mb-2.5 whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span>
                      {activeFiltersCount > 0
                        ? `Đang áp dụng ${activeFiltersCount} bộ lọc • Chờ kết nối dữ liệu từ Backend`
                        : 'Chờ kết nối dữ liệu nguồn cung công khai từ Backend'}
                    </span>
                  </div>

                  {/* Title & Honest Description */}
                  <h2 className="font-heading text-[17px] sm:text-xl md:text-2xl font-extrabold text-[#0B2417] mb-2">
                    Chưa có dữ liệu nguồn cung công khai
                  </h2>
                  <p className="text-xs sm:text-sm text-[#546A5D] leading-relaxed mb-6 font-normal max-w-md">
                    {activeFiltersCount > 0
                      ? 'Thông tin nguồn cung sẽ được cập nhật khi hệ thống kết nối dữ liệu công khai từ Backend. Hiện chưa có lô nông sản nào hiển thị theo tiêu chí lọc đang chọn.'
                      : 'Thông tin nguồn cung sẽ được cập nhật khi hệ thống kết nối dữ liệu công khai từ Backend. Trong thời gian này, bạn có thể tra cứu danh bạ Vùng sản xuất Nam Bộ.'}
                  </p>

                  {/* Action Buttons (Desktop: horizontal pills; Mobile: full-width stacked) */}
                  <div className="flex flex-col-reverse sm:flex-row flex-wrap items-center justify-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl sm:rounded-full border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[#0B2417] text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                    >
                      {activeFiltersCount > 0
                        ? `Đặt lại bộ lọc (${activeFiltersCount})`
                        : 'Đặt lại mặc định bộ lọc'}
                    </button>
                    <Link
                      to="/production-areas"
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl sm:rounded-full bg-[#008761] hover:bg-[#006E4E] text-white text-xs font-semibold shadow-sm inline-flex items-center justify-center gap-1.5 transition-all"
                    >
                      <span>Khám phá Vùng sản xuất Nam Bộ</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={
                  viewMode === 'LIST'
                    ? 'space-y-3.5'
                    : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4'
                }
              >
                {paginatedListings.map((item) => (
                  <div
                    key={item.id}
                    className={`group bg-white rounded-2xl border border-[#E3E8DE] hover:border-[#008761]/60 hover:shadow-sm transition-all overflow-hidden ${
                      viewMode === 'LIST'
                        ? 'flex flex-col sm:flex-row sm:items-center justify-between p-4 gap-4'
                        : 'flex flex-col h-full'
                    }`}
                  >
                    <div className="p-3.5 border-b border-stone-100 bg-stone-50/70">
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <span className="font-mono text-[11px] font-semibold text-stone-500">
                          #{item.code}
                        </span>
                        <ListingStatusBadge
                          status={item.status}
                          size="sm"
                          className="text-[10px] px-1.5 py-0.5"
                        />
                      </div>
                      <h3 className="font-heading font-bold text-sm sm:text-[15px] text-[#0B2417] line-clamp-1 group-hover:text-[#008761] transition-colors">
                        {item.cropName}
                      </h3>
                      <p className="text-xs text-stone-600 line-clamp-1 mt-0.5">{item.variety}</p>
                    </div>

                    <div className="p-3.5 flex-1 space-y-2.5 text-xs">
                      <div className="space-y-1 text-stone-600">
                        <div className="flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                          <span className="line-clamp-1 text-stone-700">
                            {item.provinceName} • {item.locationText.split(',')[0]}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <span className="truncate">
                            Thu hoạch: <strong className="text-stone-900">{item.harvestDateText}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-stone-100">
                        <QuantityStatus
                          state={item.quantityState}
                          remainingText={
                            item.status === 'FULLY_COMMITTED' ? undefined : item.remainingQuantityText
                          }
                          totalText={`Tổng: ${item.totalQuantityText}`}
                          compact
                        />
                      </div>

                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-[11px]">
                        <div>
                          <span className="text-[10px] text-stone-400 block">Giá tham khảo:</span>
                          <span className="font-semibold text-emerald-800 text-xs">
                            {item.referencePrice.replace('Giá tham khảo: ', '')}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-stone-500 block truncate max-w-[95px]">
                            {item.farmerName}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 font-medium">
                            <FileCheck2 className="w-2.5 h-2.5" />
                            <span>Nhật ký số</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-stone-50/50 border-t border-stone-100">
                      <Link
                        to={`/marketplace/${item.id}`}
                        className="w-full inline-flex items-center justify-center font-heading font-medium transition-colors border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        <span>Xem chi tiết</span>
                        <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* PAGINATION */}
            {totalPages > 1 && (
              <div className="pt-4 flex justify-center">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={(page) => setCurrentPage(page)}
                />
              </div>
            )}
          </section>
        </div>
      </div>

      {/* MOBILE FILTER DRAWER */}
      <Drawer
        isOpen={isFilterDrawerOpen}
        onClose={() => setIsFilterDrawerOpen(false)}
        title="Bộ lọc nguồn cung"
        description="Lọc nguồn cung nông sản tại 8 tỉnh/thành Nam Bộ"
        position="right"
        size="md"
        footer={
          <div className="flex items-center gap-2 w-full">
            <Button
              variant="secondary"
              size="md"
              onClick={handleResetFilters}
              className="flex-1 justify-center text-xs"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Đặt lại
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                updateMarketplaceParams(
                  {
                    keyword: searchKeyword,
                    province: selectedProvince,
                    harvest: selectedHarvestWindow,
                    status: selectedStatus,
                    cropGroups: selectedCropGroups,
                    standards: selectedStandards,
                  },
                  false
                )
                setIsFilterDrawerOpen(false)
              }}
              className="flex-1 justify-center text-xs"
            >
              Áp dụng ({filteredListings.length})
            </Button>
          </div>
        }
      >
        <div className="space-y-5 text-xs py-2">
          {/* Mobile Search */}
          <div className="space-y-1.5">
            <label htmlFor="mobile-search-input" className="font-bold text-[#0B2417] block">
              Tên nông sản / nhà vườn
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="mobile-search-input"
                type="text"
                value={searchKeyword}
                onChange={(e) => {
                  setSearchKeyword(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="vd: Sầu riêng Ri6, Xoài cát..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:border-[#008761] focus:outline-none"
              />
            </div>
          </div>

          {/* Mobile Province */}
          <div className="space-y-1.5">
            <label htmlFor="mobile-province-select" className="font-bold text-[#0B2417] block">
              Tỉnh / Thành phố (Nam Bộ)
            </label>
            <Select
              id="mobile-province-select"
              value={selectedProvince}
              onChange={(e) => handleProvinceChange(e.target.value)}
              className="w-full text-xs min-h-[38px]"
            >
              <option value="">Toàn vùng Nam Bộ (8 tỉnh/thành)</option>
              {southernProvinces.map((prov) => (
                <option key={prov.code} value={prov.code}>
                  {prov.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Mobile Harvest Window */}
          <div className="space-y-1.5">
            <label htmlFor="mobile-harvest-window" className="font-bold text-[#0B2417] block">
              Dải ngày thu hoạch
            </label>
            <Select
              id="mobile-harvest-window"
              value={selectedHarvestWindow}
              onChange={(e) => handleHarvestChange(e.target.value)}
              className="w-full text-xs min-h-[38px]"
            >
              <option value="ALL">Tất cả dải ngày (15–45 ngày tới)</option>
              <option value="15">Trong 15 ngày tới</option>
              <option value="30">Trong 30 ngày tới</option>
              <option value="45">Trong 45 ngày tới</option>
            </Select>
          </div>

          {/* Mobile Crop Groups */}
          <div className="space-y-2 pt-3 border-t border-stone-200">
            <span className="font-bold text-[#0B2417] uppercase tracking-wide block">
              Nhóm Nông Sản Chủ Lực
            </span>
            {CROP_GROUP_OPTIONS.map((group) => (
              <label key={group.key} className="flex items-start justify-between gap-2 py-1">
                <span className="flex items-start gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={selectedCropGroups.includes(group.key)}
                    onChange={() => toggleCropGroup(group.key)}
                    className="w-3.5 h-3.5 mt-0.5 accent-[#008761] shrink-0"
                  />
                  <span className="leading-snug">{group.label}</span>
                </span>
                <span className="text-[11px] text-stone-400 shrink-0 text-right">{group.regionHint}</span>
              </label>
            ))}
          </div>

          {/* Mobile Status */}
          <div className="space-y-2 pt-3 border-t border-stone-200">
            <span className="font-bold text-[#0B2417] uppercase tracking-wide block">
              Trạng Thái Niêm Yết
            </span>
            <label className="flex items-center gap-2 py-1">
              <input
                type="radio"
                name="mobile_supply_status"
                checked={selectedStatus === 'ALL'}
                onChange={() => handleStatusChange('ALL')}
                className="accent-[#008761]"
              />
              <span>Tất cả trạng thái</span>
            </label>
            <label className="flex items-center gap-2 py-1">
              <input
                type="radio"
                name="mobile_supply_status"
                checked={selectedStatus === 'AVAILABLE'}
                onChange={() => handleStatusChange('AVAILABLE')}
                className="accent-[#008761]"
              />
              <span>{LISTING_STATUS_CONFIG.AVAILABLE.label}</span>
            </label>
            <label className="flex items-center gap-2 py-1">
              <input
                type="radio"
                name="mobile_supply_status"
                checked={selectedStatus === 'PARTIALLY_COMMITTED'}
                onChange={() => handleStatusChange('PARTIALLY_COMMITTED')}
                className="accent-[#008761]"
              />
              <span>{LISTING_STATUS_CONFIG.PARTIALLY_COMMITTED.label}</span>
            </label>
            <label className="flex items-center gap-2 py-1">
              <input
                type="radio"
                name="mobile_supply_status"
                checked={selectedStatus === 'FULLY_COMMITTED'}
                onChange={() => handleStatusChange('FULLY_COMMITTED')}
                className="accent-[#008761]"
              />
              <span>{LISTING_STATUS_CONFIG.FULLY_COMMITTED.label}</span>
            </label>
          </div>

          {/* Mobile Standards */}
          <div className="space-y-2 pt-3 border-t border-stone-200">
            <span className="font-bold text-[#0B2417] uppercase tracking-wide block">
              Tiêu Chuẩn &amp; Nhật Ký Số
            </span>
            {STANDARD_FILTER_OPTIONS.map((std) => (
              <label key={std.key} className="flex items-center gap-2 py-1">
                <input
                  type="checkbox"
                  checked={selectedStandards.includes(std.key)}
                  onChange={() => toggleStandardFilter(std.key)}
                  className="w-3.5 h-3.5 accent-[#008761]"
                />
                <span>{std.label}</span>
              </label>
            ))}
          </div>
        </div>
      </Drawer>
    </div>
  )
}

export default MarketplacePage
