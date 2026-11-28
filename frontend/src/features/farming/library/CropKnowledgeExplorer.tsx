import { useMemo, useState } from 'react'
import {
  Clock,
  Droplets,
  MapPin,
  SlidersHorizontal,
} from 'lucide-react'

import {
  DataToolbar,
  DetailDrawer,
  WorkspaceButton,
  WorkspaceEmptyState,
  WorkspaceErrorState,
  WorkspaceLoadingSkeleton,
  WorkspacePageHeader,
  WorkspaceStatusIndicator,
  WorkspaceTabs,
} from '../ui'

import { normalizeVietnameseSearch } from '../utils/searchUtils'
import type { CropCategoryKey } from '../types'
import type { CropKnowledgeExplorerProps } from './types'

const CATEGORY_TABS: Array<{ id: CropCategoryKey | 'all'; label: string }> = [
  { id: 'all', label: 'Tất cả nhóm cây' },
  { id: 'fruit', label: 'Cây ăn trái' },
  { id: 'food_crop', label: 'Cây lương thực' },
  { id: 'vegetable', label: 'Rau màu' },
  { id: 'industrial', label: 'Cây công nghiệp' },
  { id: 'legume', label: 'Cây họ đậu' },
  { id: 'flower_ornamental', label: 'Hoa & cây cảnh' },
]

const SOIL_OPTIONS = [
  { value: 'all', label: 'Tất cả loại đất' },
  { value: 'phù sa', label: 'Đất phù sa ngọt (ven sông Tiền/Hậu)' },
  { value: 'phèn', label: 'Đất phèn cải tạo (Đồng Tháp Mười/Tứ giác Long Xuyên)' },
  { value: 'bazan', label: 'Đất đỏ bazan / Đất xám Đông Nam Bộ' },
]

const SALINITY_OPTIONS = [
  { value: 'all', label: 'Mọi ngưỡng mặn' },
  { value: '0.5', label: 'Nhạy cảm cao (< 0.5‰ - sầu riêng)' },
  { value: '1.0', label: 'Chịu mặn nhẹ (< 1.0‰ - xoài)' },
  { value: '2.0', label: 'Chịu mặn trung bình (< 2.0‰ - lúa, đậu)' },
]

export function CropKnowledgeExplorer({
  crops,
  isLoading = false,
  error = null,
  onRetry,
  onSelectCrop,
  isDemoMode = false,
  className = '',
}: CropKnowledgeExplorerProps) {
  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<CropCategoryKey | 'all'>('all')
  const [selectedSoil, setSelectedSoil] = useState('all')
  const [selectedSalinity, setSelectedSalinity] = useState('all')
  const [sortOption, setSortOption] = useState<'name-asc' | 'name-desc' | 'duration-asc' | 'duration-desc'>('name-asc')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 6

  // Mobile Filter Drawer State
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false)

  // Reset all filters
  const handleResetFilters = () => {
    setSearchQuery('')
    setSelectedCategory('all')
    setSelectedSoil('all')
    setSelectedSalinity('all')
    setSortOption('name-asc')
    setCurrentPage(1)
  }

  // Filter & Search Logic
  const filteredCrops = useMemo(() => {
    const normQuery = normalizeVietnameseSearch(searchQuery)

    return crops
      .filter((crop) => {
        // 1. Category Filter
        if (selectedCategory !== 'all' && crop.categoryKey !== selectedCategory) {
          return false
        }

        // 2. Soil Filter
        if (selectedSoil !== 'all') {
          const soilText = normalizeVietnameseSearch(
            (crop.soilRequirements || '') + ' ' + (crop.region || '')
          )
          if (!soilText.includes(selectedSoil)) return false
        }

        // 3. Salinity Filter
        if (selectedSalinity !== 'all') {
          const salText = crop.salinityTolerance || ''
          if (selectedSalinity === '0.5' && !salText.includes('0.5')) return false
          if (selectedSalinity === '1.0' && !salText.includes('1.0')) return false
          if (selectedSalinity === '2.0' && !salText.includes('2.0')) return false
        }

        // 4. Search Query (Diacritics-normalized across name, scientific, region, description)
        if (normQuery) {
          const combined = normalizeVietnameseSearch(
            `${crop.commonName} ${crop.scientificName || ''} ${crop.region} ${crop.shortDescription}`
          )
          const tokens = normQuery.split(' ').filter(Boolean)
          const allTokensMatch = tokens.every((token) => combined.includes(token))
          if (!allTokensMatch) return false
        }

        return true
      })
      .sort((a, b) => {
        if (sortOption === 'name-asc') return a.commonName.localeCompare(b.commonName, 'vi')
        if (sortOption === 'name-desc') return b.commonName.localeCompare(a.commonName, 'vi')
        return 0
      })
  }, [crops, searchQuery, selectedCategory, selectedSoil, selectedSalinity, sortOption])

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredCrops.length / pageSize))
  const paginatedCrops = filteredCrops.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Active Filter Chips
  const activeFilterChips = useMemo(() => {
    const chips = []
    if (selectedCategory !== 'all') {
      const cat = CATEGORY_TABS.find((c) => c.id === selectedCategory)
      chips.push({
        key: 'cat',
        label: `Nhóm: ${cat?.label || selectedCategory}`,
        onRemove: () => setSelectedCategory('all'),
      })
    }
    if (selectedSoil !== 'all') {
      const soil = SOIL_OPTIONS.find((s) => s.value === selectedSoil)
      chips.push({
        key: 'soil',
        label: `Đất: ${soil?.label || selectedSoil}`,
        onRemove: () => setSelectedSoil('all'),
      })
    }
    if (selectedSalinity !== 'all') {
      const sal = SALINITY_OPTIONS.find((s) => s.value === selectedSalinity)
      chips.push({
        key: 'sal',
        label: `Mặn: ${sal?.label || selectedSalinity}`,
        onRemove: () => setSelectedSalinity('all'),
      })
    }
    return chips
  }, [selectedCategory, selectedSoil, selectedSalinity])

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Compact Page Header */}
      <WorkspacePageHeader
        breadcrumbs={[
          { label: 'Giải pháp canh tác', href: '/farming-solutions' },
          { label: 'Thư viện cây trồng', current: true },
        ]}
        title="Thư viện kiến thức cây trồng Nam Bộ"
        description="Tra cứu chuẩn hóa quy trình canh tác, thổ nhưỡng, thời vụ và phòng trừ sâu bệnh hại cho 6 nhóm cây trồng chủ lực tại ĐBSCL & Đông Nam Bộ."
        regionBadge="Nam Bộ (ĐBSCL & Đông Nam Bộ)"
        statusBadge={
          isDemoMode ? (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300">
              Chế độ minh họa (DEMO)
            </span>
          ) : (
            <WorkspaceStatusIndicator status="active" label="Hồ sơ đã kiểm duyệt" size="sm" />
          )
        }
      />

      {/* 6 Botanical Category Tabs */}
      <div className="border-b border-stone-200">
        <WorkspaceTabs
          variant="pills"
          size="sm"
          activeTab={selectedCategory}
          onTabChange={(tabId) => {
            setSelectedCategory(tabId as typeof selectedCategory)
            setCurrentPage(1)
          }}
          tabs={CATEGORY_TABS.map((cat) => ({
            id: cat.id,
            label: cat.label,
            badge:
              cat.id === 'all'
                ? crops.length
                : crops.filter((c) => c.categoryKey === cat.id).length || undefined,
          }))}
        />
      </div>

      {/* Search & Filter Toolbar */}
      <DataToolbar
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q)
          setCurrentPage(1)
        }}
        searchPlaceholder="Tìm kiếm theo tên cây (vd: xoài, lúa, sầu riêng), tên khoa học, địa danh..."
        sortOptions={[
          { label: 'Tên cây trồng (A - Z)', value: 'name-asc' },
          { label: 'Tên cây trồng (Z - A)', value: 'name-desc' },
        ]}
        activeSort={sortOption}
        onSortChange={(val) => setSortOption(val as typeof sortOption)}
        activeFilters={activeFilterChips}
        onClearAllFilters={handleResetFilters}
        resultCount={filteredCrops.length}
        resultLabel="hồ sơ cây trồng"
        filterControls={
          <div className="hidden lg:flex items-center gap-2">
            {/* Soil Filter */}
            <select
              value={selectedSoil}
              onChange={(e) => {
                setSelectedSoil(e.target.value)
                setCurrentPage(1)
              }}
              aria-label="Lọc theo thổ nhưỡng Nam Bộ"
              className="rounded-lg bg-white text-slate-700 border border-slate-300 px-3 py-2 text-xs font-medium focus:border-2 focus:border-emerald-600 focus:outline-none min-h-[42px] cursor-pointer"
            >
              {SOIL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Salinity Filter */}
            <select
              value={selectedSalinity}
              onChange={(e) => {
                setSelectedSalinity(e.target.value)
                setCurrentPage(1)
              }}
              aria-label="Lọc theo ngưỡng chịu mặn"
              className="rounded-lg bg-white text-slate-700 border border-slate-300 px-3 py-2 text-xs font-medium focus:border-2 focus:border-emerald-600 focus:outline-none min-h-[42px] cursor-pointer"
            >
              {SALINITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        }
        actions={
          <button
            type="button"
            onClick={() => setIsMobileFilterOpen(true)}
            className="flex lg:hidden items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 min-h-[42px]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Bộ lọc nâng cao</span>
            {activeFilterChips.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] flex items-center justify-center font-bold">
                {activeFilterChips.length}
              </span>
            )}
          </button>
        }
      />

      {/* ==================================================================== */}
      {/* CROP RESULTS PRESENTATION                                             */}
      {/* ==================================================================== */}

      {isLoading ? (
        <WorkspaceLoadingSkeleton variant="card" count={6} />
      ) : error ? (
        <WorkspaceErrorState
          title="Không thể tải dữ liệu Thư viện cây trồng"
          message={error}
          onRetry={onRetry}
          retryLabel="Thử lại"
        />
      ) : filteredCrops.length === 0 ? (
        <WorkspaceEmptyState
          title="Không tìm thấy hồ sơ cây trồng phù hợp"
          description={
            searchQuery || activeFilterChips.length > 0
              ? `Không có kết quả nào khớp với các tiêu chí tìm kiếm hoặc bộ lọc hiện tại. Thử xóa bớt bộ lọc để mở rộng phạm vi.`
              : `Hiện tại chưa có hồ sơ cây trồng công khai nào được kiểm duyệt cho nhóm này.`
          }
          action={
            (searchQuery || activeFilterChips.length > 0) && (
              <WorkspaceButton variant="primary" size="md" onClick={handleResetFilters}>
                Đặt lại toàn bộ bộ lọc
              </WorkspaceButton>
            )
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Responsive Card Grid (3 columns desktop, 2 cols tablet, 1 col mobile) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedCrops.map((crop) => (
              <div
                key={crop.id}
                role="button"
                tabIndex={0}
                aria-label={`Xem hồ sơ chi tiết ${crop.commonName}`}
                data-testid={`crop-card-${crop.slug}`}
                onClick={() => onSelectCrop?.(crop)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectCrop?.(crop)
                  }
                }}
                className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between space-y-4 group focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                {/* Card Top: Category & Badge */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {crop.categoryName}
                    </span>
                    {crop.isDemo ? (
                      <span className="text-[10px] font-mono text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Minh họa
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-slate-400">
                        Nam Bộ
                      </span>
                    )}
                  </div>

                  <h3 className="font-heading font-bold text-slate-900 text-lg group-hover:text-emerald-700 transition-colors">
                    {crop.commonName}
                  </h3>
                  {crop.scientificName && (
                    <p className="text-xs italic text-slate-500 font-serif">
                      {crop.scientificName}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed pt-1">
                    {crop.shortDescription}
                  </p>
                </div>

                {/* Card Middle: Key Agronomic Parameters */}
                <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      <span>Vùng trọng điểm:</span>
                    </span>
                    <span className="font-medium text-slate-800 text-right">{crop.region}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>Thời gian vụ:</span>
                    </span>
                    <span className="font-medium text-slate-800 text-right">{crop.approximateDuration}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-sky-500" />
                      <span>Chịu mặn:</span>
                    </span>
                    <span className="font-medium text-amber-700 text-right">{crop.salinityTolerance}</span>
                  </div>
                </div>

                {/* Card Bottom Action */}
                <div className="pt-2 flex items-center justify-between text-xs border-t border-slate-50">
                  <span className="text-slate-400 text-[11px] truncate max-w-[180px]">
                    {crop.sources?.[0]?.authorOrganization || 'Nguồn SOFRI / Khuyến nông'}
                  </span>
                  <span
                    data-testid={`crop-card-action-${crop.slug}`}
                    className="font-semibold text-emerald-700 group-hover:translate-x-1 transition-transform flex items-center gap-1"
                  >
                    <span>Xem hồ sơ</span>
                    <span aria-hidden="true">&rarr;</span>
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="pt-4 flex items-center justify-between border-t border-stone-200 text-xs">
              <span className="text-slate-500">
                Hiển thị trang <strong>{currentPage}</strong> / <strong>{totalPages}</strong> (Tổng cộng {filteredCrops.length} hồ sơ)
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Trang sau
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MOBILE FILTER DRAWER                                                 */}
      {/* ==================================================================== */}
      <DetailDrawer
        isOpen={isMobileFilterOpen}
        onClose={() => setIsMobileFilterOpen(false)}
        title="Bộ lọc nâng cao"
        subtitle="Tinh chỉnh tiêu chí tra cứu cây trồng Nam Bộ"
        size="sm"
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs text-slate-600 hover:text-slate-900 font-medium"
            >
              Đặt lại
            </button>
            <WorkspaceButton
              variant="primary"
              size="sm"
              onClick={() => setIsMobileFilterOpen(false)}
            >
              Áp dụng ({filteredCrops.length})
            </WorkspaceButton>
          </div>
        }
      >
        <div className="space-y-5 text-sm">
          {/* Soil Filter */}
          <div className="space-y-2">
            <label className="font-semibold text-slate-900 text-xs block">
              Thổ nhưỡng Nam Bộ:
            </label>
            <div className="space-y-1.5">
              {SOIL_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className="flex items-center gap-2 p-2 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer text-xs"
                >
                  <input
                    type="radio"
                    name="mobile-soil"
                    value={opt.value}
                    checked={selectedSoil === opt.value}
                    onChange={(e) => setSelectedSoil(e.target.value)}
                    className="text-emerald-700 focus:ring-emerald-500"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Salinity Filter */}
          <div className="space-y-2">
            <label className="font-semibold text-slate-900 text-xs block">
              Ngưỡng chịu mặn:
            </label>
            <div className="space-y-1.5">
              {SALINITY_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className="flex items-center gap-2 p-2 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer text-xs"
                >
                  <input
                    type="radio"
                    name="mobile-salinity"
                    value={opt.value}
                    checked={selectedSalinity === opt.value}
                    onChange={(e) => setSelectedSalinity(e.target.value)}
                    className="text-emerald-700 focus:ring-emerald-500"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </DetailDrawer>
    </div>
  )
}

export default CropKnowledgeExplorer
