import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ClipboardList,
  Edit3,
  Eye,
  Info,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  SearchCheck,
  Sprout,
  Trash2,
  XCircle,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { SOUTHERN_CROP_CATALOG } from '../../data/farming/cropCatalog'
import { PUBLIC_CATEGORIES } from '../../data/farming/publicDataset'
import { CropCatalogIcon } from '../../features/farming/components/CropCatalogIcon'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
import { normalizeVietnameseSearch } from '../../features/farming/utils/searchUtils'
import type {
  ApiBuyerDemand,
  ApiPaginationMeta,
  ApiPublicCrop,
  BuyerDemandModerationStatus,
  BuyerDemandPickupMethod,
  BuyerDemandStatus,
  CropSourceMode,
} from '../../features/farming/types/apiContract'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { buyerPortalService } from '../../services/api/buyerPortalService'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { profileService } from '../../services/api/profileService'
import { normalizeSouthernProvinceDisplayName } from '../../features/farming/utils/southernVietnamGeo'
import type { AdministrativeUnit } from '../../types/auth'
import type {
  ApiBuyerOutputMatchData,
  BuyerDemandSummaryCounts,
} from '../../types/buyerPortal'
import {
  formatKgValue,
  formatNumericDraft,
  parseApiValidationError,
  validatePositiveQuantityKg,
} from '../../utils/apiError'

interface DemandFormDraft {
  cropSourceMode: CropSourceMode
  cropId: string
  title: string
  category: string
  cropName: string
  variety: string
  requiredQuantityKg: string
  provinceCode: string
  communeCode: string
  neededFromDate: string
  neededToDate: string
  pickupMethod: BuyerDemandPickupMethod
  referencePrice: string
  qualityRequirements: string
  notes: string
  status: BuyerDemandStatus
}

const DEMAND_STATUS_META: Record<
  BuyerDemandStatus,
  { label: string; variant: BadgeVariant }
> = {
  OPEN: { label: 'Đang mở thu mua', variant: 'info' },
  CLOSED: { label: 'Đã đóng', variant: 'neutral' },
  FULFILLED: { label: 'Đã đủ nguồn', variant: 'success' },
  CANCELLED: { label: 'Đã hủy', variant: 'error' },
}

const MODERATION_META: Record<
  BuyerDemandModerationStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING: { label: 'Chờ kiểm duyệt', variant: 'warning' },
  APPROVED: { label: 'Đã duyệt công bố', variant: 'success' },
  REJECTED: { label: 'Bị từ chối', variant: 'error' },
  HIDDEN: { label: 'Tạm ẩn', variant: 'neutral' },
}

const PICKUP_METHOD_LABELS: Record<BuyerDemandPickupMethod, string> = {
  AT_FARM: 'Nhận tại vườn',
  AT_COLLECTION_POINT: 'Nhận tại điểm tập kết',
  NEGOTIABLE: 'Thỏa thuận địa điểm',
}

const INITIAL_CATEGORIES = PUBLIC_CATEGORIES.map((c) => ({ key: c.key, name: c.name }))

function resolveDemandCropSlug(cropName?: string | null): string | null {
  if (!cropName) return null
  const normalized = normalizeVietnameseSearch(cropName)
  if (!normalized) return null
  const matched = SOUTHERN_CROP_CATALOG.find((item) => {
    const candidates = [item.name, ...item.aliases].map(normalizeVietnameseSearch)
    return candidates.some(
      (c) => c === normalized || normalized.includes(c) || c.includes(normalized),
    )
  })
  return matched?.slug ?? null
}

function emptyDraft(): DemandFormDraft {
  return {
    cropSourceMode: 'LIBRARY',
    cropId: '',
    title: '',
    category: INITIAL_CATEGORIES[0]?.key || 'fruit',
    cropName: '',
    variety: '',
    requiredQuantityKg: '',
    provinceCode: '',
    communeCode: '',
    neededFromDate: '',
    neededToDate: '',
    pickupMethod: 'NEGOTIABLE',
    referencePrice: '',
    qualityRequirements: '',
    notes: '',
    status: 'OPEN',
  }
}

function validateDemandDraft(draft: DemandFormDraft): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!draft.title.trim()) {
    errors.title = 'Vui lòng nhập tiêu đề nhu cầu thu mua.'
  } else if (draft.title.trim().length > 150) {
    errors.title = 'Tiêu đề nhu cầu tối đa 150 ký tự.'
  }

  if (draft.cropSourceMode === 'LIBRARY') {
    if (!draft.cropId) {
      errors.crop_id = 'Vui lòng chọn cây trồng từ danh mục.'
    }
  } else {
    if (!draft.cropName.trim()) {
      errors.crop_name = 'Vui lòng nhập tên nông sản cần thu mua.'
    }
    if (!draft.category.trim()) {
      errors.category = 'Vui lòng chọn nhóm cây trồng.'
    }
  }

  const qtyCheck = validatePositiveQuantityKg(draft.requiredQuantityKg, {
    required: true,
    fieldLabel: 'Sản lượng cần thu mua',
    requiredMessage: 'Vui lòng nhập sản lượng cần thu mua (kg).',
  })
  if (!qtyCheck.valid && qtyCheck.error) {
    errors.required_quantity_kg = qtyCheck.error
  }

  if (!draft.neededFromDate) {
    errors.needed_from_date = 'Vui lòng chọn ngày bắt đầu cần hàng.'
  }
  if (!draft.neededToDate) {
    errors.needed_to_date = 'Vui lòng chọn hạn kết thúc cần hàng.'
  }
  if (draft.neededFromDate && draft.neededToDate && draft.neededToDate < draft.neededFromDate) {
    errors.needed_to_date = 'Hạn kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.'
  }

  return errors
}

export function BuyerDemandsPage() {
  const [statusFilter, setStatusFilter] = useState<BuyerDemandStatus | 'ALL'>('ALL')
  const [moderationFilter, setModerationFilter] = useState<BuyerDemandModerationStatus | 'ALL'>('ALL')

  const [provinces, setProvinces] = useState<AdministrativeUnit[]>([])
  const [categories, setCategories] = useState(INITIAL_CATEGORIES)
  const [libraryCrops, setLibraryCrops] = useState<ApiPublicCrop[]>([])

  const [demands, setDemands] = useState<ApiBuyerDemand[]>([])
  const [demandsPage, setDemandsPage] = useState<number>(1)
  const [demandsMeta, setDemandsMeta] = useState<ApiPaginationMeta | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState<boolean>(false)
  const [editingDemand, setEditingDemand] = useState<ApiBuyerDemand | null>(null)
  const [draft, setDraft] = useState<DemandFormDraft>(emptyDraft)
  const [showOptionalFields, setShowOptionalFields] = useState<boolean>(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState<boolean>(false)

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<ApiBuyerDemand | null>(null)
  const [deleting, setDeleting] = useState<boolean>(false)

  // Summary KPIs, Detail & Matching Modal (36:891), and Close Demand Modal (36:911)
  const [summaryCounts, setSummaryCounts] = useState<BuyerDemandSummaryCounts>({
    total: 0,
    open: 0,
    pending_moderation: 0,
    approved_open: 0,
    rejected: 0,
    closed_or_cancelled: 0,
  })
  const [detailDemand, setDetailDemand] = useState<ApiBuyerDemand | null>(null)
  const [matchResult, setMatchResult] = useState<ApiBuyerOutputMatchData | null>(null)
  const [loadingMatches, setLoadingMatches] = useState<boolean>(false)
  const [closeTarget, setCloseTarget] = useState<ApiBuyerDemand | null>(null)
  const [closingDemand, setClosingDemand] = useState<boolean>(false)

  const loadReferenceData = useCallback(async () => {
    const [unitsRes, catsRes, cropsRes] = await Promise.allSettled([
      profileService.getAdministrativeUnits(),
      cropSeasonService.getLibraryCategories(),
      cropSeasonService.getPublishedLibraryCrops(50),
    ])

    if (unitsRes.status === 'fulfilled' && unitsRes.value.data) {
      setProvinces(unitsRes.value.data)
    }
    if (catsRes.status === 'fulfilled' && catsRes.value.length > 0) {
      setCategories(catsRes.value.map((c) => ({ key: c.key, name: c.name })))
    }
    if (cropsRes.status === 'fulfilled') {
      setLibraryCrops(cropsRes.value)
    }
  }, [])

  const loadDemands = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError(null)
      const res = await buyerDemandService.getMyDemands({
        status: statusFilter,
        moderation_status: moderationFilter,
        page: demandsPage,
        per_page: 20,
      })
      setDemands(res.data || [])
      setDemandsMeta(res.meta ?? null)
      if (res.summary) {
        setSummaryCounts(res.summary)
      }
    } catch {
      setLoadError('Không thể tải danh sách nhu cầu thu mua từ máy chủ. Vui lòng thử lại.')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, moderationFilter, demandsPage])

  useEffect(() => {
    void Promise.resolve().then(() => loadReferenceData())
  }, [loadReferenceData])

  useEffect(() => {
    void Promise.resolve().then(() => loadDemands())
  }, [loadDemands])

  const openCreateModal = () => {
    setEditingDemand(null)
    setDraft(emptyDraft())
    setShowOptionalFields(false)
    setFormErrors({})
    setFormSubmitError(null)
    setFormOpen(true)
  }

  const openEditModal = (demand: ApiBuyerDemand) => {
    setEditingDemand(demand)
    setShowOptionalFields(Boolean(demand.quality_requirements || demand.notes))
    setFormErrors({})
    setFormSubmitError(null)
    setDraft({
      cropSourceMode: demand.crop_id !== null ? 'LIBRARY' : 'CUSTOM',
      cropId: demand.crop_id !== null ? String(demand.crop_id) : '',
      title: demand.title,
      category: demand.category,
      cropName: demand.crop_name,
      variety: demand.variety ?? '',
      requiredQuantityKg: formatNumericDraft(demand.required_quantity_kg),
      provinceCode: demand.province_code ?? '',
      communeCode: demand.commune_code ?? '',
      neededFromDate: demand.needed_from_date,
      neededToDate: demand.needed_to_date,
      pickupMethod: demand.pickup_method,
      referencePrice: demand.reference_price ?? '',
      qualityRequirements: demand.quality_requirements ?? '',
      notes: demand.notes ?? '',
      status: demand.status,
    })
    setFormOpen(true)
  }

  const clearFieldErr = (key: string) => {
    setFormErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return

    setFormSubmitError(null)
    const errors = validateDemandDraft(draft)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    const qtyCheck = validatePositiveQuantityKg(draft.requiredQuantityKg, {
      required: true,
      fieldLabel: 'Sản lượng cần thu mua',
    })
    if (!qtyCheck.valid || !qtyCheck.normalized) return

    const basePayload = {
      crop_id:
        draft.cropSourceMode === 'LIBRARY' && draft.cropId ? Number(draft.cropId) : null,
      title: draft.title.trim(),
      crop_name: draft.cropName.trim(),
      variety: draft.variety.trim() || null,
      category: draft.category.trim(),
      required_quantity_kg: qtyCheck.normalized,
      province_code: draft.provinceCode || null,
      commune_code: draft.communeCode || null,
      needed_from_date: draft.neededFromDate,
      needed_to_date: draft.neededToDate,
      pickup_method: draft.pickupMethod,
      reference_price: draft.referencePrice.trim() || null,
      quality_requirements: draft.qualityRequirements.trim() || null,
      notes: draft.notes.trim() || null,
    }

    try {
      setSaving(true)
      if (editingDemand) {
        const updated = await buyerDemandService.updateDemand(editingDemand.id, {
          ...basePayload,
          status: draft.status,
        })
        setFormOpen(false)
        setEditingDemand(null)
        const modLabel =
          MODERATION_META[updated.moderation_status]?.label ?? updated.moderation_status
        setBanner({
          variant: 'success',
          text: `Đã cập nhật nhu cầu "${updated.title}". Trạng thái kiểm duyệt: ${modLabel}.`,
        })
      } else {
        const created = await buyerDemandService.createDemand(basePayload)
        setFormOpen(false)
        setBanner({
          variant: 'success',
          text: `Đã đăng nhu cầu "${created.title}" (${created.code}). Tin đang chờ Quản trị viên kiểm duyệt trước khi hiển thị tới nhà vườn.`,
        })
      }
      await loadDemands()
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        editingDemand ? 'Không thể cập nhật nhu cầu thu mua.' : 'Không thể tạo nhu cầu thu mua.',
      )
      setFormErrors(parsed.fieldErrors)
      setFormSubmitError(parsed.message)
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return
    try {
      setDeleting(true)
      await buyerDemandService.deleteDemand(deleteTarget.id)
      const deletedTitle = deleteTarget.title
      setDeleteTarget(null)
      setBanner({ variant: 'success', text: `Đã xóa nhu cầu "${deletedTitle}".` })
      await loadDemands()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể xóa nhu cầu thu mua.')
      setDeleteTarget(null)
      setBanner({ variant: 'error', text: parsed.message })
    } finally {
      setDeleting(false)
    }
  }

  const handleOpenDetailAndMatches = async (demand: ApiBuyerDemand) => {
    setDetailDemand(demand)
    setMatchResult(null)
    if (demand.status !== 'OPEN') return
    setLoadingMatches(true)
    try {
      const res = await buyerPortalService.getOutputMatches(demand.id)
      setMatchResult(res)
    } catch {
      setMatchResult(null)
    } finally {
      setLoadingMatches(false)
    }
  }

  const handleConfirmCloseDemand = async () => {
    if (!closeTarget || closingDemand) return
    setClosingDemand(true)
    try {
      await buyerDemandService.updateDemand(closeTarget.id, { status: 'CLOSED' })
      const closedTitle = closeTarget.title
      setCloseTarget(null)
      setBanner({
        variant: 'success',
        text: `Đã đóng nhu cầu "${closedTitle}". Tin không còn hiển thị đối chiếu công khai.`,
      })
      await loadDemands()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể đóng nhu cầu thu mua.')
      setCloseTarget(null)
      setBanner({ variant: 'error', text: parsed.message })
    } finally {
      setClosingDemand(false)
    }
  }

  const selectedProvince = provinces.find((p) => p.code === draft.provinceCode)
  const formCommunes = selectedProvince?.communes || []

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DFE7E2] pb-5">
        <div>
          <h1 className="font-heading text-[28px] sm:text-[30px] font-bold text-[#063D2C] tracking-tight leading-tight">
            Nhu cầu thu mua của tôi
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Đăng nhu cầu thu mua để hệ thống gợi ý đối chiếu với mùa vụ phù hợp sau khi duyệt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadDemands()}
            disabled={loading}
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
            className="rounded-xl min-h-[40px]"
          >
            Làm mới
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            icon={<Plus className="w-4 h-4" />}
            data-testid="create-demand-open-btn"
            className="rounded-xl min-h-[40px] px-4"
          >
            Đăng nhu cầu mới
          </Button>
        </div>
      </div>

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Tổng nhu cầu thu mua</div>
            <div className="font-heading text-2xl font-extrabold text-[#063D2C] mt-1 tabular-nums">
              {loading && demands.length === 0 ? (
                <Skeleton className="h-7 w-12 rounded" />
              ) : (
                summaryCounts.total
              )}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Đang mở công bố</div>
            <div className="font-heading text-2xl font-extrabold text-[#087F5B] mt-1 tabular-nums">
              {loading && demands.length === 0 ? (
                <Skeleton className="h-7 w-12 rounded" />
              ) : (
                summaryCounts.approved_open
              )}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <SearchCheck className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Đang chờ kiểm duyệt</div>
            <div className="font-heading text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
              {loading && demands.length === 0 ? (
                <Skeleton className="h-7 w-12 rounded" />
              ) : (
                summaryCounts.pending_moderation
              )}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline self-start sm:self-center shrink-0 cursor-pointer"
            >
              Ẩn thông báo
            </button>
          </div>
        </Alert>
      )}

      {/* Compact Filter Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto sm:min-w-[440px]">
          <Select
            id="demand-status-filter"
            aria-label="Lọc theo trạng thái thu mua"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as BuyerDemandStatus | 'ALL')
              setDemandsPage(1)
            }}
          >
            <option value="ALL">Tất cả trạng thái thu mua</option>
            <option value="OPEN">Đang mở thu mua</option>
            <option value="CLOSED">Đã đóng</option>
            <option value="FULFILLED">Đã đủ nguồn</option>
            <option value="CANCELLED">Đã hủy</option>
          </Select>

          <Select
            id="demand-moderation-filter"
            aria-label="Lọc theo trạng thái kiểm duyệt"
            value={moderationFilter}
            onChange={(e) => {
              setModerationFilter(e.target.value as BuyerDemandModerationStatus | 'ALL')
              setDemandsPage(1)
            }}
          >
            <option value="ALL">Tất cả trạng thái duyệt</option>
            <option value="PENDING">Chờ kiểm duyệt</option>
            <option value="APPROVED">Đã duyệt công bố</option>
            <option value="REJECTED">Bị từ chối</option>
            <option value="HIDDEN">Tạm ẩn</option>
          </Select>
        </div>
        <div className="text-xs text-[#52645C] tabular-nums shrink-0">
          Hiển thị <strong className="text-[#063D2C]">{demands.length}</strong>
          {demandsMeta && demandsMeta.total > demands.length ? ` / ${demandsMeta.total}` : ''} nhu cầu
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          <Skeleton variant="rectangular" className="h-32 w-full" />
          <Skeleton variant="rectangular" className="h-32 w-full" />
        </div>
      )}

      {/* Error */}
      {!loading && loadError && (
        <Alert variant="error" title="Không tải được nhu cầu thu mua">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadDemands()}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Empty */}
      {!loading && !loadError && demands.length === 0 && (
        <Card className="rounded-2xl border-slate-200/90">
          <CardContent className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center mx-auto">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-heading text-base font-bold text-[#063D2C]">
                {statusFilter === 'ALL' && moderationFilter === 'ALL'
                  ? 'Bạn chưa đăng nhu cầu thu mua nào'
                  : 'Không có nhu cầu nào phù hợp bộ lọc'}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Đăng nhu cầu thu mua giúp nhà vườn chủ động nắm bắt yêu cầu về giống cây, sản lượng
                và khung thời gian cần hàng của đơn vị bạn.
              </p>
            </div>
            <div className="pt-1">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="w-4 h-4" />}
              >
                Đăng nhu cầu đầu tiên
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 1-Column Horizontal Cards (proportional 3 zones on Desktop, 2-tier on Tablet, vertical on Mobile) */}
      {!loading && !loadError && demands.length > 0 && (
        <div data-testid="buyer-demands-list" className="space-y-3.5">
          {demands.map((demand) => {
            const statusMeta = DEMAND_STATUS_META[demand.status] ?? {
              label: demand.status,
              variant: 'neutral' as BadgeVariant,
            }
            const modMeta = MODERATION_META[demand.moderation_status] ?? {
              label: demand.moderation_status,
              variant: 'neutral' as BadgeVariant,
            }
            const isEditable =
              demand.moderation_status !== 'HIDDEN' &&
              demand.status !== 'CANCELLED' &&
              demand.status !== 'FULFILLED'
            const isDeletable =
              demand.moderation_status === 'PENDING' ||
              demand.moderation_status === 'REJECTED' ||
              demand.status === 'CANCELLED'

            const locationText = [demand.commune?.name, demand.province?.name]
              .filter(Boolean)
              .join(', ')
            const cropSlug = resolveDemandCropSlug(demand.crop_name)

            return (
              <Card
                key={demand.id}
                data-testid={`buyer-demand-card-${demand.id}`}
                className={`rounded-2xl shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:border-[#087F5B]/50 transition-colors duration-150 overflow-hidden ${
                  demand.moderation_status === 'REJECTED'
                    ? 'border-red-200'
                    : 'border-slate-200/90'
                }`}
              >
                <CardContent className="p-4 sm:p-5 space-y-4">
                  {/* Row 1: Priority Title, Badges, Crop/Location + Action Buttons */}
                  <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-3.5">
                    {/* Left: Icon + Status Badges + Full-Width Title + Crop & Location */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className="w-11 h-11 rounded-2xl bg-[#FAFAF7] border border-emerald-900/10 flex items-center justify-center shrink-0 mt-0.5">
                        {cropSlug ? (
                          <CropCatalogIcon slug={cropSlug} className="w-8 h-8" />
                        ) : (
                          <Sprout className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
                        )}
                      </div>

                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={modMeta.variant} size="sm" className="whitespace-nowrap">
                            {modMeta.label}
                          </Badge>
                          <Badge variant={statusMeta.variant} size="sm" className="whitespace-nowrap">
                            {statusMeta.label}
                          </Badge>
                          <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                            {demand.code}
                          </span>
                        </div>

                        <h2 className="font-heading text-base sm:text-[17px] font-bold text-[#063D2C] leading-snug break-words">
                          {demand.title}
                        </h2>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-[13px] text-slate-600">
                          <span className="font-semibold text-slate-700">
                            {demand.crop_name}
                            {demand.variety ? ` (${demand.variety})` : ''}
                          </span>
                          {locationText && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                              <span>{locationText}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Actions (never crushes title column) */}
                    <div className="flex flex-wrap items-center xl:justify-end gap-2 shrink-0 pt-0.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOpenDetailAndMatches(demand)}
                        icon={<Eye className="w-3.5 h-3.5" />}
                        className="min-h-[38px] px-3 rounded-xl whitespace-nowrap"
                      >
                        {demand.status === 'OPEN' ? 'Chi tiết & Đối chiếu' : 'Chi tiết'}
                      </Button>
                      {isEditable && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(demand)}
                          icon={<Edit3 className="w-3.5 h-3.5" />}
                          className="min-h-[38px] px-3 rounded-xl whitespace-nowrap"
                        >
                          Chỉnh sửa
                        </Button>
                      )}
                      {demand.status === 'OPEN' && demand.moderation_status !== 'HIDDEN' && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setCloseTarget(demand)}
                          icon={<XCircle className="w-3.5 h-3.5 text-amber-700" />}
                          className="min-h-[38px] px-3 rounded-xl whitespace-nowrap text-amber-800 border-amber-200 hover:bg-amber-50"
                        >
                          Đóng nhu cầu
                        </Button>
                      )}
                      {isDeletable && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setDeleteTarget(demand)}
                          icon={<Trash2 className="w-3.5 h-3.5 text-red-600" />}
                          className="min-h-[38px] px-3 rounded-xl whitespace-nowrap text-red-700 border-red-200 hover:bg-red-50"
                        >
                          Xóa
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Full-Width Balanced Key Metrics Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-0 rounded-xl bg-[#FAFAF7] border border-slate-200/80 px-4 py-3 sm:divide-x sm:divide-slate-200/80">
                    <div className="sm:pr-4 min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">Sản lượng cần mua</div>
                      <div className="font-heading text-base font-extrabold text-[#063D2C] tabular-nums mt-0.5 leading-tight">
                        {formatKgValue(demand.required_quantity_kg)}
                      </div>
                    </div>

                    <div className="sm:px-4 min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">Thời gian cần hàng</div>
                      <div className="text-xs sm:text-sm font-semibold text-[#063D2C] mt-0.5 inline-flex items-center gap-1.5 tabular-nums leading-tight">
                        <Calendar className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                        <span>
                          {formatViDate(demand.needed_from_date)} –{' '}
                          {formatViDate(demand.needed_to_date)}
                        </span>
                      </div>
                    </div>

                    <div className="sm:pl-4 min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">Giá tham khảo</div>
                      <div
                        className="text-sm font-bold text-[#063D2C] mt-0.5 leading-tight break-words"
                        title={demand.reference_price || 'Thỏa thuận'}
                      >
                        {demand.reference_price || 'Thỏa thuận'}
                      </div>
                    </div>
                  </div>

                  {/* Rejection Callout */}
                  {demand.moderation_status === 'REJECTED' && demand.moderation_note && (
                    <Alert variant="error" title="Lý do Quản trị viên từ chối">
                      {demand.moderation_note}
                    </Alert>
                  )}

                  {/* Secondary Footer Strip: Pickup Method + Quality Requirements */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2.5 border-t border-slate-100 text-xs text-slate-600">
                    <span>
                      <span className="text-slate-500">Hình thức nhận:</span>{' '}
                      <strong className="font-semibold text-[#063D2C]">
                        {PICKUP_METHOD_LABELS[demand.pickup_method] ?? demand.pickup_method}
                      </strong>
                    </span>
                    {demand.quality_requirements && (
                      <span className="min-w-0 truncate max-w-full" title={demand.quality_requirements}>
                        <span className="text-slate-500">Yêu cầu chất lượng:</span>{' '}
                        <span className="text-slate-700">{demand.quality_requirements}</span>
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {!loading && !loadError && demandsMeta && demandsMeta.last_page > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white px-4 py-3 text-xs text-[var(--color-text-muted)] shadow-[var(--shadow-subtle)]">
          <span>
            Trang <strong>{demandsMeta.current_page}</strong> / {demandsMeta.last_page} (Tổng{' '}
            {demandsMeta.total} nhu cầu)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={demandsMeta.current_page <= 1}
              onClick={() => setDemandsPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={demandsMeta.current_page >= demandsMeta.last_page}
              onClick={() => setDemandsPage((p) => p + 1)}
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}

      {/* Create / Edit Demand Modal (760px desktop, max 2 columns, 3 clear groups, collapsible optional notes) */}
      <Modal
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingDemand ? 'Chỉnh sửa nhu cầu thu mua' : 'Đăng nhu cầu thu mua mới'}
        size="lg"
        className="max-w-[760px]"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Các trường có dấu (*) là bắt buộc để gửi kiểm duyệt.
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                className="min-h-[40px] px-4 rounded-xl"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                form="buyer-demand-modal-form"
                variant="primary"
                size="sm"
                disabled={saving}
                icon={<Save className="w-3.5 h-3.5" />}
                className="min-h-[40px] px-5 rounded-xl"
              >
                {saving ? 'Đang lưu...' : editingDemand ? 'Lưu thay đổi' : 'Đăng nhu cầu'}
              </Button>
            </div>
          </div>
        }
      >
        <form
          id="buyer-demand-modal-form"
          onSubmit={handleSubmitForm}
          noValidate
          className="space-y-5 text-sm"
        >
          {formSubmitError && <Alert variant="error">{formSubmitError}</Alert>}

          {editingDemand && editingDemand.moderation_status === 'APPROVED' && (
            <Alert variant="info">
              Nếu bạn thay đổi nội dung chính của tin đã duyệt, hệ thống sẽ chuyển tin về trạng thái
              chờ Quản trị viên kiểm duyệt lại trước khi hiển thị công khai.
            </Alert>
          )}

          {/* Section 01: Thông tin cần thu mua */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#E8F5EC]/70 border border-[#CBEAD5]/80">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#087F5B] text-white text-xs font-bold shrink-0">
                01
              </span>
              <h3 className="font-heading text-sm font-bold text-[#063D2C]">
                Thông tin cần thu mua
              </h3>
            </div>

            <Input
              id="demand-title-input"
              label="Tiêu đề nhu cầu thu mua"
              required
              placeholder="VD: Thu mua Xoài Cát Hòa Lộc VietGAP tại Đồng Tháp"
              value={draft.title}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, title: e.target.value }))
                clearFieldErr('title')
              }}
              error={formErrors.title}
              disabled={saving}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={saving || libraryCrops.length === 0}
                onClick={() => {
                  const first = libraryCrops[0]
                  setDraft((prev) => ({
                    ...prev,
                    cropSourceMode: 'LIBRARY',
                    cropId: first ? String(first.id) : '',
                    cropName: first ? first.common_name : prev.cropName,
                    category: first?.category?.key || prev.category,
                  }))
                  clearFieldErr('crop_id')
                }}
                className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
                  draft.cropSourceMode === 'LIBRARY'
                    ? 'border-[#087F5B] bg-[#E8F5EC]/70 text-[#063D2C] font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                } disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>Chọn từ thư viện cây trồng ({libraryCrops.length})</span>
                </span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setDraft((prev) => ({ ...prev, cropSourceMode: 'CUSTOM', cropId: '' }))
                  clearFieldErr('crop_id')
                }}
                className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
                  draft.cropSourceMode === 'CUSTOM'
                    ? 'border-[#087F5B] bg-[#E8F5EC]/70 text-[#063D2C] font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                } cursor-pointer`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sprout className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                  <span>Nhập tên nông sản thủ công</span>
                </span>
              </button>
            </div>

            {draft.cropSourceMode === 'LIBRARY' && libraryCrops.length > 0 && (
              <Select
                label="Cây trồng từ thư viện"
                required
                value={draft.cropId}
                onChange={(e) => {
                  const found = libraryCrops.find((c) => String(c.id) === e.target.value)
                  setDraft((prev) => ({
                    ...prev,
                    cropId: e.target.value,
                    cropName: found ? found.common_name : prev.cropName,
                    category: found?.category?.key || prev.category,
                  }))
                  clearFieldErr('crop_id')
                }}
                error={formErrors.crop_id}
                disabled={saving}
              >
                <option value="">-- Chọn cây trồng --</option>
                {libraryCrops.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.common_name}
                  </option>
                ))}
              </Select>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Select
                label="Nhóm cây trồng"
                required
                value={draft.category}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, category: e.target.value }))
                  clearFieldErr('category')
                }}
                error={formErrors.category}
                disabled={saving || (draft.cropSourceMode === 'LIBRARY' && draft.cropId !== '')}
              >
                {categories.map((cat) => (
                  <option key={cat.key} value={cat.key}>
                    {cat.name}
                  </option>
                ))}
              </Select>

              <Input
                label="Tên nông sản"
                required
                placeholder="VD: Xoài, Sầu riêng..."
                value={draft.cropName}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, cropName: e.target.value }))
                  clearFieldErr('crop_name')
                }}
                error={formErrors.crop_name}
                disabled={saving || (draft.cropSourceMode === 'LIBRARY' && draft.cropId !== '')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Giống (không bắt buộc)"
                placeholder="VD: Cát Hòa Lộc, Ri6..."
                value={draft.variety}
                onChange={(e) => setDraft((prev) => ({ ...prev, variety: e.target.value }))}
                disabled={saving}
              />

              <Input
                id="demand-required-qty-input"
                label="Sản lượng cần thu mua (kg)"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                placeholder="VD: 5000"
                value={draft.requiredQuantityKg}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, requiredQuantityKg: e.target.value }))
                  clearFieldErr('required_quantity_kg')
                }}
                error={formErrors.required_quantity_kg}
                disabled={saving}
              />
            </div>
          </div>

          {/* Section 02: Địa điểm & thời gian */}
          <div className="space-y-4 pt-1">
            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#E8F5EC]/70 border border-[#CBEAD5]/80">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#087F5B] text-white text-xs font-bold shrink-0">
                02
              </span>
              <h3 className="font-heading text-sm font-bold text-[#063D2C]">
                Địa điểm &amp; thời gian
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Cần hàng từ ngày"
                type="date"
                required
                value={draft.neededFromDate}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, neededFromDate: e.target.value }))
                  clearFieldErr('needed_from_date')
                }}
                error={formErrors.needed_from_date}
                disabled={saving}
              />

              <Input
                label="Hạn kết thúc cần hàng"
                type="date"
                required
                value={draft.neededToDate}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, neededToDate: e.target.value }))
                  clearFieldErr('needed_to_date')
                }}
                error={formErrors.needed_to_date}
                disabled={saving}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Select
                label="Tỉnh / Thành phố ưu tiên"
                value={draft.provinceCode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    provinceCode: e.target.value,
                    communeCode: '',
                  }))
                }
                disabled={saving}
              >
                <option value="">Toàn khu vực Nam Bộ</option>
                {provinces.map((p) => (
                  <option key={p.code} value={p.code}>
                    {normalizeSouthernProvinceDisplayName(p.code, p.name)}
                  </option>
                ))}
              </Select>

              <Select
                label="Xã / Phường ưu tiên"
                value={draft.communeCode}
                onChange={(e) => setDraft((prev) => ({ ...prev, communeCode: e.target.value }))}
                disabled={saving || !draft.provinceCode}
              >
                <option value="">
                  {draft.provinceCode ? 'Tất cả xã/phường trong tỉnh' : 'Chọn tỉnh trước'}
                </option>
                {formCommunes.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Select
                label="Hình thức nhận hàng"
                value={draft.pickupMethod}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    pickupMethod: e.target.value as BuyerDemandPickupMethod,
                  }))
                }
                disabled={saving}
              >
                <option value="AT_FARM">Nhận tại vườn</option>
                <option value="AT_COLLECTION_POINT">Nhận tại điểm tập kết</option>
                <option value="NEGOTIABLE">Thỏa thuận địa điểm</option>
              </Select>

              <Input
                label="Mức giá tham khảo (không bắt buộc)"
                placeholder="VD: 45.000 - 50.000 đ/kg"
                helperText="Nên ghi kèm đơn vị (VD: đ/kg) để nhà vườn dễ đối chiếu."
                value={draft.referencePrice}
                onChange={(e) => setDraft((prev) => ({ ...prev, referencePrice: e.target.value }))}
                disabled={saving}
              />
            </div>

            {editingDemand && (
              <Select
                label="Trạng thái tin nhu cầu"
                value={draft.status}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, status: e.target.value as BuyerDemandStatus }))
                }
                disabled={saving}
              >
                <option value="OPEN">Đang mở thu mua</option>
                <option value="CLOSED">Tạm đóng</option>
                <option value="FULFILLED">Đã đủ nguồn</option>
                <option value="CANCELLED">Hủy nhu cầu</option>
              </Select>
            )}
          </div>

          {/* Section 03: Yêu cầu bổ sung (Collapsible optional group) */}
          <div className="rounded-xl border border-[#CBEAD5]/80 bg-[#E8F5EC]/50 overflow-hidden">
            <button
              type="button"
              id="demand-optional-fields-toggle"
              aria-expanded={showOptionalFields}
              aria-controls="demand-optional-fields-panel"
              onClick={() => setShowOptionalFields((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#E8F5EC]/80 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#087F5B] text-white text-xs font-bold shrink-0">
                  03
                </span>
                <div className="min-w-0">
                  <span className="font-heading text-sm font-bold text-[#063D2C]">
                    Yêu cầu bổ sung
                  </span>
                  <span className="ml-2 text-xs text-slate-600">
                    (Không bắt buộc — tiêu chuẩn chất lượng, ghi chú)
                  </span>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                  showOptionalFields ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {showOptionalFields && (
              <div
                id="demand-optional-fields-panel"
                className="px-4 pb-4 pt-3 border-t border-slate-200/80 bg-white space-y-3.5"
              >
                <Textarea
                  label="Yêu cầu chất lượng & phân loại"
                  rows={2}
                  placeholder="VD: Trái đồng đều từ 350g trở lên, đạt tiêu chuẩn VietGAP..."
                  value={draft.qualityRequirements}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, qualityRequirements: e.target.value }))
                  }
                  disabled={saving}
                />

                <Textarea
                  label="Ghi chú thêm cho nhà vườn"
                  rows={2}
                  placeholder="Thông tin bổ sung về đóng gói, vận chuyển hoặc lịch lấy hàng..."
                  value={draft.notes}
                  onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
                  disabled={saving}
                />
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Detail & Output Matching Modal (Figma 36:891) */}
      <Modal
        isOpen={detailDemand !== null}
        onClose={() => setDetailDemand(null)}
        title="Chi tiết nhu cầu & Đối chiếu nguồn cung"
        size="xl"
      >
        {detailDemand && (
          <div className="space-y-5 text-sm">
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-heading font-bold text-base text-[#063D2C]">
                  {detailDemand.title}
                </div>
                <span className="text-xs font-mono text-[#52645C]">{detailDemand.code}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[#52645C]">
                <div>
                  Nông sản:{' '}
                  <strong className="text-[#063D2C]">
                    {detailDemand.crop_name}
                    {detailDemand.variety ? ` (${detailDemand.variety})` : ''}
                  </strong>
                </div>
                <div>
                  Sản lượng cần:{' '}
                  <strong className="text-[#087F5B]">
                    {formatKgValue(detailDemand.required_quantity_kg)}
                  </strong>
                </div>
                <div>
                  Thời gian:{' '}
                  <strong className="text-[#063D2C]">
                    {formatViDate(detailDemand.needed_from_date)} –{' '}
                    {formatViDate(detailDemand.needed_to_date)}
                  </strong>
                </div>
              </div>
              {detailDemand.quality_requirements && (
                <div className="text-xs text-[#52645C]">
                  Yêu cầu chất lượng:{' '}
                  <span className="text-[#172B24]">{detailDemand.quality_requirements}</span>
                </div>
              )}
              {detailDemand.notes && (
                <div className="text-xs text-[#52645C]">
                  Ghi chú: <span className="text-[#172B24]">{detailDemand.notes}</span>
                </div>
              )}
            </div>

            {detailDemand.status === 'OPEN' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-heading text-sm font-bold text-[#063D2C] flex items-center gap-1.5">
                    <SearchCheck className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                    <span>Gợi ý đối chiếu nguồn cung đã kiểm duyệt (Thang điểm 100)</span>
                  </h3>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-[#52645C]">
                      {loadingMatches
                        ? 'Đang đối chiếu...'
                        : `${matchResult?.matches.length ?? 0} tin phù hợp`}
                    </span>
                    <Link
                      to={`/buyer/matches?demand_id=${detailDemand.id}`}
                      className="text-xs font-semibold text-[#087F5B] hover:underline whitespace-nowrap"
                    >
                      Mở trang đối chiếu đầy đủ →
                    </Link>
                  </div>
                </div>

                {loadingMatches ? (
                  <div className="space-y-2.5">
                    <Skeleton className="h-24 rounded-xl" />
                    <Skeleton className="h-24 rounded-xl" />
                  </div>
                ) : !matchResult || matchResult.matches.length === 0 ? (
                  <div className="rounded-xl border border-[#DFE7E2] p-5 text-center text-xs text-[#52645C]">
                    Hiện chưa có tin nguồn cung đã duyệt nào khớp loại cây trồng và còn khả dụng với nhu cầu này.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                    {matchResult.matches.map((m) => (
                      <div
                        key={m.harvest_supply.id}
                        className="rounded-xl border border-[#DFE7E2] bg-white p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-[#063D2C]">
                              {[m.harvest_supply.crop_name, m.harvest_supply.variety]
                                .filter(Boolean)
                                .join(' · ')}{' '}
                              <span className="text-xs font-mono text-[#52645C]">
                                ({m.harvest_supply.code})
                              </span>
                            </div>
                            <div className="text-xs text-[#52645C] mt-0.5">
                              {m.harvest_supply.producer_summary.farm_name} ·{' '}
                              {[
                                m.harvest_supply.location?.commune_name,
                                m.harvest_supply.location?.province_name,
                              ]
                                .filter(Boolean)
                                .join(', ') || 'Nam Bộ'}{' '}
                              · Còn khả dụng:{' '}
                              <strong className="text-[#087F5B]">
                                {formatKgValue(m.harvest_supply.available_quantity_kg)}
                              </strong>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant={m.fulfillment_tier === 'FULL' ? 'success' : 'info'}
                              size="sm"
                            >
                              {m.fulfillment_label}
                            </Badge>
                            <Badge variant="success" size="sm">
                              {m.match_score}/100 điểm
                            </Badge>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-[#F5F7F6] rounded-lg px-3 py-2 text-[#52645C]">
                          <span>Cây &amp; giống: <strong>{m.score_breakdown.crop}/40</strong></span>
                          <span>Địa bàn: <strong>{m.score_breakdown.location}/20</strong></span>
                          <span>Thời gian: <strong>{m.score_breakdown.timeline}/20</strong></span>
                          <span>Khối lượng: <strong>{m.score_breakdown.quantity}/20</strong></span>
                        </div>

                        <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#172B24]">
                          {m.match_reasons.map((r, idx) => (
                            <li key={idx}>{r}</li>
                          ))}
                        </ul>

                        <div className="flex justify-end">
                          <Link
                            to={`/buyer/supply/${m.harvest_supply.id}`}
                            onClick={() => setDetailDemand(null)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#087F5B] hover:bg-[#063D2C] text-white text-xs font-semibold transition-colors"
                          >
                            <span>Xem chi tiết &amp; gửi đề nghị</span>
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl bg-[#E6F3EB]/60 border border-[#CBEAD5] px-3 py-2 flex items-start gap-2 text-[11px] text-[#172B24]">
                  <Info className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {matchResult?.advisory_disclaimer ||
                      'Điểm đối chiếu chỉ phản ánh mức độ khớp thông tin giữa nhu cầu và tin nguồn cung đã kiểm duyệt; không phải xác suất giao dịch thành công.'}
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#DFE7E2]">
              <Button type="button" variant="secondary" size="sm" onClick={() => setDetailDemand(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Close Demand Confirmation Modal (Figma 36:911) */}
      <Modal
        isOpen={closeTarget !== null}
        onClose={() => !closingDemand && setCloseTarget(null)}
        title="Đóng nhu cầu thu mua"
        size="sm"
      >
        {closeTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[#52645C] leading-relaxed">
              Bạn muốn đóng nhu cầu{' '}
              <strong className="text-[#063D2C]">{closeTarget.title}</strong> ({closeTarget.code})?
              Nhu cầu sau khi đóng sẽ ngừng hiển thị trên danh sách đối chiếu với nhà vườn và không bị đưa lại vào hàng chờ kiểm duyệt.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={closingDemand}
                onClick={() => setCloseTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={closingDemand}
                onClick={() => void handleConfirmCloseDemand()}
              >
                Xác nhận đóng nhu cầu
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        isOpen={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Xác nhận xóa nhu cầu thu mua"
        size="sm"
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--color-text-secondary)]">
              Bạn chắc chắn muốn xóa nhu cầu{' '}
              <strong className="text-[var(--color-text-primary)]">{deleteTarget.title}</strong>?
            </p>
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
                variant="primary"
                size="sm"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="bg-red-600 hover:bg-red-700 border-red-600"
              >
                {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default BuyerDemandsPage
