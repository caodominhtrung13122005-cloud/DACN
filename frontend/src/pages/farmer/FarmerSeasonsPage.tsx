import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  ClipboardList,
  Edit3,
  Eye,
  Plus,
  RotateCw,
  Scale,
  ShieldCheck,
  Sprout,
  Trash2,
  Trees,
  TrendingUp,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
} from '../../components/ui'
import { PUBLIC_CATEGORIES } from '../../data/farming/publicDataset'
import {
  SEASON_STATUS_DISPLAY,
  formatViDate,
} from '../../features/farming/constants/farmerLabels'
import type {
  ApiCropSeason,
  ApiPaginationMeta,
  ApiPublicCrop,
  ApiSeasonYieldStatistics,
  CropSourceMode,
  SeasonStatus as ApiSeasonStatus,
} from '../../features/farming/types/apiContract'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { ProductionArea } from '../../types/productionArea'
import {
  formatNumericDraft,
  parseApiValidationError,
  validatePositiveQuantityKg,
} from '../../utils/apiError'

type SeasonFilterStatus = 'ALL' | ApiSeasonStatus

interface CategoryOption {
  key: string
  name: string
}

interface SeasonFormDraft {
  productionAreaId: string
  cropSourceMode: CropSourceMode
  cropId: string
  seasonName: string
  category: string
  cropName: string
  variety: string
  expectedYieldKg: string
  startDate: string
  expectedHarvestStart: string
  expectedHarvestEnd: string
  status: ApiSeasonStatus
  isStatsPublic: boolean
}

const FALLBACK_CATEGORIES: CategoryOption[] = PUBLIC_CATEGORIES.map((c) => ({
  key: c.key,
  name: c.name,
}))

const CATEGORY_ALIAS_LABELS: Record<string, string> = {
  FRUIT: 'Cây ăn trái',
  VEGETABLE: 'Rau màu',
  GRAIN: 'Cây lương thực',
  INDUSTRIAL: 'Cây công nghiệp',
  LEGUME: 'Cây họ đậu',
  FLOWER: 'Hoa và cây cảnh',
}

function formatKg(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'Chưa ước tính'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  return `${num.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg`
}

function validateSeasonDraft(draft: SeasonFormDraft): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!draft.productionAreaId) {
    errors.production_area_id = 'Vui lòng chọn vùng trồng.'
  }
  if (!draft.seasonName.trim()) {
    errors.season_name = 'Vui lòng nhập tên mùa vụ.'
  } else if (draft.seasonName.trim().length > 100) {
    errors.season_name = 'Tên mùa vụ tối đa 100 ký tự.'
  }

  if (draft.cropSourceMode === 'LIBRARY') {
    if (!draft.cropId) {
      errors.crop_id = 'Vui lòng chọn cây trồng từ danh mục hoặc nhập thủ công.'
    }
  } else {
    if (!draft.cropName.trim()) {
      errors.crop_name = 'Vui lòng nhập tên cây trồng.'
    } else if (draft.cropName.trim().length > 100) {
      errors.crop_name = 'Tên cây trồng tối đa 100 ký tự.'
    }
    if (!draft.category.trim()) {
      errors.category = 'Vui lòng chọn nhóm cây trồng.'
    }
  }

  if (!draft.variety.trim()) {
    errors.variety = 'Vui lòng nhập giống cây trồng.'
  } else if (draft.variety.trim().length > 100) {
    errors.variety = 'Tên giống cây tối đa 100 ký tự.'
  }

  const yieldCheck = validatePositiveQuantityKg(draft.expectedYieldKg, {
    required: false,
    fieldLabel: 'Sản lượng dự kiến',
  })
  if (!yieldCheck.valid && yieldCheck.error) {
    errors.expected_yield_kg = yieldCheck.error
  }

  if (!draft.startDate) {
    errors.start_date = 'Vui lòng chọn ngày bắt đầu vụ.'
  }
  if (!draft.expectedHarvestStart) {
    errors.expected_harvest_start = 'Vui lòng chọn ngày bắt đầu thu hoạch dự kiến.'
  }
  if (!draft.expectedHarvestEnd) {
    errors.expected_harvest_end = 'Vui lòng chọn ngày kết thúc thu hoạch dự kiến.'
  }

  if (draft.startDate && draft.expectedHarvestStart && draft.expectedHarvestStart < draft.startDate) {
    errors.expected_harvest_start =
      'Ngày bắt đầu thu hoạch phải từ ngày bắt đầu vụ trở về sau.'
  }
  if (
    draft.expectedHarvestStart &&
    draft.expectedHarvestEnd &&
    draft.expectedHarvestEnd < draft.expectedHarvestStart
  ) {
    errors.expected_harvest_end =
      'Ngày kết thúc thu hoạch phải từ ngày bắt đầu thu hoạch trở về sau.'
  }

  return errors
}

export function FarmerSeasonsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const initialAreaId = searchParams.get('areaId') || ''

  const [selectedAreaFilter, setSelectedAreaFilter] = useState<string>(initialAreaId)
  const [statusFilter, setStatusFilter] = useState<SeasonFilterStatus>('ALL')

  // Production areas & crop library data
  const [areas, setAreas] = useState<ProductionArea[]>([])
  const [loadingAreas, setLoadingAreas] = useState<boolean>(true)
  const [areaError, setAreaError] = useState<string | null>(null)

  const [categories, setCategories] = useState<CategoryOption[]>(FALLBACK_CATEGORIES)
  const [libraryCrops, setLibraryCrops] = useState<ApiPublicCrop[]>([])

  // Real crop seasons & separated yield statistics
  const [seasons, setSeasons] = useState<ApiCropSeason[]>([])
  const [seasonsPage, setSeasonsPage] = useState<number>(1)
  const [seasonsMeta, setSeasonsMeta] = useState<ApiPaginationMeta | null>(null)
  const [yieldStats, setYieldStats] = useState<ApiSeasonYieldStatistics | null>(null)
  const [loadingSeasons, setLoadingSeasons] = useState<boolean>(true)
  const [seasonsError, setSeasonsError] = useState<string | null>(null)
  const [pageBanner, setPageBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(
    null,
  )

  // Detail modal
  const [viewingSeason, setViewingSeason] = useState<ApiCropSeason | null>(null)

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState<boolean>(false)
  const [editingSeason, setEditingSeason] = useState<ApiCropSeason | null>(null)
  const [formDraft, setFormDraft] = useState<SeasonFormDraft>({
    productionAreaId: initialAreaId,
    cropSourceMode: 'CUSTOM',
    cropId: '',
    seasonName: '',
    category: FALLBACK_CATEGORIES[0]?.key || 'fruit',
    cropName: '',
    variety: '',
    expectedYieldKg: '',
    startDate: '',
    expectedHarvestStart: '',
    expectedHarvestEnd: '',
    status: 'PLANNING',
    isStatsPublic: false,
  })
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null)
  const [submittingForm, setSubmittingForm] = useState<boolean>(false)

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<ApiCropSeason | null>(null)
  const [deleting, setDeleting] = useState<boolean>(false)

  const activeAreas = useMemo(() => areas.filter((a) => a.status !== 'INACTIVE'), [areas])

  const selectableModalAreas = useMemo(() => {
    if (!editingSeason) return activeAreas
    const currentArea = areas.find((a) => a.id === editingSeason.production_area_id)
    if (currentArea && !activeAreas.some((a) => a.id === currentArea.id)) {
      return [...activeAreas, currentArea]
    }
    return activeAreas
  }, [activeAreas, areas, editingSeason])

  const fetchAreasAndLibrary = useCallback(async () => {
    try {
      setLoadingAreas(true)
      setAreaError(null)

      const [areasRes, catsRes, cropsRes] = await Promise.all([
        productionAreaService.getProductionAreas(1, 100),
        cropSeasonService.getLibraryCategories().catch(() => []),
        cropSeasonService.getPublishedLibraryCrops(50).catch(() => []),
      ])

      const loadedAreas = areasRes.data || []
      setAreas(loadedAreas)

      if (catsRes.length > 0) {
        setCategories(catsRes.map((c) => ({ key: c.key, name: c.name })))
      }
      setLibraryCrops(cropsRes)
    } catch {
      setAreaError('Không thể tải danh sách vùng trồng. Vui lòng thử lại.')
    } finally {
      setLoadingAreas(false)
    }
  }, [])

  const fetchSeasons = useCallback(async () => {
    try {
      setLoadingSeasons(true)
      setSeasonsError(null)
      const res = await cropSeasonService.getSeasons({
        production_area_id: selectedAreaFilter || undefined,
        status: statusFilter,
        page: seasonsPage,
        per_page: 20,
      })
      setSeasons(res.data || [])
      setSeasonsMeta(res.meta ?? null)
      setYieldStats(res.yield_statistics || null)
    } catch {
      setSeasonsError('Không thể tải danh sách mùa vụ. Vui lòng thử lại.')
    } finally {
      setLoadingSeasons(false)
    }
  }, [selectedAreaFilter, statusFilter, seasonsPage])

  useEffect(() => {
    void Promise.resolve().then(() => fetchAreasAndLibrary())
  }, [fetchAreasAndLibrary])

  useEffect(() => {
    void Promise.resolve().then(() => fetchSeasons())
  }, [fetchSeasons])

  const openCreateModal = useCallback(
    (preferredAreaId?: string) => {
      const targetArea =
        activeAreas.find((a) => String(a.id) === (preferredAreaId || selectedAreaFilter)) ??
        activeAreas[0]

      setEditingSeason(null)
      setFormDraft({
        productionAreaId: targetArea ? String(targetArea.id) : '',
        cropSourceMode: 'CUSTOM',
        cropId: '',
        seasonName: '',
        category: categories[0]?.key || 'fruit',
        cropName: '',
        variety: '',
        expectedYieldKg: '',
        startDate: '',
        expectedHarvestStart: '',
        expectedHarvestEnd: '',
        status: 'PLANNING',
        isStatsPublic: false,
      })
      setFormErrors({})
      setFormSubmitError(null)
      setFormOpen(true)
    },
    [activeAreas, categories, selectedAreaFilter],
  )

  // Preserve ?tab=create deep link (e.g. from Overview or Empty States)
  useEffect(() => {
    if (urlTab !== 'create' || loadingAreas) return
    void Promise.resolve().then(() => {
      if (areas.length > 0) {
        openCreateModal(selectedAreaFilter || undefined)
      }
      const next = new URLSearchParams(searchParams)
      next.delete('tab')
      setSearchParams(next, { replace: true })
    })
  }, [urlTab, loadingAreas, areas.length, openCreateModal, selectedAreaFilter, searchParams, setSearchParams])

  const openEditModal = (season: ApiCropSeason) => {
    setEditingSeason(season)
    setFormDraft({
      productionAreaId: String(season.production_area_id),
      cropSourceMode:
        season.crop_id !== null && libraryCrops.some((c) => c.id === season.crop_id)
          ? 'LIBRARY'
          : 'CUSTOM',
      cropId: season.crop_id !== null ? String(season.crop_id) : '',
      seasonName: season.season_name,
      category: season.category,
      cropName: season.crop_name,
      variety: season.variety,
      expectedYieldKg: formatNumericDraft(season.expected_yield_kg),
      startDate: season.start_date,
      expectedHarvestStart: season.expected_harvest_start,
      expectedHarvestEnd: season.expected_harvest_end,
      status: season.status,
      isStatsPublic: Boolean(season.is_stats_public),
    })
    setFormErrors({})
    setFormSubmitError(null)
    setFormOpen(true)
  }

  const handleAreaFilterChange = (nextAreaId: string) => {
    setSelectedAreaFilter(nextAreaId)
    setSeasonsPage(1)
    const next = new URLSearchParams(searchParams)
    if (nextAreaId) next.set('areaId', nextAreaId)
    else next.delete('areaId')
    setSearchParams(next, { replace: true })
  }

  const handleResetFilters = () => {
    setStatusFilter('ALL')
    setSeasonsPage(1)
    handleAreaFilterChange('')
  }

  const handleCropSourceModeChange = (mode: CropSourceMode) => {
    if (mode === 'LIBRARY' && libraryCrops.length > 0) {
      const firstCrop = libraryCrops[0]
      setFormDraft((prev) => ({
        ...prev,
        cropSourceMode: 'LIBRARY',
        cropId: String(firstCrop.id),
        cropName: firstCrop.common_name,
        category: firstCrop.category?.key || prev.category,
      }))
    } else {
      setFormDraft((prev) => ({
        ...prev,
        cropSourceMode: 'CUSTOM',
        cropId: '',
      }))
    }
    setFormErrors((prev) => ({ ...prev, crop_id: '', crop_name: '', category: '' }))
  }

  const handleLibraryCropSelect = (cropIdStr: string) => {
    const found = libraryCrops.find((c) => String(c.id) === cropIdStr)
    setFormDraft((prev) => ({
      ...prev,
      cropId: cropIdStr,
      cropName: found ? found.common_name : prev.cropName,
      category: found?.category?.key || prev.category,
    }))
    setFormErrors((prev) => ({ ...prev, crop_id: '', crop_name: '', category: '' }))
  }

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submittingForm) return

    setFormSubmitError(null)
    const errors = validateSeasonDraft(formDraft)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) {
      setFormSubmitError('Vui lòng kiểm tra lại các thông tin còn thiếu hoặc chưa hợp lệ.')
      return
    }

    const yieldCheck = validatePositiveQuantityKg(formDraft.expectedYieldKg, {
      required: false,
      fieldLabel: 'Sản lượng dự kiến',
    })

    const payload = {
      production_area_id: Number(formDraft.productionAreaId),
      crop_id:
        formDraft.cropSourceMode === 'LIBRARY' && formDraft.cropId
          ? Number(formDraft.cropId)
          : null,
      season_name: formDraft.seasonName.trim(),
      crop_name: formDraft.cropName.trim(),
      variety: formDraft.variety.trim(),
      category: formDraft.category.trim(),
      expected_yield_kg: yieldCheck.normalized,
      start_date: formDraft.startDate,
      expected_harvest_start: formDraft.expectedHarvestStart,
      expected_harvest_end: formDraft.expectedHarvestEnd,
      status: formDraft.status,
      is_stats_public: formDraft.isStatsPublic,
    }

    try {
      setSubmittingForm(true)
      if (editingSeason) {
        const updated = await cropSeasonService.updateSeason(editingSeason.id, payload)
        setPageBanner({
          variant: 'success',
          text: `Đã cập nhật mùa vụ "${updated.season_name}".`,
        })
      } else {
        const created = await cropSeasonService.createSeason(payload)
        setPageBanner({
          variant: 'success',
          text: `Đã thêm mùa vụ "${created.season_name}".`,
        })
      }

      setFormOpen(false)
      setEditingSeason(null)
      await fetchSeasons()
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể lưu mùa vụ. Vui lòng kiểm tra lại thông tin.',
      )
      setFormErrors(parsed.fieldErrors)
      setFormSubmitError(parsed.message)
    } finally {
      setSubmittingForm(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return
    try {
      setDeleting(true)
      await cropSeasonService.deleteSeason(deleteTarget.id)
      setPageBanner({
        variant: 'success',
        text: `Đã xóa mùa vụ "${deleteTarget.season_name}".`,
      })
      setDeleteTarget(null)
      await fetchSeasons()
    } catch (err) {
      setPageBanner({
        variant: 'error',
        text: parseApiValidationError(err, 'Không thể xóa mùa vụ này.').message,
      })
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const resolveCategoryLabel = (key: string): string => {
    const matched = categories.find((c) => c.key.toLowerCase() === key.toLowerCase())
    if (matched) return matched.name
    return CATEGORY_ALIAS_LABELS[key.toUpperCase()] ?? key
  }

  const hasActiveFilters = Boolean(selectedAreaFilter || statusFilter !== 'ALL')
  const showFilters = !loadingAreas && (areas.length > 0 && (seasons.length > 0 || hasActiveFilters))

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            Mùa vụ canh tác
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            Theo dõi lịch canh tác, sản lượng dự kiến, ghi nhật ký và đăng nguồn cung theo từng vụ.
          </p>
        </div>

        {!loadingAreas && areas.length > 0 && (
          <Button
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => openCreateModal()}
            className="shrink-0"
          >
            Thêm mùa vụ
          </Button>
        )}
      </div>

      {/* Feedback Banner */}
      {pageBanner && (
        <Alert variant={pageBanner.variant}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span>{pageBanner.text}</span>
            <button
              type="button"
              onClick={() => setPageBanner(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}

      {(areaError || seasonsError) && (
        <Alert variant="error" title="Không tải được dữ liệu mùa vụ">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <span>{seasonsError || areaError}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void fetchAreasAndLibrary()
                void fetchSeasons()
              }}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Compact Filter Bar (hidden for new farmers with 0 seasons) */}
      {showFilters && (
        <div className="rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white p-4 flex flex-col md:flex-row md:items-end gap-3 shadow-[var(--shadow-subtle)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <Select
              label="Vùng trồng"
              value={selectedAreaFilter}
              onChange={(e) => handleAreaFilterChange(e.target.value)}
              disabled={loadingAreas}
            >
              <option value="">Tất cả vùng trồng</option>
              {areas.map((area) => (
                <option key={area.id} value={String(area.id)}>
                  {area.name} ({area.area_value} {area.area_unit})
                </option>
              ))}
            </Select>

            <Select
              label="Trạng thái mùa vụ"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as SeasonFilterStatus)
                setSeasonsPage(1)
              }}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="PLANNING">Lên kế hoạch</option>
              <option value="ACTIVE">Đang canh tác</option>
              <option value="HARVESTING">Đang thu hoạch</option>
              <option value="COMPLETED">Đã hoàn thành</option>
              <option value="CANCELLED">Đã hủy</option>
            </Select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                Xóa bộ lọc
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void fetchAreasAndLibrary()
                void fetchSeasons()
              }}
              disabled={loadingAreas || loadingSeasons}
              icon={
                <RotateCw
                  className={`w-3.5 h-3.5 ${loadingAreas || loadingSeasons ? 'animate-spin' : ''}`}
                />
              }
            >
              Tải lại
            </Button>
          </div>
        </div>
      )}

      {/* Separated Yield Summary (plain Vietnamese, never summed together, only when seasons exist) */}
      {!loadingSeasons && !seasonsError && seasons.length > 0 && yieldStats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white p-4 flex items-center justify-between gap-4 shadow-[var(--shadow-subtle)]">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                Tổng sản lượng dự kiến cả vụ
              </div>
              <div className="font-heading text-xl font-bold text-[var(--color-text-primary)]">
                {formatKg(yieldStats.season_expected_yield_total_kg)}
              </div>
              <div className="text-xs text-[var(--color-text-muted)]">
                Ước tính trên {yieldStats.seasons_with_expected_yield_count} mùa vụ (không tính vụ đã hủy)
              </div>
            </div>
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>

          <div className="rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white p-4 flex items-center justify-between gap-4 shadow-[var(--shadow-subtle)]">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                Khối lượng đã đăng nguồn cung
              </div>
              <div className="font-heading text-xl font-bold text-[var(--color-text-primary)]">
                {formatKg(yieldStats.listed_harvest_quantity_total_kg)}
              </div>
              <div className="text-xs text-[var(--color-text-muted)]">
                Từ {yieldStats.active_harvest_listings_count} tin đang mở — theo dõi riêng, không cộng gộp với ước tính cả vụ
              </div>
            </div>
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-sky-50 border border-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
        </div>
      )}

      {/* Loading / Smart Empty States / Season List */}
      {loadingSeasons || loadingAreas ? (
        <div className="space-y-3" aria-label="Đang tải danh sách mùa vụ">
          <Skeleton variant="rectangular" height={132} />
          <Skeleton variant="rectangular" height={132} />
        </div>
      ) : !seasonsError && areas.length === 0 ? (
        <EmptyState
          icon={<Trees className="w-7 h-7 text-[var(--color-brand-primary)]" aria-hidden="true" />}
          title="Chưa có vùng trồng để tạo mùa vụ"
          description="Mỗi mùa vụ gắn với một khu vườn cụ thể. Hãy thêm vùng trồng đầu tiên trước khi lập mùa vụ."
          action={
            <Link to="/farmer/production-areas/new">
              <Button variant="primary" size="md" icon={<Plus className="w-4 h-4" />}>
                Thêm vùng trồng đầu tiên
              </Button>
            </Link>
          }
        />
      ) : !seasonsError && seasons.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-7 h-7 text-[var(--color-brand-primary)]" aria-hidden="true" />}
          title={
            hasActiveFilters
              ? 'Không có mùa vụ phù hợp bộ lọc'
              : 'Bạn chưa có mùa vụ canh tác nào'
          }
          description={
            hasActiveFilters
              ? 'Thử chọn vùng trồng hoặc trạng thái khác.'
              : 'Tạo mùa vụ đầu tiên để theo dõi thời gian thu hoạch, ghi nhật ký chăm sóc và đăng nguồn cung.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                Xóa bộ lọc
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="w-4 h-4" />}
                onClick={() => openCreateModal()}
              >
                Tạo mùa vụ
              </Button>
            )
          }
        />
      ) : !seasonsError ? (
        <div className="rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white divide-y divide-[var(--color-border-subtle)] overflow-hidden shadow-[var(--shadow-subtle)]">
          {seasons.map((season) => {
            const statusMeta = SEASON_STATUS_DISPLAY[season.status]
            const listingsCount = season.harvest_output_summary?.active_listings_count ?? 0
            const totalListingsCount = season.harvest_output_summary?.total_listings_count ?? listingsCount
            const listedQty = season.harvest_output_summary?.listings_expected_quantity_kg ?? '0'
            const canLog = season.status !== 'CANCELLED'
            const canPublishSupply =
              season.status !== 'CANCELLED' &&
              season.status !== 'COMPLETED' &&
              season.production_area?.status !== 'INACTIVE'

            return (
              <div key={season.id} className="p-4 sm:p-5 space-y-3.5 hover:bg-slate-50/40 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-heading text-base font-bold text-[var(--color-text-primary)]">
                        {season.season_name}
                      </h2>
                      <Badge variant={statusMeta.variant} size="sm">
                        {statusMeta.label}
                      </Badge>
                      <Badge variant={season.is_stats_public ? 'success' : 'neutral'} size="sm">
                        {season.is_stats_public ? 'Chia sẻ thống kê' : 'Thống kê riêng tư'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--color-text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Sprout className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0" aria-hidden="true" />
                        <span>
                          <strong>{season.crop_name}</strong> — Giống {season.variety} (
                          {resolveCategoryLabel(season.category)})
                        </span>
                      </span>

                      {season.production_area && (
                        <Link
                          to={`/farmer/production-areas/${season.production_area.id}`}
                          className="inline-flex items-center gap-1 text-[var(--color-brand-primary)] hover:underline font-medium"
                        >
                          <Trees className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {season.production_area.name} ({season.production_area.area_value}{' '}
                            {season.production_area.area_unit})
                          </span>
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canPublishSupply && (
                      <Link to={`/farmer/output-support?tab=create&season_id=${season.id}`}>
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<TrendingUp className="w-3.5 h-3.5" />}
                        >
                          Đăng nguồn cung
                        </Button>
                      </Link>
                    )}

                    {canLog && (
                      <Link to={`/farmer/logs?season_id=${season.id}`}>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<ClipboardList className="w-3.5 h-3.5" />}
                        >
                          Ghi nhật ký
                        </Button>
                      </Link>
                    )}

                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => setViewingSeason(season)}
                    >
                      Chi tiết
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                      onClick={() => openEditModal(season)}
                    >
                      Sửa
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 className="w-3.5 h-3.5 text-red-600" />}
                      disabled={totalListingsCount > 0}
                      title={
                        totalListingsCount > 0
                          ? 'Không thể xóa mùa vụ đã phát sinh tin nguồn cung liên kết (bao gồm cả tin đã hủy)'
                          : 'Xóa mùa vụ'
                      }
                      onClick={() => setDeleteTarget(season)}
                      className="text-red-700 hover:bg-red-50 disabled:text-slate-400"
                    >
                      Xóa
                    </Button>
                  </div>
                </div>

                {/* Key Info Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-slate-100 p-3 text-xs">
                  <div>
                    <span className="text-[var(--color-text-muted)] block">Thời gian mùa vụ</span>
                    <strong className="text-[var(--color-text-primary)] font-semibold">
                      Bắt đầu: {formatViDate(season.start_date)}
                    </strong>
                    <span className="block text-[var(--color-text-muted)] mt-0.5">
                      Thu hoạch dự kiến: {formatViDate(season.expected_harvest_start)} –{' '}
                      {formatViDate(season.expected_harvest_end)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[var(--color-text-muted)] block">
                      Sản lượng dự kiến cả vụ
                    </span>
                    <strong className="text-sm text-[var(--color-text-primary)]">
                      {formatKg(season.expected_yield_kg)}
                    </strong>
                  </div>

                  <div>
                    <span className="text-[var(--color-text-muted)] block">
                      Nguồn cung đã đăng
                    </span>
                    <strong className="text-sm text-[var(--color-text-primary)]">
                      {listingsCount > 0 ? `${formatKg(listedQty)} (${listingsCount} tin)` : 'Chưa đăng tin'}
                    </strong>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : null}

      {!loadingSeasons && !seasonsError && seasonsMeta && seasonsMeta.last_page > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white px-4 py-3 text-xs text-[var(--color-text-muted)] shadow-[var(--shadow-subtle)]">
          <span>
            Trang <strong>{seasonsMeta.current_page}</strong> / {seasonsMeta.last_page} (Tổng{' '}
            {seasonsMeta.total} mùa vụ)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={seasonsMeta.current_page <= 1}
              onClick={() => setSeasonsPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={seasonsMeta.current_page >= seasonsMeta.last_page}
              onClick={() => setSeasonsPage((p) => p + 1)}
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}

      {/* Season Detail Modal */}
      <Modal
        isOpen={Boolean(viewingSeason)}
        onClose={() => setViewingSeason(null)}
        title={viewingSeason?.season_name}
        size="md"
      >
        {viewingSeason && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={SEASON_STATUS_DISPLAY[viewingSeason.status].variant} size="sm">
                {SEASON_STATUS_DISPLAY[viewingSeason.status].label}
              </Badge>
              <Badge variant={viewingSeason.is_stats_public ? 'success' : 'neutral'} size="sm">
                {viewingSeason.is_stats_public ? 'Chia sẻ thống kê công khai' : 'Thống kê riêng tư'}
              </Badge>
              <span className="text-xs text-[var(--color-text-muted)]">
                {resolveCategoryLabel(viewingSeason.category)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-slate-200 p-3.5 text-xs">
              <div>
                <span className="text-[var(--color-text-muted)] block">Cây trồng &amp; giống</span>
                <strong className="text-[var(--color-text-primary)]">
                  {viewingSeason.crop_name} — {viewingSeason.variety}
                </strong>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Vùng trồng</span>
                <strong className="text-[var(--color-text-primary)]">
                  {viewingSeason.production_area?.name || 'Chưa cập nhật'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Ngày bắt đầu</span>
                <strong className="text-[var(--color-text-primary)]">
                  {formatViDate(viewingSeason.start_date)}
                </strong>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">
                  Thu hoạch dự kiến
                </span>
                <strong className="text-[var(--color-text-primary)]">
                  {formatViDate(viewingSeason.expected_harvest_start)} –{' '}
                  {formatViDate(viewingSeason.expected_harvest_end)}
                </strong>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">
                  Sản lượng dự kiến cả vụ
                </span>
                <strong className="text-[var(--color-text-primary)]">
                  {formatKg(viewingSeason.expected_yield_kg)}
                </strong>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Nguồn cung đã đăng</span>
                <strong className="text-[var(--color-text-primary)]">
                  {(viewingSeason.harvest_output_summary?.active_listings_count ?? 0) > 0
                    ? `${formatKg(viewingSeason.harvest_output_summary?.listings_expected_quantity_kg)} (${viewingSeason.harvest_output_summary?.active_listings_count} tin)`
                    : 'Chưa đăng tin'}
                </strong>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--color-border-subtle)] flex flex-wrap justify-end gap-2">
              {viewingSeason.status !== 'CANCELLED' && (
                <Link to={`/farmer/logs?season_id=${viewingSeason.id}`}>
                  <Button variant="secondary" size="sm" icon={<ClipboardList className="w-3.5 h-3.5" />}>
                    Ghi nhật ký
                  </Button>
                </Link>
              )}
              {viewingSeason.status !== 'CANCELLED' &&
                viewingSeason.status !== 'COMPLETED' &&
                viewingSeason.production_area?.status !== 'INACTIVE' && (
                  <Link to={`/farmer/output-support?tab=create&season_id=${viewingSeason.id}`}>
                    <Button variant="primary" size="sm" icon={<TrendingUp className="w-3.5 h-3.5" />}>
                      Đăng nguồn cung
                    </Button>
                  </Link>
                )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Season Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => !submittingForm && setFormOpen(false)}
        title={editingSeason ? 'Cập nhật mùa vụ' : 'Thêm mùa vụ mới'}
        size="lg"
      >
        <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
          {formSubmitError && (
            <Alert variant="error">
              <span className="text-xs">{formSubmitError}</span>
            </Alert>
          )}

          {!editingSeason && activeAreas.length === 0 && (
            <Alert variant="warning" title="Chưa có vùng trồng đang hoạt động">
              <span className="text-xs">
                Tất cả vùng trồng hiện ở trạng thái Tạm ngưng. Hãy kích hoạt lại vùng trồng trước
                khi tạo mùa vụ mới.
              </span>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="season-production-area-select"
              label="Vùng trồng"
              required
              value={formDraft.productionAreaId}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, productionAreaId: e.target.value }))
                setFormErrors((prev) => ({ ...prev, production_area_id: '' }))
              }}
              error={formErrors.production_area_id}
              disabled={submittingForm || (!editingSeason && activeAreas.length === 0)}
            >
              <option value="">Chọn vùng trồng đang hoạt động</option>
              {selectableModalAreas.map((area) => (
                <option key={area.id} value={String(area.id)}>
                  {area.name} ({area.area_value} {area.area_unit})
                  {area.status === 'INACTIVE' ? ' — Tạm ngưng' : ''}
                </option>
              ))}
            </Select>

            <Input
              id="season-name-input"
              label="Tên mùa vụ"
              required
              maxLength={100}
              placeholder="Ví dụ: Vụ Xoài Xuân 2027"
              value={formDraft.seasonName}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, seasonName: e.target.value }))
                setFormErrors((prev) => ({ ...prev, season_name: '' }))
              }}
              error={formErrors.season_name}
              disabled={submittingForm}
            />
          </div>

          {libraryCrops.length > 0 && (
            <div className="space-y-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submittingForm}
                  onClick={() => handleCropSourceModeChange('LIBRARY')}
                  className={`px-3 py-1.5 rounded-[var(--radius-md,8px)] text-xs font-medium border transition-colors cursor-pointer ${
                    formDraft.cropSourceMode === 'LIBRARY'
                      ? 'bg-emerald-50 border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  Chọn từ danh mục cây trồng
                </button>
                <button
                  type="button"
                  disabled={submittingForm}
                  onClick={() => handleCropSourceModeChange('CUSTOM')}
                  className={`px-3 py-1.5 rounded-[var(--radius-md,8px)] text-xs font-medium border transition-colors cursor-pointer ${
                    formDraft.cropSourceMode === 'CUSTOM'
                      ? 'bg-emerald-50 border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  Tự nhập cây trồng
                </button>
              </div>

              {formDraft.cropSourceMode === 'LIBRARY' && (
                <Select
                  label="Cây trồng trong danh mục"
                  required
                  value={formDraft.cropId}
                  onChange={(e) => handleLibraryCropSelect(e.target.value)}
                  error={formErrors.crop_id}
                  disabled={submittingForm}
                >
                  <option value="">Chọn cây trồng</option>
                  {libraryCrops.map((crop) => (
                    <option key={crop.id} value={String(crop.id)}>
                      {crop.common_name}
                      {crop.category?.name ? ` (${crop.category.name})` : ''}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Nhóm cây trồng"
              required={formDraft.cropSourceMode === 'CUSTOM'}
              value={formDraft.category}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, category: e.target.value }))
                setFormErrors((prev) => ({ ...prev, category: '' }))
              }}
              error={formErrors.category}
              disabled={submittingForm}
            >
              {categories.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.name}
                </option>
              ))}
              {formDraft.category && !categories.some((c) => c.key === formDraft.category) && (
                <option value={formDraft.category}>
                  {resolveCategoryLabel(formDraft.category)}
                </option>
              )}
            </Select>

            <Input
              label="Tên cây trồng"
              required
              maxLength={100}
              placeholder="Ví dụ: Xoài, Sầu riêng..."
              value={formDraft.cropName}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, cropName: e.target.value }))
                setFormErrors((prev) => ({ ...prev, crop_name: '' }))
              }}
              error={formErrors.crop_name}
              disabled={submittingForm || formDraft.cropSourceMode === 'LIBRARY'}
            />

            <Input
              label="Giống cây trồng"
              required
              maxLength={100}
              placeholder="Ví dụ: Cát Chu, Ri6..."
              value={formDraft.variety}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, variety: e.target.value }))
                setFormErrors((prev) => ({ ...prev, variety: '' }))
              }}
              error={formErrors.variety}
              disabled={submittingForm}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Ngày bắt đầu vụ"
              type="date"
              required
              value={formDraft.startDate}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, startDate: e.target.value }))
                setFormErrors((prev) => ({ ...prev, start_date: '' }))
              }}
              error={formErrors.start_date}
              disabled={submittingForm}
            />

            <Input
              label="Thu hoạch dự kiến từ"
              type="date"
              required
              value={formDraft.expectedHarvestStart}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, expectedHarvestStart: e.target.value }))
                setFormErrors((prev) => ({ ...prev, expected_harvest_start: '' }))
              }}
              error={formErrors.expected_harvest_start}
              disabled={submittingForm}
            />

            <Input
              label="Thu hoạch dự kiến đến"
              type="date"
              required
              value={formDraft.expectedHarvestEnd}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, expectedHarvestEnd: e.target.value }))
                setFormErrors((prev) => ({ ...prev, expected_harvest_end: '' }))
              }}
              error={formErrors.expected_harvest_end}
              disabled={submittingForm}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="season-expected-yield-input"
              label="Sản lượng dự kiến cả vụ (kg)"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="Ví dụ: 5000 hoặc 5000.5 (không bắt buộc)"
              value={formDraft.expectedYieldKg}
              onChange={(e) => {
                setFormDraft((prev) => ({ ...prev, expectedYieldKg: e.target.value }))
                setFormErrors((prev) => ({ ...prev, expected_yield_kg: '' }))
              }}
              error={formErrors.expected_yield_kg}
              helperText="Ước tính cho cả mùa vụ, tách biệt với từng đợt đăng nguồn cung."
              disabled={submittingForm}
            />

            <Select
              label="Trạng thái mùa vụ"
              value={formDraft.status}
              onChange={(e) =>
                setFormDraft((prev) => ({
                  ...prev,
                  status: e.target.value as ApiSeasonStatus,
                }))
              }
              disabled={submittingForm}
            >
              <option value="PLANNING">Lên kế hoạch</option>
              <option value="ACTIVE">Đang canh tác</option>
              <option value="HARVESTING">Đang thu hoạch</option>
              {editingSeason && <option value="COMPLETED">Đã hoàn thành</option>}
              {editingSeason && <option value="CANCELLED">Đã hủy</option>}
            </Select>
          </div>

          {/* Quyền chia sẻ thống kê công khai của mùa vụ (mặc định TẮT) */}
          <div className="rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
                <ShieldCheck
                  className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
                  aria-hidden="true"
                />
                <span>Quyền chia sẻ thống kê công khai của mùa vụ</span>
              </div>
              <Badge variant={formDraft.isStatsPublic ? 'success' : 'neutral'} size="sm">
                {formDraft.isStatsPublic ? 'Đồng ý chia sẻ' : 'Đang riêng tư'}
              </Badge>
            </div>
            <label
              htmlFor="season-is-stats-public"
              className="flex items-start gap-2.5 cursor-pointer select-none text-xs leading-relaxed"
            >
              <input
                id="season-is-stats-public"
                type="checkbox"
                checked={formDraft.isStatsPublic}
                onChange={(e) =>
                  setFormDraft((prev) => ({ ...prev, isStatsPublic: e.target.checked }))
                }
                disabled={submittingForm}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--color-brand-primary)] focus:ring-[var(--color-brand-primary)]"
              />
              <span className="space-y-1">
                <span className="block font-medium text-[var(--color-text-primary)]">
                  Cho phép đóng góp mùa vụ này vào thống kê công khai cấp tỉnh/thành
                </span>
                <span className="block text-[var(--color-text-muted)]">
                  Mặc định <strong>tắt (riêng tư)</strong>. Khi bật đồng ý, mùa vụ này mới được cộng
                  gộp vào <strong>thống kê mùa vụ cấp tỉnh/thành</strong> trên Bản đồ nông nghiệp
                  (không lộ tên vườn, SĐT hay GPS). Việc công bố tin nguồn cung lên bản đồ được chọn
                  riêng trên từng tin nguồn cung và không ảnh hưởng đến việc thương nhân xem tin đã
                  duyệt trong Cổng Thương nhân.
                </span>
              </span>
            </label>
          </div>

          <div className="pt-3 border-t border-[var(--color-border-subtle)] flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={submittingForm}
              onClick={() => setFormOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submittingForm}
              disabled={submittingForm}
            >
              {editingSeason ? 'Lưu thay đổi' : 'Lưu mùa vụ'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Xóa mùa vụ"
        size="sm"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 text-sm text-[var(--color-text-secondary)]">
              <AlertTriangle
                className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                Bạn có chắc muốn xóa mùa vụ <strong>“{deleteTarget.season_name}”</strong>? Toàn bộ
                nhật ký gắn với mùa vụ này cũng sẽ bị xóa và không thể khôi phục.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                loading={deleting}
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                Xác nhận xóa
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default FarmerSeasonsPage
