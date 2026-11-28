import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Edit3,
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
import {
  formatAreaLocationLabel,
  formatAreaValueDisplay,
  isLegacyAreaOverLimit,
} from '../../features/farming/utils/productionAreaUtils'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { ProductionArea } from '../../types/productionArea'

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE'

const API_FETCH_PER_PAGE = 100
const API_MAX_PAGES = 10
const CARDS_PER_PAGE = 12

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

export function ProductionAreaListPage() {
  const [areas, setAreas] = useState<ProductionArea[]>([])
  const [totalExpectedCount, setTotalExpectedCount] = useState(0)
  const [isIncompleteDataset, setIsIncompleteDataset] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [currentPage, setCurrentPage] = useState(1)

  const requestSeqRef = useRef(0)

  const executeLoad = useCallback(async () => {
    const requestId = requestSeqRef.current + 1
    requestSeqRef.current = requestId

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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header tối giản */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            Vùng trồng của tôi
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            Quản lý các khu vườn đang canh tác
          </p>
        </div>

        <Link
          to="/farmer/production-areas/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary-hover)] text-white text-sm font-medium transition-colors shadow-[var(--shadow-subtle)] shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Thêm vùng trồng</span>
        </Link>
      </div>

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

      {/* Thanh công cụ tìm kiếm & lọc */}
      {!loading && !error && areas.length > 0 && (
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white p-3.5 rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] shadow-[var(--shadow-subtle)]">
          <div className="relative flex-1 min-w-0">
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Tìm theo tên vườn, xã/phường hoặc tỉnh/thành..."
              aria-label="Tìm kiếm vùng trồng"
              icon={<Search className="w-4 h-4" aria-hidden="true" />}
              className={searchQuery ? 'pr-9' : ''}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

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
                  className={`px-3.5 py-2 min-h-[40px] rounded-[var(--radius-md,8px)] text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 border-[var(--color-brand-primary)] text-[var(--color-brand-dark)] font-semibold'
                      : 'bg-white border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-slate-50'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div
          aria-label="Đang tải danh sách vùng trồng"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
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

      {/* Danh sách card tối giản */}
      {!loading && !error && paginatedAreas.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {paginatedAreas.map((area) => {
              const isActive = area.status === 'ACTIVE'
              const hasGpsMismatch = Boolean(area.gps_mismatch_warning)
              const hasOversizedLegacyArea = isLegacyAreaOverLimit(area.area_value, area.area_unit)
              const AreaIcon = isActive ? Sprout : Trees

              return (
                <Card
                  key={area.id}
                  data-testid={`production-area-card-${area.id}`}
                  className="flex flex-col justify-between transition-colors hover:border-emerald-300"
                >
                  <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-3.5">
                      {/* Dòng trên: Icon chung + Tên vườn + Trạng thái, Địa phương full chiều ngang */}
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div
                              className={`w-10 h-10 rounded-[var(--radius-md,8px)] flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-emerald-50 text-[var(--color-brand-primary)] border border-emerald-100'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              <AreaIcon className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <h2 className="font-heading font-semibold text-base text-[var(--color-text-primary)] leading-snug break-words min-w-0">
                              {area.name}
                            </h2>
                          </div>

                          <Badge
                            variant={isActive ? 'success' : 'neutral'}
                            size="sm"
                            className="shrink-0"
                          >
                            {isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                          </Badge>
                        </div>

                        <p className="text-sm text-[var(--color-text-muted)] flex items-start gap-1.5 leading-snug">
                          <MapPin
                            className="w-4 h-4 shrink-0 text-slate-400 mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="break-words">{formatAreaLocationLabel(area)}</span>
                        </p>
                      </div>

                      {/* Diện tích */}
                      <div className="flex items-center justify-between px-3 py-2 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)] text-sm">
                        <span className="text-[var(--color-text-muted)]">Diện tích</span>
                        <span className="font-semibold text-[var(--color-text-primary)]">
                          {formatAreaValueDisplay(area.area_value, area.area_unit)}
                        </span>
                      </div>

                      {/* Cảnh báo dữ liệu sai lệch (chỉ hiện khi có sự cố) */}
                      {(hasGpsMismatch || hasOversizedLegacyArea) && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 px-3 py-2 rounded-[var(--radius-md,8px)] bg-amber-50 border border-amber-200 text-xs text-amber-900"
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
                        className="inline-flex items-center justify-center gap-1 min-h-[40px] px-2.5 py-2 rounded-[var(--radius-md,8px)] border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 text-[var(--color-brand-dark)] text-xs sm:text-sm font-medium transition-colors"
                      >
                        <span>Xem</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                      <Link
                        to={`/farmer/production-areas/${area.id}?edit=1`}
                        className="inline-flex items-center justify-center gap-1 min-h-[40px] px-2.5 py-2 rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-white hover:bg-slate-50 text-[var(--color-text-secondary)] text-xs sm:text-sm font-medium transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Sửa</span>
                      </Link>
                      <Link
                        to={`/farmer/seasons?areaId=${area.id}`}
                        className="inline-flex items-center justify-center gap-1 min-h-[40px] px-2.5 py-2 rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-white hover:bg-slate-50 text-[var(--color-text-secondary)] text-xs sm:text-sm font-medium transition-colors"
                      >
                        <Calendar className="w-3.5 h-3.5 shrink-0 text-[var(--color-brand-primary)]" aria-hidden="true" />
                        <span>Mùa vụ</span>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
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
