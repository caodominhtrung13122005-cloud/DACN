import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  BookOpen,
  Calendar,
  ClipboardList,
  Edit3,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Sprout,
  Trash2,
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
import { PUBLIC_CATEGORIES } from '../../data/farming/publicDataset'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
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
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { profileService } from '../../services/api/profileService'
import { normalizeSouthernProvinceDisplayName } from '../../features/farming/utils/southernVietnamGeo'
import type { AdministrativeUnit } from '../../types/auth'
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

function emptyDraft(): DemandFormDraft {
  return {
    cropSourceMode: 'CUSTOM',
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
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState<boolean>(false)

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<ApiBuyerDemand | null>(null)
  const [deleting, setDeleting] = useState<boolean>(false)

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
    setFormErrors({})
    setFormSubmitError(null)
    setFormOpen(true)
  }

  const openEditModal = (demand: ApiBuyerDemand) => {
    setEditingDemand(demand)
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

  const selectedProvince = provinces.find((p) => p.code === draft.provinceCode)
  const formCommunes = selectedProvince?.communes || []

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            Nhu cầu thu mua của tôi
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            Đăng nhu cầu theo cây trồng, sản lượng, khu vực và thời gian nhận hàng để hệ thống đối
            chiếu với mùa vụ của nhà vườn sau khi kiểm duyệt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadDemands()}
            disabled={loading}
            icon={<RefreshCw className="w-4 h-4" />}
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
          >
            Đăng nhu cầu mới
          </Button>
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

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto sm:min-w-[420px]">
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
        <div className="text-xs text-[var(--color-text-muted)]">
          Hiển thị {demands.length} nhu cầu
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          <Skeleton variant="rectangular" className="h-36 w-full" />
          <Skeleton variant="rectangular" className="h-36 w-full" />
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
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-emerald-50 text-[var(--color-brand-primary)] flex items-center justify-center mx-auto">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                {statusFilter === 'ALL' && moderationFilter === 'ALL'
                  ? 'Bạn chưa đăng nhu cầu thu mua nào'
                  : 'Không có nhu cầu nào phù hợp bộ lọc'}
              </h2>
              <p className="text-sm text-[var(--color-text-muted)] max-w-md mx-auto">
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

      {/* List */}
      {!loading && !loadError && demands.length > 0 && (
        <div data-testid="buyer-demands-list" className="space-y-4">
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

            return (
              <Card
                key={demand.id}
                data-testid={`buyer-demand-card-${demand.id}`}
                className="overflow-hidden"
              >
                <CardContent className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          {demand.code}
                        </span>
                        <h2 className="font-heading text-base font-bold text-[var(--color-text-primary)]">
                          {demand.title}
                        </h2>
                        <Badge variant={modMeta.variant} size="sm">
                          {modMeta.label}
                        </Badge>
                        <Badge variant={statusMeta.variant} size="sm">
                          {statusMeta.label}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)]">
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--color-text-secondary)]">
                          <Sprout className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                          <span>
                            {demand.crop_name}
                            {demand.variety ? ` (${demand.variety})` : ''}
                          </span>
                        </span>
                        {locationText && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                            <span>{locationText}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isEditable && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(demand)}
                          icon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          Chỉnh sửa
                        </Button>
                      )}
                      {isDeletable && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setDeleteTarget(demand)}
                          icon={<Trash2 className="w-3.5 h-3.5 text-red-600" />}
                          className="text-red-700 border-red-200 hover:bg-red-50"
                        >
                          Xóa
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[var(--color-border-subtle)] text-sm">
                    <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                      <div className="text-xs text-[var(--color-text-muted)]">Sản lượng cần mua</div>
                      <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                        {formatKgValue(demand.required_quantity_kg)}
                      </div>
                    </div>

                    <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                      <div className="text-xs text-[var(--color-text-muted)]">Thời gian cần hàng</div>
                      <div className="font-medium text-[var(--color-text-primary)] mt-0.5 inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span>
                          {formatViDate(demand.needed_from_date)} – {formatViDate(demand.needed_to_date)}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                      <div className="text-xs text-[var(--color-text-muted)]">Hình thức nhận hàng</div>
                      <div className="font-medium text-[var(--color-text-primary)] mt-0.5">
                        {PICKUP_METHOD_LABELS[demand.pickup_method] ?? demand.pickup_method}
                      </div>
                    </div>

                    <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50/80 border border-[var(--color-border-subtle)]">
                      <div className="text-xs text-[var(--color-text-muted)]">Giá tham khảo</div>
                      <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                        {demand.reference_price || 'Thỏa thuận'}
                      </div>
                    </div>
                  </div>

                  {demand.moderation_status === 'REJECTED' && demand.moderation_note && (
                    <Alert variant="error" title="Lý do Quản trị viên từ chối">
                      {demand.moderation_note}
                    </Alert>
                  )}

                  {demand.quality_requirements && (
                    <div className="text-xs text-[var(--color-text-secondary)]">
                      <strong className="text-[var(--color-text-primary)]">Yêu cầu chất lượng: </strong>
                      {demand.quality_requirements}
                    </div>
                  )}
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

      {/* Create / Edit Demand Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingDemand ? 'Chỉnh sửa nhu cầu thu mua' : 'Đăng nhu cầu thu mua mới'}
        size="lg"
      >
        <form onSubmit={handleSubmitForm} noValidate className="space-y-4 text-sm">
          {formSubmitError && <Alert variant="error">{formSubmitError}</Alert>}

          {editingDemand && editingDemand.moderation_status === 'APPROVED' && (
            <Alert variant="info">
              Nếu bạn thay đổi nội dung chính của tin đã duyệt, hệ thống sẽ chuyển tin về trạng thái
              chờ Quản trị viên kiểm duyệt lại trước khi hiển thị công khai.
            </Alert>
          )}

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
              className={`text-left px-3.5 py-2.5 rounded-[var(--radius-md,8px)] border text-xs transition-colors ${
                draft.cropSourceMode === 'LIBRARY'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold'
                  : 'border-[var(--color-border-default)] bg-white text-[var(--color-text-secondary)] hover:bg-slate-50'
              } disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
            >
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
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
              className={`text-left px-3.5 py-2.5 rounded-[var(--radius-md,8px)] border text-xs transition-colors ${
                draft.cropSourceMode === 'CUSTOM'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold'
                  : 'border-[var(--color-border-default)] bg-white text-[var(--color-text-secondary)] hover:bg-slate-50'
              } cursor-pointer`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Sprout className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

            <Input
              label="Giống (không bắt buộc)"
              placeholder="VD: Cát Hòa Lộc, Ri6..."
              value={draft.variety}
              onChange={(e) => setDraft((prev) => ({ ...prev, variety: e.target.value }))}
              disabled={saving}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              id="demand-required-qty-input"
              label="Sản lượng cần thu mua (kg)"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              placeholder="VD: 5000 hoặc 5000.5"
              value={draft.requiredQuantityKg}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, requiredQuantityKg: e.target.value }))
                clearFieldErr('required_quantity_kg')
              }}
              error={formErrors.required_quantity_kg}
              disabled={saving}
            />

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

          <Textarea
            label="Yêu cầu chất lượng & phân loại (không bắt buộc)"
            rows={2}
            placeholder="VD: Trái đồng đều từ 350g trở lên, đạt tiêu chuẩn VietGAP..."
            value={draft.qualityRequirements}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, qualityRequirements: e.target.value }))
            }
            disabled={saving}
          />

          <Textarea
            label="Ghi chú thêm (không bắt buộc)"
            rows={2}
            placeholder="Thông tin bổ sung cho nhà vườn..."
            value={draft.notes}
            onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
            disabled={saving}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={() => setFormOpen(false)}
            >
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={saving}
              icon={<Save className="w-3.5 h-3.5" />}
            >
              {saving ? 'Đang lưu...' : editingDemand ? 'Lưu thay đổi' : 'Đăng nhu cầu'}
            </Button>
          </div>
        </form>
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
