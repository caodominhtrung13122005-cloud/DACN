import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  ClipboardList,
  Edit3,
  MoreHorizontal,
  Plus,
  RotateCw,
  Scale,
  ShieldCheck,
  Sparkles,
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
import { CropIconBadge } from '../../features/farming/components/CropIconVisual'
import {
  SEASON_STATUS_DISPLAY,
  formatViDate,
} from '../../features/farming/constants/farmerLabels'
import { resolveCropIconVisual } from '../../features/farming/utils/cropIconResolver'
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
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'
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

function parsePositiveNum(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

function resolveSeasonCropSlug(season: ApiCropSeason): string | null {
  const resolved = resolveCropIconVisual({
    slug: season.crop?.slug ?? null,
    name: season.crop?.common_name || season.crop_name || season.season_name,
    category: season.category,
  })
  return resolved.matchKind === 'catalog' ? resolved.iconSlug : null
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
  const { openChatWithPrompt } = useMekaAiChat()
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

  // Secondary menu (Sửa / Xóa) per season card
  const [openMenuSeasonId, setOpenMenuSeasonId] = useState<number | null>(null)
  const menuContainerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (openMenuSeasonId === null) return
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuSeasonId(null)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuSeasonId(null)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [openMenuSeasonId])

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

  // Prefill create-season modal when navigated from Công cụ nông vụ (/farming-tools)
  useEffect(() => {
    if (searchParams.get('prefill_source') !== 'farming-tools' || loadingAreas) return
    void Promise.resolve().then(() => {
      const requestedAreaId = searchParams.get('area_id') || ''
      const requestedCropId = searchParams.get('crop_id') || ''
      const requestedCropName = searchParams.get('crop_name') || ''
      const requestedStart = searchParams.get('start_date') || ''
      const requestedHarvestStart = searchParams.get('harvest_start') || ''
      const requestedHarvestEnd = searchParams.get('harvest_end') || ''

      const targetArea =
        activeAreas.find((a) => String(a.id) === requestedAreaId) ?? activeAreas[0]
      const matchedLibCrop = libraryCrops.find((c) => String(c.id) === requestedCropId)

      setEditingSeason(null)
      setFormDraft({
        productionAreaId: targetArea ? String(targetArea.id) : '',
        cropSourceMode: matchedLibCrop ? 'LIBRARY' : 'CUSTOM',
        cropId: matchedLibCrop ? String(matchedLibCrop.id) : '',
        seasonName: requestedCropName ? `Vụ ${requestedCropName}` : '',
        category: matchedLibCrop?.category?.key || categories[0]?.key || 'fruit',
        cropName: matchedLibCrop ? matchedLibCrop.common_name : requestedCropName,
        variety: '',
        expectedYieldKg: '',
        startDate: requestedStart,
        expectedHarvestStart: requestedHarvestStart,
        expectedHarvestEnd: requestedHarvestEnd,
        status: 'PLANNING',
        isStatsPublic: false,
      })
      setFormErrors({})
      setFormSubmitError(null)
      setFormOpen(true)

      const next = new URLSearchParams(searchParams)
      next.delete('prefill_source')
      next.delete('area_id')
      next.delete('crop_id')
      next.delete('crop_name')
      next.delete('start_date')
      next.delete('harvest_start')
      next.delete('harvest_end')
      setSearchParams(next, { replace: true })
    })
  }, [activeAreas, categories, libraryCrops, loadingAreas, searchParams, setSearchParams])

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DFE7E2] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-[30px] font-bold text-[#063D2C] tracking-[-0.02em]">
            Mùa vụ canh tác
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Theo dõi lịch canh tác, sản lượng dự kiến, ghi nhật ký và tỷ lệ đăng nguồn cung theo từng vụ.
          </p>
        </div>

        {!loadingAreas && areas.length > 0 && (
          <Button
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => openCreateModal()}
            className="min-h-[44px] rounded-xl shrink-0"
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

      {/* 3 Separated Yield & Activity KPI Cards (plain Vietnamese, never summed together) */}
      {!loadingSeasons && !seasonsError && seasons.length > 0 && yieldStats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                Mùa vụ đang theo dõi
              </div>
              <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] tabular-nums leading-tight">
                {yieldStats.active_seasons_count}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Tổng {yieldStats.seasons_count} mùa vụ
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                Sản lượng dự kiến cả vụ
              </div>
              <div className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#063D2C] tabular-nums leading-tight">
                {formatKg(yieldStats.season_expected_yield_total_kg)}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Trên {yieldStats.seasons_with_expected_yield_count} mùa vụ có ước tính
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs sm:text-[13px] font-medium text-slate-500">
                Đã đăng nguồn cung
              </div>
              <div className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#087F5B] tabular-nums leading-tight">
                {formatKg(yieldStats.listed_harvest_quantity_total_kg)}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Từ {yieldStats.active_harvest_listings_count} tin đang mở
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
        </div>
      )}

      {/* Compact Filter Bar (hidden for new farmers with 0 seasons) */}
      {showFilters && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col md:flex-row md:items-end gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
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
                  {area.name} ({area.area_value} {area.area_unit === 'm2' ? 'm²' : area.area_unit})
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {seasons.map((season) => {
            const statusMeta = SEASON_STATUS_DISPLAY[season.status]
            const listingsCount = season.harvest_output_summary?.active_listings_count ?? 0
            const totalListingsCount = season.harvest_output_summary?.total_listings_count ?? listingsCount
            const listedQtyStr = season.harvest_output_summary?.listings_expected_quantity_kg ?? '0'
            const expectedYieldNum = parsePositiveNum(season.expected_yield_kg)
            const listedQtyNum = parsePositiveNum(listedQtyStr) ?? 0
            const listedPercent =
              expectedYieldNum !== null
                ? Math.min(100, Math.round((listedQtyNum / expectedYieldNum) * 100))
                : null
            const canLog = season.status !== 'CANCELLED'
            const canPublishSupply =
              season.status !== 'CANCELLED' &&
              season.status !== 'COMPLETED' &&
              season.production_area?.status !== 'INACTIVE'
            const isMenuOpen = openMenuSeasonId === season.id

            return (
              <article
                key={season.id}
                className="rounded-2xl border border-slate-200/90 bg-white hover:border-[#087F5B]/60 p-5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_18px_rgba(6,61,44,0.06)] transition-all duration-150 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Top Row: Crop Icon + Season Name + Area + Status + Overflow Menu */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <CropIconBadge
                        crop={{
                          slug: season.crop?.slug ?? null,
                          name: season.crop?.common_name || season.crop_name,
                          category: season.category,
                        }}
                        size="md"
                        fallback="sprout"
                      />

                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="font-heading text-base font-bold text-[#063D2C] leading-snug truncate max-w-full">
                            {season.season_name}
                          </h2>
                          <Badge variant={statusMeta.variant} size="sm">
                            {statusMeta.label}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                          <span className="font-medium text-slate-700">
                            {season.crop_name} · {season.variety}
                          </span>
                          {season.production_area && (
                            <Link
                              to={`/farmer/production-areas/${season.production_area.id}`}
                              className="inline-flex items-center gap-1 text-[#087F5B] hover:underline font-medium truncate max-w-full"
                            >
                              <Trees className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                {season.production_area.name} ({season.production_area.area_value}{' '}
                                {season.production_area.area_unit === 'm2'
                                  ? 'm²'
                                  : season.production_area.area_unit})
                              </span>
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Overflow Menu (Sửa / Xóa) */}
                    <div
                      ref={isMenuOpen ? menuContainerRef : undefined}
                      className="relative shrink-0"
                    >
                      <button
                        type="button"
                        aria-label={`Thao tác khác cho mùa vụ ${season.season_name}`}
                        aria-expanded={isMenuOpen}
                        onClick={() =>
                          setOpenMenuSeasonId((prev) => (prev === season.id ? null : season.id))
                        }
                        className="w-8 h-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-[#063D2C] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-20"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuSeasonId(null)
                              openEditModal(season)
                            }}
                            className="w-full min-h-[38px] flex items-center gap-2 px-3.5 py-2 text-sm text-slate-700 hover:bg-[#F5FBF7] hover:text-[#063D2C] cursor-pointer text-left"
                          >
                            <Edit3 className="w-4 h-4 text-slate-400" aria-hidden="true" />
                            <span>Chỉnh sửa mùa vụ</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={totalListingsCount > 0}
                            title={
                              totalListingsCount > 0
                                ? 'Không thể xóa mùa vụ đã phát sinh tin nguồn cung liên kết'
                                : 'Xóa mùa vụ'
                            }
                            onClick={() => {
                              setOpenMenuSeasonId(null)
                              setDeleteTarget(season)
                            }}
                            className="w-full min-h-[38px] flex flex-col items-start justify-center px-3.5 py-2 text-sm text-red-600 hover:bg-red-50 disabled:text-slate-400 disabled:hover:bg-transparent disabled:cursor-not-allowed cursor-pointer text-left"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Xóa mùa vụ</span>
                            </span>
                            {totalListingsCount > 0 && (
                              <span className="text-[11px] text-slate-400 pl-6 leading-tight mt-0.5">
                                Đã có tin nguồn cung
                              </span>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Yield Metrics Highlight (aligned with ProductionAreaListPage metric box) */}
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#FAFAF7] border border-slate-200/80 p-3">
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-500 block">
                        Sản lượng dự kiến
                      </span>
                      <strong className="font-heading text-base font-bold text-[#063D2C] mt-0.5 block tabular-nums truncate">
                        {formatKg(season.expected_yield_kg)}
                      </strong>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-500 block">
                        Đã đăng nguồn cung
                      </span>
                      <strong className="font-heading text-base font-bold text-[#087F5B] mt-0.5 block tabular-nums truncate">
                        {listingsCount > 0 ? formatKg(listedQtyStr) : 'Chưa đăng tin'}
                      </strong>
                    </div>
                  </div>

                  {/* Listed Supply Ratio Bar (ONLY when expected_yield_kg > 0) */}
                  {expectedYieldNum !== null && listedPercent !== null && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-600">
                          Tỷ lệ đã đăng nguồn cung
                        </span>
                        <span className="font-bold text-[#063D2C] tabular-nums">
                          {listedPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#087F5B] transition-all duration-200"
                          style={{ width: `${listedPercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Dates Strip */}
                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Bắt đầu</span>
                      <span className="font-semibold text-[#063D2C] tabular-nums">
                        {formatViDate(season.start_date)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Thu hoạch dự kiến</span>
                      <span className="font-semibold text-[#063D2C] tabular-nums">
                        {formatViDate(season.expected_harvest_start)} –{' '}
                        {formatViDate(season.expected_harvest_end)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Primary Actions Row (compact 1-row fit at 3-col width) */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canPublishSupply && (
                      <Link to={`/farmer/output-support?tab=create&season_id=${season.id}`}>
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<TrendingUp className="w-3.5 h-3.5" />}
                          className="min-h-[38px] px-2.5 rounded-xl text-xs"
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
                          icon={<ClipboardList className="w-3.5 h-3.5 text-[#087F5B]" />}
                          className="min-h-[38px] px-2.5 rounded-xl text-xs"
                        >
                          Ghi nhật ký
                        </Button>
                      </Link>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewingSeason(season)}
                    className="min-h-[38px] inline-flex items-center gap-1 px-1.5 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors cursor-pointer"
                  >
                    <span>Chi tiết</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })}

          {/* Dashed "+ Thêm mùa vụ" card matching ProductionAreaListPage */}
          {areas.length > 0 && !hasActiveFilters && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="group min-h-[240px] rounded-2xl border-2 border-dashed border-slate-200 hover:border-[#087F5B]/60 bg-white/60 hover:bg-[#F5FBF7] p-6 flex flex-col items-center justify-center text-center gap-2.5 transition-all duration-150 cursor-pointer"
            >
              <span className="w-12 h-12 rounded-2xl bg-[#E8F5EC] group-hover:bg-[#087F5B] text-[#087F5B] group-hover:text-white flex items-center justify-center transition-colors">
                <Plus className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <div className="font-heading text-sm font-bold text-[#063D2C]">
                  Thêm mùa vụ
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lập lịch canh tác cho khu vườn của bạn.
                </p>
              </div>
            </button>
          )}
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
            <div className="flex items-center gap-3">
              <CropIconBadge
                crop={{
                  slug: viewingSeason.crop?.slug ?? null,
                  name: viewingSeason.crop?.common_name || viewingSeason.crop_name,
                  category: viewingSeason.category,
                }}
                size="md"
                fallback="sprout"
              />
              <div className="flex flex-wrap items-center gap-2 min-w-0">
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
              {resolveSeasonCropSlug(viewingSeason) && (
                <Link to={`/farming-solutions/crops/${resolveSeasonCropSlug(viewingSeason)}`}>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<BookOpen className="w-3.5 h-3.5 text-[#087F5B]" />}
                  >
                    Xem kỹ thuật trồng
                  </Button>
                </Link>
              )}
              <Button
                variant="secondary"
                size="sm"
                icon={<Sparkles className="w-3.5 h-3.5 text-[#087F5B]" />}
                onClick={() => {
                  const cropSlug = resolveSeasonCropSlug(viewingSeason) || ''
                  const cropDisplayName =
                    viewingSeason.crop?.common_name ||
                    viewingSeason.crop_name ||
                    'Cây trồng Nam Bộ'
                  setViewingSeason(null)
                  openChatWithPrompt({
                    cropSlug,
                    cropName: cropDisplayName,
                    productionAreaId: viewingSeason.production_area_id,
                    cropSeasonId: viewingSeason.id,
                    prompt: `Nhờ Meka AI gợi ý lưu ý chăm sóc cho mùa vụ "${viewingSeason.season_name}" (${cropDisplayName}).`,
                  })
                }}
              >
                Hỏi Meka AI
              </Button>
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

      {/* Create / Edit Season Modal (3 clearly grouped sections on wider modal) */}
      <Modal
        isOpen={formOpen}
        onClose={() => !submittingForm && setFormOpen(false)}
        title={editingSeason ? 'Cập nhật mùa vụ' : 'Thêm mùa vụ mới'}
        size="xl"
      >
        <form onSubmit={handleFormSubmit} noValidate className="space-y-5">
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

          {/* Group 01: Thông tin mùa vụ */}
          <div className="rounded-2xl border border-slate-200/90 bg-[#FAFAF7]/70 p-4 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
              <span className="w-6 h-6 rounded-full bg-[#087F5B] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                01
              </span>
              <h3 className="font-heading text-sm font-bold text-[#063D2C]">
                Thông tin mùa vụ &amp; cây trồng
              </h3>
            </div>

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
                    {area.name} ({area.area_value}{' '}
                    {area.area_unit === 'm2' ? 'm²' : area.area_unit})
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
              <div className="space-y-3 rounded-xl bg-white border border-slate-200 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submittingForm}
                    onClick={() => handleCropSourceModeChange('LIBRARY')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      formDraft.cropSourceMode === 'LIBRARY'
                        ? 'bg-[#E8F5EC] border-[#087F5B] text-[#063D2C]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Chọn từ danh mục cây trồng
                  </button>
                  <button
                    type="button"
                    disabled={submittingForm}
                    onClick={() => handleCropSourceModeChange('CUSTOM')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      formDraft.cropSourceMode === 'CUSTOM'
                        ? 'bg-[#E8F5EC] border-[#087F5B] text-[#063D2C]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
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
          </div>

          {/* Group 02: Thời gian và sản lượng */}
          <div className="rounded-2xl border border-slate-200/90 bg-[#FAFAF7]/70 p-4 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
              <span className="w-6 h-6 rounded-full bg-[#087F5B] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                02
              </span>
              <h3 className="font-heading text-sm font-bold text-[#063D2C]">
                Thời gian và sản lượng dự kiến
              </h3>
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
                placeholder="Ví dụ: 5000 (không bắt buộc)"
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
          </div>

          {/* Group 03: Chia sẻ thống kê công khai (mặc định TẮT) */}
          <div className="rounded-2xl border border-slate-200/90 bg-[#FAFAF7]/70 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#063D2C]">
                <span className="w-6 h-6 rounded-full bg-[#087F5B] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                  03
                </span>
                <ShieldCheck
                  className="w-4 h-4 text-[#087F5B] shrink-0"
                  aria-hidden="true"
                />
                <span>Chia sẻ thống kê</span>
              </div>
              <Badge variant={formDraft.isStatsPublic ? 'success' : 'neutral'} size="sm">
                {formDraft.isStatsPublic ? 'Đồng ý chia sẻ' : 'Đang riêng tư'}
              </Badge>
            </div>
            <label
              htmlFor="season-is-stats-public"
              className="flex items-start gap-2.5 cursor-pointer select-none text-xs sm:text-sm leading-relaxed pt-1"
            >
              <input
                id="season-is-stats-public"
                type="checkbox"
                checked={formDraft.isStatsPublic}
                onChange={(e) =>
                  setFormDraft((prev) => ({ ...prev, isStatsPublic: e.target.checked }))
                }
                disabled={submittingForm}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#087F5B] focus:ring-[#087F5B]"
              />
              <span className="space-y-0.5">
                <span className="block font-semibold text-[#063D2C]">
                  Cho phép đóng góp số liệu mùa vụ vào thống kê công khai cấp tỉnh/thành
                </span>
                <span className="block text-xs text-slate-600">
                  Thông tin cá nhân, tên vườn và tọa độ GPS luôn được giữ riêng tư.
                </span>
              </span>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200/80 flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={submittingForm}
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] rounded-xl"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={submittingForm}
              disabled={submittingForm || (!editingSeason && activeAreas.length === 0)}
              className="min-h-[44px] rounded-xl px-6"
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
