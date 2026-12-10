import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Edit3,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sprout,
  Trees,
  X,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Pagination,
  Skeleton,
} from '../../components/ui'
import { matchesSearchQuery } from '../../features/farming/utils/searchUtils'
import { CropIconStack } from '../../features/farming/components/CropIconVisual'
import {
  resolveProductionAreaVisual,
  type WeightedCropIconInput,
} from '../../features/farming/utils/cropIconResolver'
import type { ApiCropSeason } from '../../features/farming/types/apiContract'
import {
  formatAreaLocationLabel,
  formatAreaValueDisplay,
  isLegacyAreaOverLimit,
} from '../../features/farming/utils/productionAreaUtils'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { ProductionArea } from '../../types/productionArea'

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE'
type ViewMode = 'grid' | 'list'

const API_FETCH_PER_PAGE = 100
const API_MAX_PAGES = 10
const CARDS_PER_PAGE = 12

function convertToHectares(value: string | number | null | undefined, unit: string): number {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return 0
  return unit === 'm2' ? num / 10000 : num
}

function formatTotalHectaresLabel(totalHa: number): string {
  if (totalHa <= 0) return '0 ha'
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(totalHa)} ha`
}

function formatAreaSecondaryEquivalent(value: string | number | null | undefined, unit: string): string | null {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return null
  if (unit === 'ha') {
    const m2 = Math.round(num * 10000)
    return `${new Intl.NumberFormat('vi-VN').format(m2)} m²`
  }
  const ha = num / 10000
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(ha)} ha`
}

const STATUS_FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Tạm ngưng' },
]

interface LoadedDatasetState {
  areas: ProductionArea[]
  totalExpectedCount: number
  isIncompleteDataset: boolean
}

async function fetchAllProductionAreas(): Promise<LoadedDatasetState> {
  const firstPage = await productionAreaService.getProductionAreas(1, API_FETCH_PER_PAGE)
  const collected: ProductionArea[] = [...firstPage.data]
  const totalExpected = firstPage.meta?.total ?? firstPage.data.length
  const lastPage = Math.max(1, firstPage.meta?.last_page ?? 1)
  const cappedLastPage = Math.min(lastPage, API_MAX_PAGES)
  let isIncomplete = lastPage > API_MAX_PAGES

  if (cappedLastPage > 1) {
    const remainingPages: number[] = []
    for (let page = 2; page <= cappedLastPage; page += 1) {
      remainingPages.push(page)
    }

    const settled = await Promise.allSettled(
      remainingPages.map((page) => productionAreaService.getProductionAreas(page, API_FETCH_PER_PAGE)),
    )

    const seenIds = new Set(collected.map((item) => item.id))
    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        for (const item of outcome.value.data) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id)
            collected.push(item)
          }
        }
      } else {
        isIncomplete = true
      }
    }
  }

  return {
    areas: collected,
    totalExpectedCount: totalExpected,
    isIncompleteDataset: isIncomplete,
  }
}

async function fetchAllFarmerSeasonsForIcons(): Promise<ApiCropSeason[]> {
  const firstPage = await cropSeasonService.getSeasons({ page: 1, per_page: API_FETCH_PER_PAGE })
  const collected: ApiCropSeason[] = [...firstPage.data]
  const lastPage = Math.max(1, firstPage.meta?.last_page ?? 1)
  const cappedLastPage = Math.min(lastPage, API_MAX_PAGES)

  if (cappedLastPage > 1) {
    const remainingPages: number[] = []
    for (let page = 2; page <= cappedLastPage; page += 1) {
      remainingPages.push(page)
    }

    const settled = await Promise.allSettled(
      remainingPages.map((page) =>
        cropSeasonService.getSeasons({ page, per_page: API_FETCH_PER_PAGE }),
      ),
    )

    const seenIds = new Set(collected.map((item) => item.id))
    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        for (const item of outcome.value.data) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id)
            collected.push(item)
          }
        }
      }
    }
  }

  return collected
}

function buildAreaCropInputsByAreaId(
  seasons: ApiCropSeason[],
): Map<number, WeightedCropIconInput[]> {
  const grouped = new Map<number, WeightedCropIconInput[]>()
  for (const season of seasons) {
    if (season.status === 'CANCELLED') continue
    const areaId = Number(season.production_area_id)
    if (!Number.isFinite(areaId) || areaId <= 0) continue

    const list = grouped.get(areaId) ?? []
    list.push({
      slug: season.crop?.slug ?? null,
      name: season.crop?.common_name || season.crop_name,
      category: season.category,
      weight: season.status === 'COMPLETED' ? 1 : 3,
    })
    grouped.set(areaId, list)
  }
  return grouped
}

export function ProductionAreaListPage() {
  const [areas, setAreas] = useState<ProductionArea[]>([])
  const [seasons, setSeasons] = useState<ApiCropSeason[]>([])
  const [totalExpectedCount, setTotalExpectedCount] = useState(0)
  const [isIncompleteDataset, setIsIncompleteDataset] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [currentPage, setCurrentPage] = useState(1)

  const requestSeqRef = useRef(0)

  const executeLoad = useCallback(async () => {
    const requestId = requestSeqRef.current + 1
    requestSeqRef.current = requestId

    // Hydrate area crop icons in background across bounded pages (max 10 pages = 1,000 seasons, zero N+1)
    void fetchAllFarmerSeasonsForIcons()
      .then((allSeasons) => {
        if (requestSeqRef.current === requestId) {
          setSeasons(allSeasons)
        }
      })
      .catch(() => {
        // Non-blocking: falls back cleanly to name hint / Trees icon if seasons fail
      })

    try {
      const result = await fetchAllProductionAreas()
      if (requestSeqRef.current !== requestId) return

      setAreas(result.areas)
      setTotalExpectedCount(result.totalExpectedCount)
      setIsIncompleteDataset(result.isIncompleteDataset)
      setError(null)
    } catch {
      if (requestSeqRef.current !== requestId) return
      setError('Không thể tải danh sách vùng trồng. Vui lòng thử lại.')
    } finally {
      if (requestSeqRef.current === requestId) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const requestId = requestSeqRef.current + 1
    requestSeqRef.current = requestId

    void fetchAllFarmerSeasonsForIcons()
      .then((allSeasons) => {
        if (!cancelled && requestSeqRef.current === requestId) {
          setSeasons(allSeasons)
        }
      })
      .catch(() => {
        // Non-blocking: falls back cleanly to name hint / Trees icon if seasons fail
      })

    void fetchAllProductionAreas()
      .then((result) => {
        if (cancelled || requestSeqRef.current !== requestId) return
        setAreas(result.areas)
        setTotalExpectedCount(result.totalExpectedCount)
        setIsIncompleteDataset(result.isIncompleteDataset)
        setError(null)
      })
      .catch(() => {
        if (cancelled || requestSeqRef.current !== requestId) return
        setError('Không thể tải danh sách vùng trồng. Vui lòng thử lại.')
      })
      .finally(() => {
        if (!cancelled && requestSeqRef.current === requestId) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleRetry = () => {
    setError(null)
    setLoading(true)
    void executeLoad()
  }

  const handleSearchChange = (nextValue: string) => {
    setSearchQuery(nextValue)
    setCurrentPage(1)
  }

  const handleStatusChange = (nextStatus: StatusFilter) => {
    setStatusFilter(nextStatus)
    setCurrentPage(1)
  }

  const resetFilters = () => {
    setSearchQuery('')
    setStatusFilter('ALL')
    setCurrentPage(1)
  }

  const areaCropInputsByAreaId = useMemo(
    () => buildAreaCropInputsByAreaId(seasons),
    [seasons],
  )

  const filteredAreas = useMemo(() => {
    return areas.filter((area) => {
      if (statusFilter !== 'ALL' && area.status !== statusFilter) {
        return false
      }
      if (!searchQuery.trim()) {
        return true
      }
      return matchesSearchQuery(searchQuery, [
        area.name,
        area.commune?.name,
        area.commune?.parent?.name,
      ])
    })
  }, [areas, searchQuery, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredAreas.length / CARDS_PER_PAGE))
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const paginatedAreas = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * CARDS_PER_PAGE
    return filteredAreas.slice(startIndex, startIndex + CARDS_PER_PAGE)
  }, [filteredAreas, safeCurrentPage])

  const hasActiveFilter = searchQuery.trim().length > 0 || statusFilter !== 'ALL'

  const areaStats = useMemo(() => {
    const activeCount = areas.filter((a) => a.status === 'ACTIVE').length
    const totalHa = areas.reduce(
      (sum, area) => sum + convertToHectares(area.area_value, area.area_unit),
      0,
    )
    return {
      totalCount: isIncompleteDataset ? totalExpectedCount : areas.length,
      activeCount,
      totalHaLabel: formatTotalHectaresLabel(totalHa),
    }
  }, [areas, isIncompleteDataset, totalExpectedCount])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DFE7E2] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-[30px] font-bold text-[#063D2C] tracking-[-0.02em]">
            Vùng trồng của tôi
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Quản lý diện tích, vị trí và trạng thái hoạt động của từng khu vườn.
          </p>
        </div>

        <Link
          to="/farmer/production-areas/new"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold transition-colors duration-150 shadow-[0_4px_12px_rgba(8,127,91,0.18)] shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Thêm vùng trồng</span>
        </Link>
      </div>

      {/* 3 Live KPI Summary Cards (shown when areas exist) */}
      {!loading && !error && areas.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                Tổng vùng trồng
              </div>
              <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] mt-1 tabular-nums leading-none">
                {areaStats.totalCount}
              </div>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <Trees className="w-5 h-5" aria-hidden="true" />
            </span>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                Tổng diện tích{isIncompleteDataset ? ' (đã tải)' : ''}
              </div>
              <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] mt-1 tabular-nums leading-none">
                {areaStats.totalHaLabel}
              </div>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </span>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                Đang hoạt động
              </div>
              <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#087F5B] mt-1 tabular-nums leading-none">
                {areaStats.activeCount}
              </div>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5" aria-hidden="true" />
            </span>
          </div>
        </div>
      )}

      {/* Cảnh báo nếu danh sách chưa tải đủ 100% */}
      {!loading && !error && isIncompleteDataset && (
        <Alert
          variant="warning"
          title="Chưa tải hết toàn bộ danh sách vùng trồng"
          className="items-center"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span className="text-xs sm:text-sm">
              Hệ thống mới tải được {areas.length}
              {totalExpectedCount > areas.length ? ` / ${totalExpectedCount}` : ''} khu vườn. Tìm
              kiếm và lọc chỉ áp dụng trên các khu vườn đã tải.
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRetry}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              className="shrink-0"
            >
              Tải lại danh sách
            </Button>
          </div>
        </Alert>
      )}

      {/* Thanh công cụ tìm kiếm, lọc trạng thái & chuyển chế độ Lưới/Danh sách */}
      {!loading && !error && areas.length > 0 && (
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div className="relative flex-1 min-w-0">
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Tìm tên vườn, xã/phường hoặc tỉnh/thành..."
              aria-label="Tìm kiếm vùng trồng"
              icon={<Search className="w-4 h-4" aria-hidden="true" />}
              className={searchQuery ? 'pr-9' : ''}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
            <div
              role="group"
              aria-label="Lọc theo trạng thái hoạt động"
              className="flex flex-wrap items-center gap-1.5"
            >
              {STATUS_FILTER_OPTIONS.map((option) => {
                const isSelected = statusFilter === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleStatusChange(option.value)}
                    aria-pressed={isSelected}
                    className={`px-3.5 py-2 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[#E8F5EC] border-[#087F5B] text-[#063D2C]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>

            <div
              role="group"
              aria-label="Chế độ hiển thị vùng trồng"
              className="inline-flex items-center p-1 rounded-xl border border-slate-200 bg-slate-50/80"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
                title="Hiển thị dạng lưới"
                className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#063D2C] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Lưới</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title="Hiển thị dạng danh sách"
                className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white text-[#063D2C] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Danh sách</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div
          aria-label="Đang tải danh sách vùng trồng"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 flex-1">
                  <Skeleton variant="circular" width={40} height={40} />
                  <div className="space-y-2 flex-1">
                    <Skeleton variant="text" className="h-5 w-3/4" />
                    <Skeleton variant="text" className="h-3.5 w-1/2" />
                  </div>
                </div>
                <Skeleton variant="rectangular" width={88} height={24} className="rounded-full" />
              </div>
              <Skeleton variant="text" className="h-4 w-2/3" />
              <Skeleton variant="rectangular" className="h-10 w-full" />
            </Card>
          ))}
        </div>
      )}

      {/* Lỗi tải dữ liệu */}
      {!loading && error && (
        <Alert variant="error" title="Không thể tải danh sách vùng trồng">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>{error}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRetry}
              icon={<RefreshCw className="w-4 h-4" />}
              className="shrink-0"
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Trạng thái trống khi chưa có vùng trồng nào */}
      {!loading && !error && areas.length === 0 && (
        <EmptyState
          icon={<Trees className="w-7 h-7 text-[var(--color-brand-primary)]" aria-hidden="true" />}
          title="Bạn chưa có vùng trồng nào"
          description="Thêm khu vườn đầu tiên với tên vườn, địa phương và diện tích để bắt đầu quản lý canh tác."
          action={
            <Link
              to="/farmer/production-areas/new"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary-hover)] text-white text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Thêm vùng trồng đầu tiên</span>
            </Link>
          }
        />
      )}

      {/* Trạng thái trống khi lọc/tìm kiếm không khớp */}
      {!loading && !error && areas.length > 0 && filteredAreas.length === 0 && (
        <EmptyState
          icon={<Search className="w-6 h-6 text-[var(--color-text-muted)]" aria-hidden="true" />}
          title="Không tìm thấy vùng trồng phù hợp"
          description={
            hasActiveFilter
              ? 'Thử tìm bằng từ khóa khác hoặc chuyển về trạng thái Tất cả.'
              : 'Chưa có dữ liệu khớp bộ lọc hiện tại.'
          }
          action={
            hasActiveFilter ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Xóa bộ lọc
              </Button>
            ) : undefined
          }
        />
      )}

      {/* Danh sách vùng trồng (Grid / List) */}
      {!loading && !error && paginatedAreas.length > 0 && (
        <>
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5'
                : 'space-y-3'
            }
          >
            {paginatedAreas.map((area) => {
              const isActive = area.status === 'ACTIVE'
              const hasGps = Boolean(area.exact_latitude && area.exact_longitude)
              const hasGpsMismatch = Boolean(area.gps_mismatch_warning)
              const hasOversizedLegacyArea = isLegacyAreaOverLimit(area.area_value, area.area_unit)
              const secondaryArea = formatAreaSecondaryEquivalent(area.area_value, area.area_unit)
              const areaCropInputs = areaCropInputsByAreaId.get(area.id) ?? []
              const areaVisual = resolveProductionAreaVisual(area.name, areaCropInputs, 3)
              const areaCropSelection = areaVisual.selection
              const areaCropSummaryLabel =
                areaVisual.source === 'seasons' && areaCropSelection.visible.length > 0
                  ? `${areaCropSelection.visible.map((item) => item.label).join(', ')}${
                      areaCropSelection.overflowCount > 0
                        ? ` +${areaCropSelection.overflowCount}`
                        : ''
                    }`
                  : null
              const areaIconTitleOverride =
                areaVisual.source === 'area_name_hint' && areaVisual.hintCropName
                  ? `${areaVisual.hintCropName} (minh họa theo tên vùng trồng — chưa có mùa vụ)`
                  : undefined

              if (viewMode === 'list') {
                return (
                  <Card
                    key={area.id}
                    data-testid={`production-area-card-${area.id}`}
                    className="rounded-2xl border-slate-200/90 hover:border-[#087F5B]/60 transition-colors duration-150"
                  >
                    <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <CropIconStack
                          items={areaVisual.items}
                          maxIcons={3}
                          size="md"
                          fallback="trees"
                          muted={!isActive}
                          titleOverride={areaIconTitleOverride}
                        />
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-heading font-bold text-base text-[#063D2C]">
                              {area.name}
                            </h2>
                            <Badge variant={isActive ? 'success' : 'neutral'} size="sm">
                              {isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                            </Badge>
                            {hasGps && (
                              <Badge variant="info" size="sm">
                                Có GPS
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-slate-600 flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 shrink-0 text-[#087F5B]" aria-hidden="true" />
                            <span>{formatAreaLocationLabel(area)}</span>
                          </p>
                          {areaCropSummaryLabel && (
                            <p className="text-xs font-medium text-[#087F5B] truncate">
                              Cây trồng: {areaCropSummaryLabel}
                            </p>
                          )}
                          {(hasGpsMismatch || hasOversizedLegacyArea) && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {hasGpsMismatch && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                                  Tọa độ GPS lệch xã/phường đã chọn
                                </span>
                              )}
                              {hasOversizedLegacyArea && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                                  Diện tích bất thường — cần kiểm tra đơn vị ha/m²
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 shrink-0">
                        <div className="px-3.5 py-2 rounded-xl bg-[#FAFAF7] border border-slate-200/80 text-right">
                          <div className="font-heading text-base font-bold text-[#063D2C] tabular-nums">
                            {formatAreaValueDisplay(area.area_value, area.area_unit)}
                          </div>
                          {secondaryArea && (
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              ≈ {secondaryArea}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Link
                            to={`/farmer/production-areas/${area.id}`}
                            className="inline-flex items-center justify-center gap-1 min-h-[42px] px-3.5 rounded-xl border border-[#B7DFC4] bg-[#E8F5EC] hover:bg-[#D7EEDF] text-[#063D2C] text-sm font-semibold transition-colors"
                          >
                            <span>Chi tiết</span>
                            <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                          </Link>
                          <Link
                            to={`/farmer/production-areas/${area.id}?edit=1`}
                            className="inline-flex items-center justify-center gap-1 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Sửa</span>
                          </Link>
                          <Link
                            to={`/farmer/seasons?areaId=${area.id}`}
                            className="inline-flex items-center justify-center gap-1 min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-[#F5FBF7] text-[#063D2C] text-sm font-semibold transition-colors"
                          >
                            <Calendar className="w-3.5 h-3.5 shrink-0 text-[#087F5B]" aria-hidden="true" />
                            <span>Mùa vụ</span>
                          </Link>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              }

              return (
                <Card
                  key={area.id}
                  data-testid={`production-area-card-${area.id}`}
                  className="rounded-2xl border-slate-200/90 flex flex-col justify-between transition-all duration-150 hover:border-[#087F5B]/60 hover:shadow-[0_6px_18px_rgba(6,61,44,0.06)]"
                >
                  <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                      {/* Header: Icon(s) + Name + Status + Location */}
                      <div className="space-y-2.5">
                        {areaCropSelection.visible.length > 1 ? (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <CropIconStack
                                items={areaVisual.items}
                                maxIcons={3}
                                size="sm"
                                fallback="trees"
                                muted={!isActive}
                                titleOverride={areaIconTitleOverride}
                              />
                              <Badge
                                variant={isActive ? 'success' : 'neutral'}
                                size="sm"
                                className="shrink-0"
                              >
                                {isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                              </Badge>
                            </div>
                            <div className="min-w-0">
                              <h2 className="font-heading font-bold text-base sm:text-[17px] text-[#063D2C] leading-snug break-words">
                                {area.name}
                              </h2>
                              {areaCropSummaryLabel && (
                                <p className="text-xs font-medium text-[#087F5B] truncate mt-0.5">
                                  {areaCropSummaryLabel}
                                </p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <CropIconStack
                                items={areaVisual.items}
                                maxIcons={3}
                                size="md"
                                fallback="trees"
                                muted={!isActive}
                                titleOverride={areaIconTitleOverride}
                              />
                              <div className="min-w-0 flex-1">
                                <h2 className="font-heading font-bold text-base sm:text-[17px] text-[#063D2C] leading-snug break-words min-w-0">
                                  {area.name}
                                </h2>
                                {areaCropSummaryLabel && (
                                  <p className="text-xs font-medium text-[#087F5B] truncate mt-0.5">
                                    {areaCropSummaryLabel}
                                  </p>
                                )}
                              </div>
                            </div>

                            <Badge
                              variant={isActive ? 'success' : 'neutral'}
                              size="sm"
                              className="shrink-0"
                            >
                              {isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                            </Badge>
                          </div>
                        )}

                        <p className="text-sm text-slate-600 flex items-start gap-1.5 leading-snug">
                          <MapPin
                            className="w-4 h-4 shrink-0 text-[#087F5B] mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="break-words">{formatAreaLocationLabel(area)}</span>
                        </p>
                      </div>

                      {/* Key Metrics Box: Area + Equivalent + GPS / Standard */}
                      <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#FAFAF7] border border-slate-200/80">
                        <div>
                          <div className="text-xs font-medium text-slate-500">Diện tích</div>
                          <div className="font-heading text-base sm:text-lg font-bold text-[#063D2C] mt-0.5 tabular-nums">
                            {formatAreaValueDisplay(area.area_value, area.area_unit)}
                          </div>
                          {secondaryArea && (
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              ≈ {secondaryArea}
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-medium text-slate-500">Định vị &amp; Chuẩn</div>
                          <div className="text-xs sm:text-sm font-semibold text-[#063D2C] mt-1">
                            {hasGps ? 'Đã gắn tọa độ GPS' : 'Chưa gắn GPS'}
                          </div>
                          {area.farming_standard && (
                            <div className="text-[11px] text-[#087F5B] font-medium mt-0.5 truncate">
                              {area.farming_standard}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Cảnh báo dữ liệu sai lệch (chỉ hiện khi có sự cố) */}
                      {(hasGpsMismatch || hasOversizedLegacyArea) && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900"
                        >
                          <AlertTriangle
                            className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div className="space-y-0.5 leading-snug">
                            {hasGpsMismatch && <p>Vị trí GPS chưa khớp địa phương đã chọn.</p>}
                            {hasOversizedLegacyArea && (
                              <p>Diện tích vượt mức 500 ha — cần kiểm tra lại.</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Hành động chính: Xem chi tiết, Sửa, Quản lý mùa vụ */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <Link
                        to={`/farmer/production-areas/${area.id}`}
                        className="inline-flex items-center justify-center gap-1 min-h-[42px] px-2.5 py-2 rounded-xl border border-[#B7DFC4] bg-[#E8F5EC] hover:bg-[#D7EEDF] text-[#063D2C] text-xs sm:text-sm font-semibold transition-colors duration-150"
                      >
                        <span>Chi tiết</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                      <Link
                        to={`/farmer/production-areas/${area.id}?edit=1`}
                        className="inline-flex items-center justify-center gap-1 min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors duration-150"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Sửa</span>
                      </Link>
                      <Link
                        to={`/farmer/seasons?areaId=${area.id}`}
                        className="inline-flex items-center justify-center gap-1 min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-[#F5FBF7] hover:border-[#087F5B]/50 text-[#063D2C] text-xs sm:text-sm font-semibold transition-colors duration-150"
                      >
                        <Calendar className="w-3.5 h-3.5 shrink-0 text-[#087F5B]" aria-hidden="true" />
                        <span>Mùa vụ</span>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              )
            })}

            {/* Add-new dashed card in Grid mode when on the last page */}
            {viewMode === 'grid' && safeCurrentPage === totalPages && !hasActiveFilter && (
              <Link
                to="/farmer/production-areas/new"
                className="group min-h-[240px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#087F5B] bg-white/60 hover:bg-[#E8F5EC]/40 p-6 flex flex-col items-center justify-center text-center gap-3 transition-all duration-150"
              >
                <span className="w-12 h-12 rounded-2xl bg-[#E8F5EC] group-hover:bg-[#087F5B] text-[#087F5B] group-hover:text-white flex items-center justify-center transition-colors duration-150">
                  <Plus className="w-6 h-6" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <div className="font-heading text-base font-bold text-[#063D2C]">
                    Thêm vùng trồng
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Quản lý thêm khu vườn mới.
                  </p>
                </div>
              </Link>
            )}
          </div>

          {totalPages > 1 && (
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-[var(--color-border-subtle)]">
              <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
                Hiển thị {(safeCurrentPage - 1) * CARDS_PER_PAGE + 1}–
                {Math.min(safeCurrentPage * CARDS_PER_PAGE, filteredAreas.length)} trên{' '}
                {filteredAreas.length} vùng trồng
              </p>
              <Pagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default ProductionAreaListPage
