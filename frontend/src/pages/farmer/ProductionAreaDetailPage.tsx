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
  MoreHorizontal,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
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
  resolveProductionAreaVisual,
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

  // Bản đồ xem nhanh chỉ tải khi người dùng bấm "Xem bản đồ"
  const [showReadOnlyMap, setShowReadOnlyMap] = useState(false)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const headerMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!headerMenuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenuOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [headerMenuOpen])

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

  const areaVisual = useMemo(
    () => resolveProductionAreaVisual(productionArea?.name, areaCropInputs, 3),
    [productionArea?.name, areaCropInputs],
  )

  // Strictly from real seasons only — never assign business crop or map pin from inferred area name
  const primaryMapCropSlug =
    areaVisual.source === 'seasons' ? (areaVisual.selection.visible[0]?.iconSlug ?? null) : null
  const areaCropSummaryLabel =
    areaVisual.source === 'seasons' && areaVisual.selection.visible.length > 0
      ? `${areaVisual.selection.visible.map((item) => item.label).join(', ')}${
          areaVisual.selection.overflowCount > 0 ? ` +${areaVisual.selection.overflowCount}` : ''
        }`
      : null
  const areaIconTitleOverride =
    areaVisual.source === 'area_name_hint' && areaVisual.hintCropName
      ? `${areaVisual.hintCropName} (minh họa theo tên vùng trồng — chưa có mùa vụ)`
      : undefined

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
  const equivalentAreaHint = !showOversizedAreaAlert
    ? formatAreaEquivalentHint(
        String(productionArea.area_value ?? ''),
        productionArea.area_unit === 'm2' ? 'm2' : 'ha',
      )
    : null
  const hasMultipleVisualCrops = areaVisual.selection.visible.length > 1

  return (
    <div className="space-y-5">
      {/* Điều hướng quay lại */}
      <Link
        to="/farmer/production-areas"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Quay lại Vùng trồng của tôi</span>
      </Link>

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

      {/* Hero Card gộp Nhận diện vùng trồng + 4 chỉ số tổng quan */}
      <section className="rounded-2xl border border-[#DFE7E2] bg-white shadow-[0_1px_4px_rgba(6,61,44,0.04)]">
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div
            className={`flex ${
              hasMultipleVisualCrops ? 'flex-col sm:flex-row' : 'flex-row'
            } items-start gap-4 min-w-0 flex-1`}
          >
            <CropIconStack
              items={areaVisual.items}
              maxIcons={3}
              size="lg"
              fallback="trees"
              muted={!isActive}
              titleOverride={areaIconTitleOverride}
            />

            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-xl sm:text-[26px] font-bold text-[#063D2C] tracking-[-0.02em] leading-snug break-words">
                  {productionArea.name}
                </h1>
                <Badge variant={isActive ? 'success' : 'neutral'} size="md">
                  {isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-[#52645C]">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <MapPin className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  <span className="break-words">{locationDisplay}</span>
                </span>

                {areaCropSummaryLabel && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E8F5EC] text-[#087F5B] text-xs font-semibold">
                    Cây đang canh tác: {areaCropSummaryLabel}
                  </span>
                )}

                {areaVisual.source === 'area_name_hint' && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F4F7F5] border border-dashed border-[#C7D7CE] text-[#52645C] text-xs font-medium">
                    Minh họa theo tên vườn · chưa có mùa vụ
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Hành động Header: Chỉnh sửa + menu ⋯ (Xóa vùng trồng tách riêng an toàn) */}
          <div className="flex items-center gap-2 shrink-0 self-start">
            <Button
              type="button"
              variant="secondary"
              onClick={() => openEditModal()}
              icon={<Edit3 className="w-4 h-4" />}
              className="min-h-[40px]"
            >
              Chỉnh sửa
            </Button>

            <div ref={headerMenuRef} className="relative">
              <button
                type="button"
                id="area-detail-more-btn"
                aria-label="Thao tác khác cho vùng trồng"
                aria-expanded={headerMenuOpen}
                aria-haspopup="menu"
                onClick={() => setHeaderMenuOpen((prev) => !prev)}
                className="w-10 h-10 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[#52645C] hover:text-[#063D2C] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>

              {headerMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white border border-[#DFE7E2] shadow-lg p-1.5 z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false)
                      handleOpenDeleteModal()
                    }}
                    className="w-full min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Xóa vùng trồng</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4 thông tin tổng quan tích hợp gọn dưới chân Hero Card */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-[#E5ECE8] bg-[#FAFAF7] rounded-b-2xl">
          <div className="px-4 py-3.5 sm:px-5 border-b lg:border-b-0 border-r border-[#E5ECE8] min-w-0">
            <div className="text-xs font-medium text-[#52645C]">Diện tích canh tác</div>
            <div className="mt-1 font-heading text-base font-bold text-[#063D2C] tabular-nums">
              {areaDisplay}
            </div>
            {equivalentAreaHint && (
              <div className="mt-0.5 text-[11px] leading-snug text-[#52645C] break-words">
                {equivalentAreaHint}
              </div>
            )}
          </div>

          <div className="px-4 py-3.5 sm:px-5 border-b lg:border-b-0 lg:border-r border-[#E5ECE8] min-w-0">
            <div className="text-xs font-medium text-[#52645C]">Mùa vụ đã ghi nhận</div>
            <div className="mt-1 font-heading text-base font-bold text-[#063D2C]">
              {seasonsLoading
                ? 'Đang tải...'
                : seasonsTotal > 0
                  ? `${seasonsTotal} mùa vụ`
                  : 'Chưa có mùa vụ'}
            </div>
          </div>

          <div className="px-4 py-3.5 sm:px-5 border-r border-[#E5ECE8] min-w-0">
            <div className="text-xs font-medium text-[#52645C]">Tiêu chuẩn canh tác</div>
            <div className="mt-1 font-semibold text-sm sm:text-[15px] text-[#063D2C] break-words">
              {productionArea.farming_standard || 'Canh tác thường'}
            </div>
          </div>

          <div className="px-4 py-3.5 sm:px-5 min-w-0">
            <div className="text-xs font-medium text-[#52645C]">Thống kê công khai</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge variant={productionArea.is_stats_public ? 'success' : 'neutral'} size="sm">
                {productionArea.is_stats_public ? 'Đang chia sẻ' : 'Đang riêng tư'}
              </Badge>
              <span className="text-[11px] text-[#52645C]">
                GPS: {productionArea.is_gps_public ? 'Đang bật' : 'Riêng tư'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Bố cục chính 2 cột 8/4 đồng bộ Farmer Portal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* CỘT TRÁI (8/12) — Quản lý canh tác: Mùa vụ + Nhật ký */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* Mùa vụ gắn với vùng trồng */}
          <Card className="rounded-2xl border-[#DFE7E2]">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <CardTitle className="text-base text-[#063D2C]">
                    Mùa vụ gắn với vùng trồng
                  </CardTitle>
                  {!seasonsLoading && !seasonsError && (
                    <p className="text-xs text-[#52645C] mt-0.5">
                      {seasonsTotal > 0
                        ? `${seasonsTotal} mùa vụ đã ghi nhận trên khu vườn này`
                        : 'Chưa có mùa vụ nào được tạo'}
                    </p>
                  )}
                </div>
              </div>

              {/* Chỉ hiện nút trên header khi đã có mùa vụ (khi 0 mùa vụ chỉ giữ DUY NHẤT 1 CTA trong Empty State) */}
              {!seasonsLoading && !seasonsError && seasons.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    to={`/farmer/seasons?areaId=${productionArea.id}`}
                    className="inline-flex items-center justify-center px-3 py-1.5 min-h-[36px] rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-xs font-semibold text-[#172B24] transition-colors"
                  >
                    Xem tất cả
                  </Link>
                  {isActive && (
                    <Link
                      to={`/farmer/seasons?areaId=${productionArea.id}&tab=create`}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-xs font-semibold transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lập mùa vụ mới</span>
                    </Link>
                  )}
                </div>
              )}
            </CardHeader>

            <CardContent className="p-5">
              {seasonsLoading && (
                <div className="space-y-3" aria-label="Đang tải mùa vụ">
                  <Skeleton variant="rectangular" className="h-16 w-full rounded-xl" />
                  <Skeleton variant="rectangular" className="h-16 w-full rounded-xl" />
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
                <div className="px-5 py-7 rounded-2xl border border-dashed border-[#CBEAD5] bg-[#F7FBF8] text-center flex flex-col items-center gap-2.5">
                  <CropIconStack
                    items={areaVisual.items}
                    maxIcons={1}
                    size="lg"
                    fallback="trees"
                    muted={!isActive}
                    titleOverride={areaIconTitleOverride}
                  />
                  <h3 className="font-heading text-base font-bold text-[#063D2C] mt-1">
                    {isActive
                      ? 'Khu vườn đã sẵn sàng — bắt đầu mùa vụ đầu tiên'
                      : 'Vùng trồng đang tạm ngưng'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#52645C] max-w-md leading-relaxed">
                    {isActive
                      ? 'Tạo mùa vụ để theo dõi giống cây trồng, lịch chăm sóc và thời gian thu hoạch ngay trên khu vườn này.'
                      : 'Kích hoạt lại trạng thái Đang hoạt động trong phần Chỉnh sửa để bắt đầu lập mùa vụ mới.'}
                  </p>
                  <div className="pt-1.5">
                    {isActive ? (
                      <Link
                        to={`/farmer/seasons?areaId=${productionArea.id}&tab=create`}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#087F5B] hover:bg-[#06694B] text-white text-sm font-semibold transition-colors shadow-[0_3px_10px_rgba(8,127,91,0.18)]"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Lập mùa vụ mới</span>
                      </Link>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditModal()}
                        icon={<Edit3 className="w-3.5 h-3.5" />}
                      >
                        Mở Chỉnh sửa để kích hoạt
                      </Button>
                    )}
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
                    const expectedYieldNum = Number(season.expected_yield_kg)
                    const yieldLabel =
                      Number.isFinite(expectedYieldNum) && expectedYieldNum > 0
                        ? ` · Ước tính ${new Intl.NumberFormat('vi-VN', {
                            maximumFractionDigits: 2,
                          }).format(expectedYieldNum)} kg`
                        : ''

                    return (
                      <div
                        key={season.id}
                        className="p-4 rounded-xl border border-[#DFE7E2] bg-white hover:border-[#087F5B]/50 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5"
                      >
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
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-sm sm:text-[15px] text-[#063D2C]">
                                {season.season_name}
                              </span>
                              <Badge variant={statusMeta.variant} size="sm">
                                {statusMeta.label}
                              </Badge>
                            </div>
                            {cropTitle && (
                              <p className="text-xs sm:text-[13px] text-[#172B24]">
                                {cropTitle}
                                <span className="text-[#52645C]">{yieldLabel}</span>
                              </p>
                            )}
                            <p className="text-xs text-[#52645C]">
                              Bắt đầu: <strong className="text-[#172B24]">{formatDateVi(season.start_date)}</strong>
                              {' · '}Thu hoạch dự kiến:{' '}
                              <strong className="text-[#172B24]">
                                {formatDateVi(season.expected_harvest_start)} –{' '}
                                {formatDateVi(season.expected_harvest_end)}
                              </strong>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {season.status !== 'CANCELLED' && (
                            <Link
                              to={`/farmer/logs?season_id=${season.id}`}
                              className="flex-1 sm:flex-none inline-flex items-center justify-center px-3 py-1.5 min-h-[36px] rounded-xl border border-[#CBEAD5] bg-[#E8F5EC] hover:bg-[#D7EEDF] text-xs font-semibold text-[#063D2C] transition-colors"
                            >
                              Ghi nhật ký
                            </Link>
                          )}
                          <Link
                            to={`/farmer/seasons?areaId=${productionArea.id}`}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center px-3 py-1.5 min-h-[36px] rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-xs font-semibold text-[#172B24] transition-colors"
                          >
                            Quản lý
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Nhật ký canh tác gọn gàng ngay dưới Mùa vụ */}
          <Card className="rounded-2xl border-[#DFE7E2]">
            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] border border-[#CBEAD5] text-[#087F5B] flex items-center justify-center shrink-0">
                  <ClipboardList className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-heading font-bold text-[15px] text-[#063D2C]">
                    Nhật ký canh tác
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[#52645C] mt-0.5">
                    {seasons.length > 0
                      ? 'Ghi chép tưới nước, bón phân và chăm sóc theo từng mùa vụ.'
                      : 'Sẵn sàng ghi chép tưới bón ngay sau khi bạn lập mùa vụ đầu tiên.'}
                  </p>
                </div>
              </div>

              <Link
                to={`/farmer/logs?areaId=${productionArea.id}`}
                className="inline-flex items-center justify-center px-3.5 py-2 min-h-[38px] rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-xs sm:text-sm font-semibold text-[#063D2C] transition-colors shrink-0"
              >
                Mở Nhật ký canh tác
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* CỘT PHẢI (4/12) — Thông tin vùng trồng: Vị trí GPS (tải khi bấm) + Thông tin kỹ thuật */}
        <div className="lg:col-span-4 space-y-5 min-w-0">
          {/* Card Vị trí khu vườn — KHÔNG render bản đồ mặc định */}
          <Card className="rounded-2xl border-[#DFE7E2]">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <CardTitle className="text-base text-[#063D2C]">Vị trí khu vườn</CardTitle>
                  <p className="text-xs text-[#52645C] mt-0.5">
                    {hasStoredGps ? 'Đã gắn tọa độ tham chiếu' : 'Chưa gắn tọa độ GPS'}
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 pt-3.5 space-y-3.5">
              <div className="rounded-xl bg-[#FAFAF7] border border-[#E5ECE8] p-3.5 space-y-2 text-xs">
                <div>
                  <span className="text-[#52645C] block">Địa chỉ hành chính</span>
                  <span className="font-semibold text-[#063D2C] text-[13px] mt-0.5 block break-words">
                    {locationDisplay}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5ECE8]">
                  <Badge variant={hasStoredGps ? 'info' : 'neutral'} size="sm">
                    {hasStoredGps ? 'Có tọa độ GPS' : 'Chưa có GPS'}
                  </Badge>
                  <span className="text-[#52645C] font-medium">
                    {productionArea.is_gps_public ? 'GPS đang bật' : 'GPS luôn giữ riêng tư'}
                  </span>
                </div>

                {hasStoredGps && (
                  <div className="pt-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11.5px] font-semibold text-[#063D2C]">
                      {Number(productionArea.exact_latitude).toFixed(5)},{' '}
                      {Number(productionArea.exact_longitude).toFixed(5)}
                    </span>
                    <a
                      href={`https://www.google.com/maps?q=${productionArea.exact_latitude},${productionArea.exact_longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#087F5B] hover:underline shrink-0"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>

              {hasStoredGps ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      id="toggle-area-gps-map-btn"
                      variant={showReadOnlyMap ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => setShowReadOnlyMap((prev) => !prev)}
                      icon={<MapPin className="w-3.5 h-3.5" />}
                      className="min-h-[38px]"
                    >
                      {showReadOnlyMap ? 'Ẩn bản đồ' : 'Xem bản đồ'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditModal({ expandAdvanced: true })}
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                      className="min-h-[38px]"
                    >
                      Sửa vị trí
                    </Button>
                  </div>

                  {showReadOnlyMap && (
                    <div className="pt-1">
                      <ProductionAreaMapPicker
                        latitude={productionArea.exact_latitude}
                        longitude={productionArea.exact_longitude}
                        readOnly
                        title={productionArea.name}
                        markerCropSlug={primaryMapCropSlug}
                        markerCropLabel={areaCropSummaryLabel}
                        height="220px"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-[#52645C] leading-relaxed">
                    Vị trí GPS không bắt buộc để lập mùa vụ hay ghi nhật ký canh tác.
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditModal({ expandAdvanced: true })}
                    icon={<MapPin className="w-3.5 h-3.5" />}
                    className="w-full min-h-[38px]"
                  >
                    Bổ sung vị trí
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card Thông tin kỹ thuật */}
          <Card className="rounded-2xl border-[#DFE7E2]">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#E8F5EC] text-[#087F5B] inline-flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <CardTitle className="text-base text-[#063D2C]">Thông tin kỹ thuật</CardTitle>
                  <p className="text-xs text-[#52645C] mt-0.5">Mã vùng trồng &amp; quyền riêng tư</p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 pt-2">
              <dl className="divide-y divide-[#E5ECE8] text-xs sm:text-[13px]">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#52645C]">Mã số vùng trồng (MSVT)</dt>
                  <dd className="font-mono font-semibold text-[#063D2C] text-right">
                    {productionArea.certified_area_code || 'Chưa cập nhật'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#52645C]">Mã nội bộ</dt>
                  <dd className="font-mono font-semibold text-[#063D2C] text-right">
                    {productionArea.internal_code || 'Chưa cập nhật'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#52645C]">Thống kê cấp tỉnh</dt>
                  <dd className="font-semibold text-[#063D2C] text-right">
                    {productionArea.is_stats_public ? 'Đang đóng góp' : 'Đang riêng tư'}
                  </dd>
                </div>
                <div className="pt-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#52645C]">Tọa độ GPS</dt>
                  <dd className="font-semibold text-[#063D2C] text-right">
                    {productionArea.is_gps_public ? 'Đang bật' : 'Luôn riêng tư'}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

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
