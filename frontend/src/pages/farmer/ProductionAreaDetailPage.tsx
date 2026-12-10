import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ClipboardList,
  Edit3,
  ExternalLink,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trash2,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
  Skeleton,
  useToast,
} from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { GpsMismatchWarningBanner } from '../../features/farming/components/GpsMismatchWarningBanner'
import { CropIconBadge, CropIconStack } from '../../features/farming/components/CropIconVisual'
import { ProductionAreaMapPicker } from '../../features/farming/components/ProductionAreaMapPicker'
import { useSouthernProvinces } from '../../features/farming/hooks/useSouthernProvinces'
import type { ApiCropSeason, SeasonStatus } from '../../features/farming/types/apiContract'
import {
  selectDistinctCropIcons,
  type WeightedCropIconInput,
} from '../../features/farming/utils/cropIconResolver'
import {
  AREA_STATUS_OPTIONS,
  AREA_UNIT_OPTIONS,
  assessAreaInput,
  formatAreaEquivalentHint,
  formatAreaLocationLabel,
  formatAreaUnitLabel,
  formatAreaValueDisplay,
  formatUnitTypoFixDetails,
  isLegacyAreaOverLimit,
} from '../../features/farming/utils/productionAreaUtils'
import {
  evaluateGpsAdministrativeMismatch,
  resolveProvinceCameraTarget,
} from '../../features/farming/utils/southernVietnamGeo'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type {
  AreaUnit,
  ProductionArea,
  ProductionAreaStatus,
  UpdateProductionAreaPayload,
} from '../../types/productionArea'
import { parseApiValidationError } from '../../utils/apiError'

const SEASON_STATUS_META: Record<SeasonStatus, { label: string; variant: BadgeVariant }> = {
  PLANNING: { label: 'Lên kế hoạch', variant: 'info' },
  ACTIVE: { label: 'Đang canh tác', variant: 'success' },
  HARVESTING: { label: 'Đang thu hoạch', variant: 'warning' },
  COMPLETED: { label: 'Đã hoàn thành', variant: 'neutral' },
  CANCELLED: { label: 'Đã hủy', variant: 'error' },
}

function formatDateVi(value: string | null | undefined): string {
  if (!value) return 'Chưa rõ'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString('vi-VN')
}

function normalizeOptionalString(value: string | null | undefined): string {
  return (value ?? '').trim()
}

export function ProductionAreaDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { provinces, provinceLabelsByCode, loading: provincesLoading } = useSouthernProvinces()

  const [productionArea, setProductionArea] = useState<ProductionArea | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [seasons, setSeasons] = useState<ApiCropSeason[]>([])
  const [seasonsTotal, setSeasonsTotal] = useState(0)
  const [seasonsLoading, setSeasonsLoading] = useState(true)
  const [seasonsError, setSeasonsError] = useState<string | null>(null)

  // Phần nâng cao mặc định thu gọn
  const [showAdvancedSection, setShowAdvancedSection] = useState(false)
  const [showReadOnlyMap, setShowReadOnlyMap] = useState(false)

  // Modal chỉnh sửa
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editProvinceCode, setEditProvinceCode] = useState('')
  const [editCommuneCode, setEditCommuneCode] = useState('')
  const [editAreaValue, setEditAreaValue] = useState('')
  const [editAreaUnit, setEditAreaUnit] = useState<AreaUnit>('ha')
  const [editAreaConfirmed, setEditAreaConfirmed] = useState(false)
  const [editUnitTypoFixPending, setEditUnitTypoFixPending] = useState(false)
  const [editUnitTypoFixConfirmed, setEditUnitTypoFixConfirmed] = useState(false)
  const [editStatus, setEditStatus] = useState<ProductionAreaStatus>('ACTIVE')
  const [editIsStatsPublic, setEditIsStatsPublic] = useState(false)
  const [editShowAdvanced, setEditShowAdvanced] = useState(false)
  const [editFarmingStandard, setEditFarmingStandard] = useState('')
  const [editCertifiedAreaCode, setEditCertifiedAreaCode] = useState('')
  const [editInternalCode, setEditInternalCode] = useState('')
  const [editLatitude, setEditLatitude] = useState('')
  const [editLongitude, setEditLongitude] = useState('')
  const [editMapFocusTrigger, setEditMapFocusTrigger] = useState(0)
  const [editSubmitting, setEditSubmitting] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({})

  // Modal xác nhận xóa vùng trồng
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteSubmitting, setDeleteSubmitting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const handleOpenDeleteModal = () => {
    setDeleteError(null)
    setDeleteOpen(true)
  }

  const handleCloseDeleteModal = () => {
    if (deleteSubmitting) return
    setDeleteOpen(false)
  }

  const handleConfirmDelete = async () => {
    if (!productionArea || deleteSubmitting) return
    setDeleteSubmitting(true)
    setDeleteError(null)

    try {
      await productionAreaService.deleteProductionArea(productionArea.id)
      setDeleteOpen(false)
      toast.success('Đã xóa vùng trồng thành công.')
      navigate('/farmer/production-areas', { replace: true })
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể xóa vùng trồng. Vui lòng thử lại.',
      )
      setDeleteError(parsed.message)
    } finally {
      setDeleteSubmitting(false)
    }
  }

  const detailReqSeqRef = useRef(0)
  const seasonsReqSeqRef = useRef(0)

  const loadSeasons = useCallback(async (areaId: string | number) => {
    const reqId = seasonsReqSeqRef.current + 1
    seasonsReqSeqRef.current = reqId

    try {
      const res = await cropSeasonService.getSeasons({
        production_area_id: areaId,
        per_page: 50,
      })
      if (seasonsReqSeqRef.current !== reqId) return
      setSeasons(res.data)
      setSeasonsTotal(res.meta?.total ?? res.data.length)
      setSeasonsError(null)
    } catch {
      if (seasonsReqSeqRef.current !== reqId) return
      setSeasonsError('Không thể tải danh sách mùa vụ của khu vườn này.')
    } finally {
      if (seasonsReqSeqRef.current === reqId) {
        setSeasonsLoading(false)
      }
    }
  }, [])

  const loadDetailAndSeasons = useCallback(
    async (areaId: string) => {
      const detailReqId = detailReqSeqRef.current + 1
      detailReqSeqRef.current = detailReqId

      const seasonsReqId = seasonsReqSeqRef.current + 1
      seasonsReqSeqRef.current = seasonsReqId

      const [areaOutcome, seasonsOutcome] = await Promise.allSettled([
        productionAreaService.getProductionArea(areaId),
        cropSeasonService.getSeasons({ production_area_id: areaId, per_page: 50 }),
      ])

      if (detailReqSeqRef.current === detailReqId) {
        if (areaOutcome.status === 'fulfilled') {
          setProductionArea(areaOutcome.value)
          setError(null)
        } else {
          setError('Không thể tải thông tin vùng trồng. Khu vườn có thể không tồn tại.')
        }
        setLoading(false)
      }

      if (seasonsReqSeqRef.current === seasonsReqId) {
        if (seasonsOutcome.status === 'fulfilled') {
          setSeasons(seasonsOutcome.value.data)
          setSeasonsTotal(seasonsOutcome.value.meta?.total ?? seasonsOutcome.value.data.length)
          setSeasonsError(null)
        } else {
          setSeasonsError('Không thể tải danh sách mùa vụ của khu vườn này.')
        }
        setSeasonsLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (!id) return
    let cancelled = false
    const detailReqId = detailReqSeqRef.current + 1
    detailReqSeqRef.current = detailReqId
    const seasonsReqId = seasonsReqSeqRef.current + 1
    seasonsReqSeqRef.current = seasonsReqId

    void Promise.allSettled([
      productionAreaService.getProductionArea(id),
      cropSeasonService.getSeasons({ production_area_id: id, per_page: 50 }),
    ]).then(([areaOutcome, seasonsOutcome]) => {
      if (cancelled) return

      if (detailReqSeqRef.current === detailReqId) {
        if (areaOutcome.status === 'fulfilled') {
          setProductionArea(areaOutcome.value)
          setError(null)
        } else {
          setError('Không thể tải thông tin vùng trồng. Khu vườn có thể không tồn tại.')
        }
        setLoading(false)
      }

      if (seasonsReqSeqRef.current === seasonsReqId) {
        if (seasonsOutcome.status === 'fulfilled') {
          setSeasons(seasonsOutcome.value.data)
          setSeasonsTotal(seasonsOutcome.value.meta?.total ?? seasonsOutcome.value.data.length)
          setSeasonsError(null)
        } else {
          setSeasonsError('Không thể tải danh sách mùa vụ của khu vườn này.')
        }
        setSeasonsLoading(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [id])

  const handleRetryPage = () => {
    if (!id) return
    setLoading(true)
    setError(null)
    setSeasonsLoading(true)
    setSeasonsError(null)
    void loadDetailAndSeasons(id)
  }

  const handleRetrySeasons = () => {
    if (!id) return
    setSeasonsLoading(true)
    setSeasonsError(null)
    void loadSeasons(id)
  }

  // Địa phương của khu vườn hiện tại
  const hasStoredGps = Boolean(
    productionArea?.exact_latitude !== null &&
      productionArea?.exact_latitude !== undefined &&
      productionArea?.exact_latitude !== '' &&
      productionArea?.exact_longitude !== null &&
      productionArea?.exact_longitude !== undefined &&
      productionArea?.exact_longitude !== '',
  )

  const storedProvinceCode = useMemo(() => {
    if (!productionArea) return ''
    if (productionArea.commune?.parent?.code) {
      return productionArea.commune.parent.code
    }
    const matchedProvince = provinces.find((province) =>
      province.communes?.some((commune) => commune.code === productionArea.commune_code),
    )
    return matchedProvince?.code ?? ''
  }, [productionArea, provinces])

  const storedGpsMismatch = useMemo(() => {
    if (!productionArea || !hasStoredGps) {
      return { isMismatched: false, distKm: null as number | null }
    }
    return evaluateGpsAdministrativeMismatch({
      latitude: productionArea.exact_latitude,
      longitude: productionArea.exact_longitude,
      provinceCode: storedProvinceCode,
      commune: productionArea.commune,
    })
  }, [productionArea, hasStoredGps, storedProvinceCode])

  const showGpsMismatchAlert = Boolean(
    productionArea?.gps_mismatch_warning || storedGpsMismatch.isMismatched,
  )

  const showOversizedAreaAlert = Boolean(
    productionArea && isLegacyAreaOverLimit(productionArea.area_value, productionArea.area_unit),
  )

  const areaCropInputs = useMemo<WeightedCropIconInput[]>(() => {
    return seasons
      .filter((season) => season.status !== 'CANCELLED')
      .map((season) => ({
        slug: season.crop?.slug ?? null,
        name: season.crop?.common_name || season.crop_name,
        category: season.category,
        weight: season.status === 'COMPLETED' ? 1 : 3,
      }))
  }, [seasons])

  const areaCropSelection = useMemo(
    () => selectDistinctCropIcons(areaCropInputs, 3),
    [areaCropInputs],
  )

  const primaryMapCropSlug = areaCropSelection.visible[0]?.iconSlug ?? null
  const areaCropSummaryLabel =
    areaCropSelection.visible.length > 0
      ? `${areaCropSelection.visible.map((item) => item.label).join(', ')}${
          areaCropSelection.overflowCount > 0 ? ` +${areaCropSelection.overflowCount}` : ''
        }`
      : null

  // Modal Edit computed state
  const editSelectedProvince = useMemo(
    () => provinces.find((province) => province.code === editProvinceCode) ?? null,
    [provinces, editProvinceCode],
  )

  const editAvailableCommunes = useMemo(
    () => editSelectedProvince?.communes ?? [],
    [editSelectedProvince],
  )

  const editSelectedCommune = useMemo(
    () => editAvailableCommunes.find((commune) => commune.code === editCommuneCode) ?? null,
    [editAvailableCommunes, editCommuneCode],
  )

  const editMapCameraTarget = useMemo(() => {
    if (!editProvinceCode) return undefined
    return resolveProvinceCameraTarget(
      editProvinceCode,
      editSelectedCommune,
      editSelectedProvince
        ? provinceLabelsByCode[editSelectedProvince.code] || editSelectedProvince.name
        : undefined,
    )
  }, [editProvinceCode, editSelectedProvince, editSelectedCommune, provinceLabelsByCode])

  const editAreaAssessment = useMemo(
    () => assessAreaInput(editAreaValue, editAreaUnit),
    [editAreaValue, editAreaUnit],
  )

  const editAreaEquivalentHint = useMemo(
    () => formatAreaEquivalentHint(editAreaValue, editAreaUnit),
    [editAreaValue, editAreaUnit],
  )

  const editGpsMismatch = useMemo(
    () =>
      evaluateGpsAdministrativeMismatch({
        latitude: editLatitude,
        longitude: editLongitude,
        provinceCode: editProvinceCode,
        commune: editSelectedCommune,
      }),
    [editLatitude, editLongitude, editProvinceCode, editSelectedCommune],
  )

  const willTriggerReModeration = useMemo(() => {
    if (!productionArea) return false
    const communeChanged = editCommuneCode !== productionArea.commune_code
    const standardChanged =
      normalizeOptionalString(editFarmingStandard) !==
      normalizeOptionalString(productionArea.farming_standard)
    return communeChanged || standardChanged
  }, [productionArea, editCommuneCode, editFarmingStandard])

  const openEditModal = useCallback(
    (options?: { expandAdvanced?: boolean }) => {
      if (!productionArea) return
      setEditName(productionArea.name)
      setEditProvinceCode(storedProvinceCode)
      setEditCommuneCode(productionArea.commune_code)
      setEditAreaValue(String(productionArea.area_value ?? ''))
      setEditAreaUnit(productionArea.area_unit === 'm2' ? 'm2' : 'ha')
      setEditAreaConfirmed(false)
      setEditUnitTypoFixPending(false)
      setEditUnitTypoFixConfirmed(false)
      setEditStatus(productionArea.status)
      setEditIsStatsPublic(Boolean(productionArea.is_stats_public))
      setEditFarmingStandard(productionArea.farming_standard ?? '')
      setEditCertifiedAreaCode(productionArea.certified_area_code ?? '')
      setEditInternalCode(productionArea.internal_code ?? '')
      setEditLatitude(
        productionArea.exact_latitude !== null && productionArea.exact_latitude !== undefined
          ? String(productionArea.exact_latitude)
          : '',
      )
      setEditLongitude(
        productionArea.exact_longitude !== null && productionArea.exact_longitude !== undefined
          ? String(productionArea.exact_longitude)
          : '',
      )
      setEditShowAdvanced(Boolean(options?.expandAdvanced))
      setEditError(null)
      setEditFieldErrors({})
      setEditOpen(true)
    },
    [productionArea, storedProvinceCode],
  )

  const editParam = searchParams.get('edit')
  useEffect(() => {
    if (editParam !== '1' || loading || provincesLoading || !productionArea) return
    void Promise.resolve().then(() => {
      openEditModal()
      const next = new URLSearchParams(searchParams)
      next.delete('edit')
      setSearchParams(next, { replace: true })
    })
  }, [editParam, loading, provincesLoading, productionArea, openEditModal, searchParams, setSearchParams])

  const handleCloseEdit = () => {
    if (editSubmitting) return
    setEditOpen(false)
  }

  const clearEditFieldError = (key: string) => {
    setEditFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleEditSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!productionArea || editSubmitting) return

    const nextErrors: Record<string, string> = {}

    if (!editName.trim()) {
      nextErrors.name = 'Vui lòng nhập tên vùng trồng.'
    }
    if (!editProvinceCode) {
      nextErrors.province_code = 'Vui lòng chọn tỉnh/thành phố.'
    }
    if (!editCommuneCode) {
      nextErrors.commune_code = 'Vui lòng chọn xã/phường.'
    }

    if (!editAreaValue.trim()) {
      nextErrors.area_value = 'Vui lòng nhập diện tích.'
    } else if (editAreaAssessment.blockingError) {
      nextErrors.area_value = editAreaAssessment.blockingError
    } else if (editUnitTypoFixPending && !editUnitTypoFixConfirmed) {
      nextErrors.area_confirmation =
        'Vui lòng tích xác nhận việc sửa đơn vị từ ha sang m² trước khi lưu.'
    } else if (editAreaAssessment.requiresConfirmation && !editAreaConfirmed) {
      nextErrors.area_confirmation =
        'Vui lòng tích xác nhận lại diện tích bất thường trước khi lưu.'
    }

    const latTrimmed = editLatitude.trim()
    const lngTrimmed = editLongitude.trim()
    const hasLat = latTrimmed.length > 0
    const hasLng = lngTrimmed.length > 0

    if (hasLat !== hasLng) {
      if (!hasLat) nextErrors.exact_latitude = 'Vui lòng nhập đầy đủ cả vĩ độ và kinh độ.'
      if (!hasLng) nextErrors.exact_longitude = 'Vui lòng nhập đầy đủ cả vĩ độ và kinh độ.'
    } else if (hasLat && hasLng) {
      const latNum = Number(latTrimmed)
      const lngNum = Number(lngTrimmed)
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        nextErrors.exact_latitude = 'Vĩ độ hợp lệ nằm trong khoảng từ -90 đến 90.'
      }
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        nextErrors.exact_longitude = 'Kinh độ hợp lệ nằm trong khoảng từ -180 đến 180.'
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setEditFieldErrors(nextErrors)
      setEditError('Vui lòng kiểm tra lại các thông tin còn thiếu hoặc chưa hợp lệ.')
      if (
        (nextErrors.exact_latitude || nextErrors.exact_longitude) &&
        !editShowAdvanced
      ) {
        setEditShowAdvanced(true)
      }
      return
    }

    setEditSubmitting(true)
    setEditError(null)
    setEditFieldErrors({})

    const payload: UpdateProductionAreaPayload = {
      name: editName.trim(),
      commune_code: editCommuneCode,
      area_value: editAreaValue.trim(),
      area_unit: editAreaUnit,
      status: editStatus,
      is_stats_public: editIsStatsPublic,
      farming_standard: editFarmingStandard.trim() || null,
      certified_area_code: editCertifiedAreaCode.trim() || null,
      internal_code: editInternalCode.trim() || null,
    }

    if (hasLat && hasLng) {
      payload.exact_latitude = Number(latTrimmed)
      payload.exact_longitude = Number(lngTrimmed)
      if (editGpsMismatch.isMismatched) {
        payload.confirm_gps_override = true
      }
    } else if (hasStoredGps) {
      payload.exact_latitude = null
      payload.exact_longitude = null
    }

    try {
      const updated = await productionAreaService.updateProductionArea(productionArea.id, payload)
      setProductionArea(updated)
      setEditOpen(false)
      toast.success('Đã cập nhật thông tin vùng trồng.')
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể cập nhật vùng trồng. Vui lòng kiểm tra lại dữ liệu.',
      )
      setEditFieldErrors(parsed.fieldErrors)
      setEditError(parsed.message)
      if (parsed.fieldErrors.exact_latitude || parsed.fieldErrors.exact_longitude) {
        setEditShowAdvanced(true)
      }
    } finally {
      setEditSubmitting(false)
    }
  }

  // Loading & Error states
  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton variant="text" className="h-5 w-48" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-2">
            <Skeleton variant="text" className="h-8 w-64" />
            <Skeleton variant="text" className="h-4 w-48" />
          </div>
          <div className="flex gap-2">
            <Skeleton variant="rectangular" width={120} height={40} />
            <Skeleton variant="rectangular" width={150} height={40} />
          </div>
        </div>
        <Skeleton variant="rectangular" className="h-36 w-full" />
        <Skeleton variant="rectangular" className="h-48 w-full" />
      </div>
    )
  }

  if (error || !productionArea) {
    return (
      <div className="max-w-3xl space-y-5">
        <Link
          to="/farmer/production-areas"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-brand-primary)] hover:text-[var(--color-brand-dark)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay lại Vùng trồng của tôi</span>
        </Link>

        <Alert variant="error" title="Không tải được chi tiết vùng trồng">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>{error || 'Vùng trồng không tồn tại hoặc bạn không có quyền truy cập.'}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRetryPage}
              icon={<RefreshCw className="w-4 h-4" />}
              className="shrink-0"
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      </div>
    )
  }

  const isActive = productionArea.status === 'ACTIVE'
  const areaDisplay = formatAreaValueDisplay(productionArea.area_value, productionArea.area_unit)
  const locationDisplay = formatAreaLocationLabel(productionArea)

  return (
    <div className="space-y-6">
      {/* Điều hướng & Header gọn gàng */}
      <div className="space-y-3 border-b border-[#DFE7E2] pb-5">
        <Link
          to="/farmer/production-areas"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-brand-primary)] hover:text-[var(--color-brand-dark)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay lại Vùng trồng của tôi</span>
        </Link>

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <CropIconStack
              items={areaCropInputs}
              maxIcons={3}
              size="md"
              fallback="trees"
              muted={!isActive}
              className="mt-0.5"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight break-words">
                  {productionArea.name}
                </h1>
                <Badge variant={isActive ? 'success' : 'neutral'} size="md">
                  {isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                </Badge>
              </div>
              <p className="text-sm text-[var(--color-text-muted)] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <span>{locationDisplay}</span>
              </p>
              {areaCropSummaryLabel && (
                <p className="text-xs font-semibold text-[#087F5B]">
                  Cây đang canh tác: {areaCropSummaryLabel}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to={`/farming-solutions/ai?productionAreaId=${productionArea.id}`}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-[#E6F3EB] hover:bg-[#D7EEDF] border border-[#DFE7E2] text-sm font-semibold text-[#063D2C] transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              <span>Hỏi Meka AI</span>
            </Link>
            <Button
              type="button"
              variant="secondary"
              onClick={() => openEditModal()}
              icon={<Edit3 className="w-4 h-4" />}
              className="min-h-[42px]"
            >
              Chỉnh sửa
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleOpenDeleteModal}
              icon={<Trash2 className="w-4 h-4" />}
              className="min-h-[42px]"
            >
              Xóa vùng trồng
            </Button>
          </div>
        </div>
      </div>

      {/* Cảnh báo dữ liệu sai lệch — không tự đóng */}
      {showGpsMismatchAlert && (
        <Alert variant="warning" title="Vị trí GPS chưa khớp địa phương đã chọn">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span>
              Tọa độ GPS lưu cho khu vườn hiện nằm ngoài khu vực{' '}
              <strong>{locationDisplay}</strong>
              {storedGpsMismatch.distKm !== null
                ? ` (~${storedGpsMismatch.distKm} km)`
                : productionArea.gps_distance_from_commune_km !== null &&
                    productionArea.gps_distance_from_commune_km !== undefined
                  ? ` (~${Math.round(productionArea.gps_distance_from_commune_km)} km)`
                  : ''}
              . Bạn nên kiểm tra lại tỉnh/xã hoặc chấm lại vị trí trên bản đồ.
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openEditModal({ expandAdvanced: true })}
              className="shrink-0"
            >
              Kiểm tra &amp; sửa vị trí
            </Button>
          </div>
        </Alert>
      )}

      {showOversizedAreaAlert && (
        <Alert variant="warning" title="Diện tích đang vượt giới hạn 500 ha">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span>
              Diện tích hiện tại là <strong>{areaDisplay}</strong>, vượt quá mức tối đa 500 ha của
              hệ thống. Vui lòng mở chỉnh sửa để nhập lại số hecta đúng hoặc sửa lại đơn vị nếu lúc
              trước chọn nhầm từ m² sang ha.
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openEditModal()}
              className="shrink-0"
            >
              Kiểm tra &amp; sửa diện tích
            </Button>
          </div>
        </Alert>
      )}

      {/* Khối 1: Thông tin cơ bản (không lặp lại tên vườn, địa phương, trạng thái đã có ở Header) */}
      <Card>
        <CardHeader className="pb-3.5">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sprout className="w-5 h-5 text-[var(--color-brand-primary)]" aria-hidden="true" />
            <span>Thông tin cơ bản</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
            <div className="text-xs text-[var(--color-text-muted)]">Diện tích canh tác</div>
            <div className="mt-1 font-semibold text-base text-[var(--color-text-primary)]">
              {areaDisplay}
            </div>
            {!showOversizedAreaAlert && (
              <div className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                {formatAreaEquivalentHint(
                  String(productionArea.area_value ?? ''),
                  productionArea.area_unit === 'm2' ? 'm2' : 'ha',
                )}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
            <div className="text-xs text-[var(--color-text-muted)]">Tiêu chuẩn canh tác</div>
            <div className="mt-1 font-semibold text-sm text-[var(--color-text-primary)] break-words">
              {productionArea.farming_standard || 'Canh tác thường (chưa khai báo)'}
            </div>
          </div>

          <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
            <div className="text-xs text-[var(--color-text-muted)]">Mùa vụ đã ghi nhận</div>
            <div className="mt-1 font-semibold text-sm text-[var(--color-text-primary)]">
              {seasonsLoading
                ? 'Đang tải...'
                : seasonsTotal > 0
                  ? `${seasonsTotal} mùa vụ`
                  : 'Chưa có mùa vụ'}
            </div>
          </div>

          <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
            <div className="text-xs text-[var(--color-text-muted)]">Thống kê công khai</div>
            <div className="mt-1 flex items-center gap-1.5">
              <Badge variant={productionArea.is_stats_public ? 'success' : 'neutral'} size="sm">
                {productionArea.is_stats_public ? 'Đang chia sẻ' : 'Đang riêng tư'}
              </Badge>
            </div>
            <div className="mt-1 text-[11px] text-[var(--color-text-muted)]">
              GPS: {productionArea.is_gps_public ? 'Đang bật' : 'Riêng tư'}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Khối 2: Mùa vụ gắn với vùng trồng (Dữ liệu thật) */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar
              className="w-5 h-5 text-[var(--color-brand-primary)] shrink-0"
              aria-hidden="true"
            />
            <div>
              <CardTitle className="text-base">Mùa vụ gắn với vùng trồng</CardTitle>
              {!seasonsLoading && !seasonsError && (
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {seasonsTotal > 0
                    ? `${seasonsTotal} mùa vụ đã ghi nhận trên khu vườn này`
                    : 'Chưa có mùa vụ nào được tạo'}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {seasons.length > 0 && (
              <Link
                to={`/farmer/seasons?areaId=${productionArea.id}`}
                className="inline-flex items-center justify-center px-3 py-1.5 min-h-[36px] rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-white hover:bg-slate-50 text-xs font-medium text-[var(--color-text-secondary)] transition-colors"
              >
                Xem tại Quản lý mùa vụ
              </Link>
            )}
            <Link
              to={`/farmer/seasons?areaId=${productionArea.id}&tab=create`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-[var(--radius-md,8px)] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-[var(--color-brand-dark)] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lập mùa vụ mới</span>
            </Link>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          {seasonsLoading && (
            <div className="space-y-3" aria-label="Đang tải mùa vụ">
              <Skeleton variant="rectangular" className="h-16 w-full" />
              <Skeleton variant="rectangular" className="h-16 w-full" />
            </div>
          )}

          {!seasonsLoading && seasonsError && (
            <Alert variant="error" title="Không tải được mùa vụ">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span>{seasonsError}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleRetrySeasons}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {!seasonsLoading && !seasonsError && seasons.length === 0 && (
            <div className="p-6 rounded-[var(--radius-md,8px)] border border-dashed border-[var(--color-border-default)] bg-slate-50/60 text-center space-y-3">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">
                Khu vườn này chưa có mùa vụ nào.
              </p>
              <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
                Tạo mùa vụ để ghi nhận giống cây trồng, lịch thu hoạch và theo dõi nhật ký canh tác.
              </p>
              <div>
                <Link
                  to={`/farmer/seasons?areaId=${productionArea.id}&tab=create`}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary-hover)] text-white text-sm font-medium transition-colors"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Lập mùa vụ mới</span>
                </Link>
              </div>
            </div>
          )}

          {!seasonsLoading && !seasonsError && seasons.length > 0 && (
            <div className="space-y-3">
              {seasons.map((season) => {
                const statusMeta = SEASON_STATUS_META[season.status] ?? {
                  label: season.status,
                  variant: 'neutral' as BadgeVariant,
                }
                const cropTitle = [season.crop?.common_name || season.crop_name, season.variety]
                  .filter(Boolean)
                  .join(' — ')

                return (
                  <div
                    key={season.id}
                    className="p-4 rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <CropIconBadge
                        crop={{
                          slug: season.crop?.slug ?? null,
                          name: season.crop?.common_name || season.crop_name,
                          category: season.category,
                        }}
                        size="md"
                        fallback="sprout"
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm sm:text-base text-[var(--color-text-primary)]">
                            {season.season_name}
                          </span>
                          <Badge variant={statusMeta.variant} size="sm">
                            {statusMeta.label}
                          </Badge>
                        </div>
                        {cropTitle && (
                          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
                            Cây trồng: <span className="font-medium">{cropTitle}</span>
                          </p>
                        )}
                        <p className="text-xs text-[var(--color-text-muted)]">
                          Bắt đầu: {formatDateVi(season.start_date)} • Dự kiến thu hoạch:{' '}
                          {formatDateVi(season.expected_harvest_start)} –{' '}
                          {formatDateVi(season.expected_harvest_end)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {season.status !== 'CANCELLED' && (
                        <Link
                          to={`/farmer/logs?season_id=${season.id}`}
                          className="inline-flex items-center justify-center px-3 py-1.5 min-h-[36px] rounded-[var(--radius-md,8px)] border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 text-xs font-medium text-[var(--color-brand-dark)] transition-colors"
                        >
                          Ghi nhật ký
                        </Link>
                      )}
                      <Link
                        to={`/farmer/seasons?areaId=${productionArea.id}`}
                        className="inline-flex items-center justify-center px-3 py-1.5 min-h-[36px] rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-slate-50 hover:bg-slate-100 text-xs font-medium text-[var(--color-text-primary)] transition-colors"
                      >
                        Quản lý mùa vụ
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Khối 3: Nhật ký canh tác (dẫn lối trung thực) */}
      <Card>
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-heading font-semibold text-base text-[var(--color-text-primary)]">
                Nhật ký canh tác
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-0.5">
                Ghi chép tưới nước, bón phân và chăm sóc theo từng mùa vụ tại sổ nhật ký chung.
              </p>
            </div>
          </div>

          <Link
            to={`/farmer/logs?areaId=${productionArea.id}`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-white hover:bg-slate-50 text-sm font-medium text-[var(--color-text-primary)] transition-colors shrink-0"
          >
            <span>Mở Nhật ký canh tác</span>
          </Link>
        </CardContent>
      </Card>

      {/* Khối 4: Thông tin nâng cao & Vị trí GPS (mặc định thu gọn) */}
      <Card>
        <button
          type="button"
          id="toggle-detail-advanced-btn"
          aria-expanded={showAdvancedSection}
          aria-controls="detail-advanced-panel"
          onClick={() => setShowAdvancedSection((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer rounded-[var(--radius-md,8px)]"
        >
          <div>
            <div className="font-heading font-semibold text-base text-[var(--color-text-primary)]">
              Thông tin nâng cao &amp; Vị trí GPS
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-0.5">
              Tiêu chuẩn canh tác, mã vùng trồng và xem bản đồ tọa độ khi cần.
            </p>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-[var(--color-text-muted)] shrink-0 transition-transform ${
              showAdvancedSection ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showAdvancedSection && (
          <CardContent
            id="detail-advanced-panel"
            className="px-5 pb-5 pt-3 border-t border-[var(--color-border-subtle)] space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Mã số vùng trồng (MSVT)</div>
                <div className="mt-1 font-medium text-[var(--color-text-primary)] font-mono text-xs sm:text-sm">
                  {productionArea.certified_area_code || 'Chưa cập nhật'}
                </div>
              </div>

              <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Mã vùng trồng nội bộ</div>
                <div className="mt-1 font-medium text-[var(--color-text-primary)] font-mono text-xs sm:text-sm">
                  {productionArea.internal_code || 'Chưa cập nhật'}
                </div>
              </div>

              <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-xs text-[var(--color-text-muted)]">Tọa độ GPS</div>
                <div className="mt-1 font-medium text-[var(--color-text-primary)] font-mono text-xs">
                  {hasStoredGps
                    ? `${productionArea.exact_latitude}, ${productionArea.exact_longitude}`
                    : 'Chưa gắn GPS'}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--color-border-subtle)] space-y-3">
              {hasStoredGps ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowReadOnlyMap((prev) => !prev)}
                      icon={<MapPin className="w-4 h-4" />}
                    >
                      {showReadOnlyMap ? 'Ẩn bản đồ vị trí' : 'Xem bản đồ vị trí'}
                    </Button>

                    <a
                      href={`https://www.google.com/maps?q=${productionArea.exact_latitude},${productionArea.exact_longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--color-brand-primary)] hover:underline"
                    >
                      <span>Mở trên Google Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>

                  {showReadOnlyMap && (
                    <ProductionAreaMapPicker
                      latitude={productionArea.exact_latitude}
                      longitude={productionArea.exact_longitude}
                      readOnly
                      title={productionArea.name}
                      markerCropSlug={primaryMapCropSlug}
                      markerCropLabel={areaCropSummaryLabel}
                      height="260px"
                    />
                  )}
                </>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)] text-xs sm:text-sm text-[var(--color-text-muted)]">
                  <span>Khu vườn chưa có tọa độ GPS. Vị trí GPS không bắt buộc để canh tác.</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditModal({ expandAdvanced: true })}
                    className="shrink-0"
                  >
                    Thêm vị trí GPS
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Modal Chỉnh sửa */}
      <Modal
        isOpen={editOpen}
        onClose={handleCloseEdit}
        title="Chỉnh sửa thông tin vùng trồng"
        description="Cập nhật tên vườn, địa phương, diện tích hoặc các thông tin kỹ thuật khi cần."
        size="lg"
      >
        <form onSubmit={handleEditSave} noValidate className="space-y-4">
          {editError && (
            <Alert variant="error" title="Chưa thể lưu thay đổi">
              {editError}
            </Alert>
          )}

          {willTriggerReModeration && (
            <Alert variant="warning" title="Lưu ý duyệt lại nguồn cung">
              Khi đổi Xã/Phường hoặc Tiêu chuẩn canh tác, các tin nguồn cung đã đăng từ vùng trồng
              này sẽ chuyển về trạng thái chờ Admin duyệt lại.
            </Alert>
          )}

          <Input
            id="edit-area-name"
            label="Tên vùng trồng"
            required
            value={editName}
            onChange={(e) => {
              setEditName(e.target.value)
              clearEditFieldError('name')
            }}
            error={editFieldErrors.name}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="edit-province-select"
              label="Tỉnh / Thành phố"
              required
              value={editProvinceCode}
              onChange={(e) => {
                const nextCode = e.target.value
                setEditProvinceCode(nextCode)
                setEditCommuneCode('')
                clearEditFieldError('province_code')
                clearEditFieldError('commune_code')
                if (nextCode) setEditMapFocusTrigger((prev) => prev + 1)
              }}
              placeholder={provincesLoading ? 'Đang tải...' : 'Chọn tỉnh/thành phố'}
              disabled={provincesLoading || provinces.length === 0}
              error={editFieldErrors.province_code}
            >
              {provinces.map((province) => (
                <option key={province.code} value={province.code}>
                  {provinceLabelsByCode[province.code] || province.name}
                </option>
              ))}
            </Select>

            <Select
              id="edit-commune-select"
              label="Xã / Phường"
              required
              value={editCommuneCode}
              onChange={(e) => {
                const nextCode = e.target.value
                setEditCommuneCode(nextCode)
                clearEditFieldError('commune_code')
                if (nextCode) setEditMapFocusTrigger((prev) => prev + 1)
              }}
              placeholder={editProvinceCode ? 'Chọn xã/phường' : 'Chọn tỉnh/thành phố trước'}
              disabled={!editProvinceCode || editAvailableCommunes.length === 0}
              error={editFieldErrors.commune_code}
            >
              {editAvailableCommunes.map((commune) => (
                <option key={commune.code} value={commune.code}>
                  {commune.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
            <div className="sm:col-span-5">
              <Input
                id="edit-area-value"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                label="Diện tích"
                required
                value={editAreaValue}
                onChange={(e) => {
                  setEditAreaValue(e.target.value)
                  setEditAreaConfirmed(false)
                  setEditUnitTypoFixPending(false)
                  setEditUnitTypoFixConfirmed(false)
                  clearEditFieldError('area_value')
                  clearEditFieldError('area_confirmation')
                }}
                helperText={
                  !editFieldErrors.area_value && !editAreaAssessment.blockingError
                    ? editAreaEquivalentHint || undefined
                    : undefined
                }
                error={editFieldErrors.area_value || editAreaAssessment.blockingError || undefined}
              />
            </div>

            <div className="sm:col-span-3">
              <Select
                id="edit-area-unit"
                label="Đơn vị"
                required
                value={editAreaUnit}
                onChange={(e) => {
                  setEditAreaUnit(e.target.value as AreaUnit)
                  setEditAreaConfirmed(false)
                  setEditUnitTypoFixPending(false)
                  setEditUnitTypoFixConfirmed(false)
                  clearEditFieldError('area_value')
                  clearEditFieldError('area_unit')
                  clearEditFieldError('area_confirmation')
                }}
                error={editFieldErrors.area_unit}
              >
                {AREA_UNIT_OPTIONS.map((unitOption) => (
                  <option key={unitOption.value} value={unitOption.value}>
                    {unitOption.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-4">
              <Select
                id="edit-area-status"
                label="Trạng thái"
                required
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as ProductionAreaStatus)}
                error={editFieldErrors.status}
              >
                {AREA_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {(() => {
            const typoDetails = editAreaAssessment.canSuggestSwitchToM2
              ? formatUnitTypoFixDetails(editAreaAssessment.numericValue)
              : null
            if (!typoDetails) return null
            return (
              <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-red-50 border border-red-200 text-xs text-red-950 space-y-2.5">
                <div className="space-y-1 leading-relaxed">
                  <p className="font-semibold text-red-900">
                    Phân biệt quy đổi đơn vị và sửa lỗi nhập nhầm đơn vị:
                  </p>
                  <p>
                    • <strong>Quy đổi vật lý:</strong> {typoDetails.numFormatted} ha tương đương{' '}
                    <strong>{typoDetails.physicalM2Formatted} m²</strong> (vượt mức tối đa 500 ha).
                  </p>
                  <p>
                    • <strong>Sửa nhập nhầm đơn vị:</strong> Nếu thực tế khu vườn chỉ rộng{' '}
                    <strong>{typoDetails.numFormatted} m²</strong> (~
                    {typoDetails.correctedHaFormatted} ha) do lúc trước chọn nhầm đơn vị ha, bạn có
                    thể bấm nút dưới để giữ con số {typoDetails.numFormatted} và sửa đơn vị sang m²
                    (hoặc tự nhập lại số ha đúng ở ô Diện tích).
                  </p>
                </div>
                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditAreaUnit('m2')
                      setEditAreaConfirmed(false)
                      setEditUnitTypoFixPending(true)
                      setEditUnitTypoFixConfirmed(false)
                      clearEditFieldError('area_value')
                      clearEditFieldError('area_confirmation')
                    }}
                  >
                    Sửa đơn vị thành {typoDetails.numFormatted} m² (giữ số {typoDetails.numFormatted})
                  </Button>
                </div>
              </div>
            )
          })()}

          {editUnitTypoFixPending && (
            <Alert variant="warning" title="Xác nhận sửa lỗi chọn nhầm đơn vị (ha → m²)">
              <div className="space-y-2">
                <p>
                  Bạn vừa giữ nguyên con số <strong>{editAreaValue.trim()}</strong> và đổi đơn vị từ{' '}
                  <strong>ha</strong> sang <strong>m²</strong> ({editAreaEquivalentHint}). Đây là
                  thao tác sửa lại đơn vị đã nhập sai, không phải quy đổi diện tích vật lý.
                </p>
                <label className="flex items-start gap-2 cursor-pointer select-none font-medium text-amber-950">
                  <input
                    id="edit-confirm-unit-typo-fix"
                    type="checkbox"
                    checked={editUnitTypoFixConfirmed}
                    onChange={(e) => {
                      setEditUnitTypoFixConfirmed(e.target.checked)
                      clearEditFieldError('area_confirmation')
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[var(--color-brand-primary)]"
                  />
                  <span>
                    Tôi xác nhận diện tích thực tế của khu vườn là{' '}
                    <strong>{editAreaValue.trim()} m²</strong> (không phải {editAreaValue.trim()}{' '}
                    ha).
                  </span>
                </label>
                {editFieldErrors.area_confirmation && (
                  <p role="alert" className="text-xs font-semibold text-red-700">
                    {editFieldErrors.area_confirmation}
                  </p>
                )}
              </div>
            </Alert>
          )}

          {editAreaAssessment.requiresConfirmation && editAreaAssessment.warningTitle && (
            <Alert variant="warning" title={editAreaAssessment.warningTitle}>
              <div className="space-y-2">
                <p>{editAreaAssessment.warningMessage}</p>
                <label className="flex items-start gap-2 cursor-pointer select-none font-medium text-amber-950">
                  <input
                    id="edit-confirm-abnormal-area"
                    type="checkbox"
                    checked={editAreaConfirmed}
                    onChange={(e) => {
                      setEditAreaConfirmed(e.target.checked)
                      clearEditFieldError('area_confirmation')
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[var(--color-brand-primary)]"
                  />
                  <span>
                    Tôi xác nhận diện tích{' '}
                    <strong>
                      {editAreaValue.trim()} {formatAreaUnitLabel(editAreaUnit)}
                    </strong>{' '}
                    là đúng thực tế.
                  </span>
                </label>
                {editFieldErrors.area_confirmation && (
                  <p role="alert" className="text-xs font-semibold text-red-700">
                    {editFieldErrors.area_confirmation}
                  </p>
                )}
              </div>
            </Alert>
          )}

          {/* Quyền chia sẻ thống kê công khai */}
          <div className="rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
                <ShieldCheck
                  className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
                  aria-hidden="true"
                />
                <span>Quyền chia sẻ thống kê công khai</span>
              </div>
              <Badge variant={editIsStatsPublic ? 'success' : 'neutral'} size="sm">
                {editIsStatsPublic ? 'Đồng ý chia sẻ' : 'Đang riêng tư'}
              </Badge>
            </div>
            <label
              htmlFor="edit-area-is-stats-public"
              className="flex items-start gap-2.5 cursor-pointer select-none text-xs leading-relaxed"
            >
              <input
                id="edit-area-is-stats-public"
                type="checkbox"
                checked={editIsStatsPublic}
                onChange={(e) => setEditIsStatsPublic(e.target.checked)}
                disabled={editSubmitting}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--color-brand-primary)] focus:ring-[var(--color-brand-primary)]"
              />
              <span className="space-y-1">
                <span className="block font-medium text-[var(--color-text-primary)]">
                  Cho phép đóng góp vùng trồng này vào thống kê công khai cấp tỉnh/thành
                </span>
                <span className="block text-[var(--color-text-muted)]">
                  Khi bật, diện tích vùng trồng này mới được cộng gộp vào{' '}
                  <strong>thống kê vùng trồng cấp tỉnh/thành</strong> trên{' '}
                  <Link
                    to="/map"
                    className="font-semibold text-[#087F5B] hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Bản đồ nông nghiệp
                  </Link>
                  . Không hiển thị tên vườn hay tọa độ GPS (GPS luôn giữ riêng tư độc lập). Việc công bố tin
                  nguồn cung lên bản đồ được chọn riêng trên từng tin nguồn cung.
                </span>
              </span>
            </label>
          </div>

          {/* Thông tin nâng cao & GPS trong Modal (mặc định thu gọn) */}
          <div className="border border-[var(--color-border-default)] rounded-[var(--radius-md,8px)]">
            <button
              type="button"
              id="toggle-edit-advanced-btn"
              aria-expanded={editShowAdvanced}
              aria-controls="edit-advanced-panel"
              onClick={() => setEditShowAdvanced((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer rounded-[var(--radius-md,8px)]"
            >
              <div>
                <div className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Thông tin nâng cao &amp; Vị trí GPS (Tùy chọn)
                </div>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Tiêu chuẩn canh tác, mã vùng trồng và tọa độ GPS.
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform ${
                  editShowAdvanced ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {editShowAdvanced && (
              <div
                id="edit-advanced-panel"
                className="px-4 pb-4 pt-3 border-t border-[var(--color-border-subtle)] space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    id="edit-farming-standard"
                    label="Tiêu chuẩn canh tác"
                    value={editFarmingStandard}
                    onChange={(e) => {
                      setEditFarmingStandard(e.target.value)
                      clearEditFieldError('farming_standard')
                    }}
                    placeholder="VietGAP..."
                    error={editFieldErrors.farming_standard}
                  />

                  <Input
                    id="edit-certified-area-code"
                    label="Mã số vùng trồng (MSVT)"
                    value={editCertifiedAreaCode}
                    onChange={(e) => {
                      setEditCertifiedAreaCode(e.target.value)
                      clearEditFieldError('certified_area_code')
                    }}
                    error={editFieldErrors.certified_area_code}
                  />

                  <Input
                    id="edit-internal-code"
                    label="Mã vùng trồng nội bộ"
                    value={editInternalCode}
                    onChange={(e) => {
                      setEditInternalCode(e.target.value)
                      clearEditFieldError('internal_code')
                    }}
                    error={editFieldErrors.internal_code}
                  />
                </div>

                <div className="pt-2 border-t border-[var(--color-border-subtle)] space-y-3">
                  <div>
                    <span className="text-xs sm:text-sm font-semibold text-[#063D2C] block">
                      Vị trí tham chiếu vùng trồng (Không bắt buộc)
                    </span>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Một ghim chỉ đại diện cho vị trí tham chiếu của vườn (không đo ranh giới/diện tích) và luôn giữ riêng tư.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      id="edit-exact-latitude"
                      type="number"
                      step="any"
                      label="Vĩ độ (Latitude)"
                      value={editLatitude}
                      onChange={(e) => {
                        setEditLatitude(e.target.value)
                        clearEditFieldError('exact_latitude')
                      }}
                      error={editFieldErrors.exact_latitude}
                    />
                    <Input
                      id="edit-exact-longitude"
                      type="number"
                      step="any"
                      label="Kinh độ (Longitude)"
                      value={editLongitude}
                      onChange={(e) => {
                        setEditLongitude(e.target.value)
                        clearEditFieldError('exact_longitude')
                      }}
                      error={editFieldErrors.exact_longitude}
                    />
                  </div>

                  <GpsMismatchWarningBanner
                    id="edit-gps-mismatch-warning-banner"
                    buttonId="edit-pan-map-to-commune-btn"
                    isMismatched={editGpsMismatch.isMismatched}
                    distKm={editGpsMismatch.distKm}
                    communeName={editSelectedCommune?.name}
                    provinceName={
                      editSelectedProvince
                        ? provinceLabelsByCode[editSelectedProvince.code] ||
                          editSelectedProvince.name
                        : undefined
                    }
                    onPanMap={() => setEditMapFocusTrigger((prev) => prev + 1)}
                  />

                  <ProductionAreaMapPicker
                    latitude={editLatitude}
                    longitude={editLongitude}
                    onChange={(lat, lng) => {
                      setEditLatitude(lat)
                      setEditLongitude(lng)
                      clearEditFieldError('exact_latitude')
                      clearEditFieldError('exact_longitude')
                    }}
                    onClear={() => {
                      setEditLatitude('')
                      setEditLongitude('')
                      clearEditFieldError('exact_latitude')
                      clearEditFieldError('exact_longitude')
                    }}
                    centerCommune={editMapCameraTarget}
                    focusTrigger={editMapFocusTrigger}
                    title={editName.trim() || productionArea.name}
                    markerCropSlug={primaryMapCropSlug}
                    markerCropLabel={areaCropSummaryLabel}
                    height="270px"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCloseEdit}
              disabled={editSubmitting}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              loading={editSubmitting}
              loadingText="Đang lưu..."
              icon={<Save className="w-4 h-4" />}
            >
              Lưu thay đổi
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Xác nhận xóa vùng trồng */}
      <Modal
        isOpen={deleteOpen}
        onClose={handleCloseDeleteModal}
        title="Xác nhận xóa vùng trồng"
        size="md"
      >
        <div className="space-y-4">
          {deleteError && (
            <Alert variant="error" title="Không thể xóa vùng trồng">
              {deleteError}
            </Alert>
          )}

          {!seasonsLoading && !seasonsError && (seasonsTotal > 0 || seasons.length > 0) ? (
            <Alert variant="warning" title="Khu vườn đang có mùa vụ liên kết">
              Vùng trồng này đang có {seasonsTotal || seasons.length} mùa vụ nên chưa thể xóa trực
              tiếp. Bạn cần xóa các mùa vụ liên quan trước, hoặc chuyển trạng thái khu vườn sang{' '}
              <strong>Tạm ngưng</strong>.
            </Alert>
          ) : (
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Bạn có chắc chắn muốn xóa vùng trồng{' '}
              <strong className="text-[var(--color-text-primary)]">
                &ldquo;{productionArea.name}&rdquo;
              </strong>{' '}
              ({locationDisplay})? Hành động này không thể hoàn tác.
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCloseDeleteModal}
              disabled={deleteSubmitting}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              loading={deleteSubmitting}
              loadingText="Đang xóa..."
              disabled={
                !seasonsLoading && !seasonsError && (seasonsTotal > 0 || seasons.length > 0)
              }
              icon={<Trash2 className="w-4 h-4" />}
            >
              Xóa vùng trồng
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default ProductionAreaDetailPage
