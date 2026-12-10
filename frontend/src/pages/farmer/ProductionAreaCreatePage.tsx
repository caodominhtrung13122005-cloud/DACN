import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronDown,
  MapPin,
  Save,
  ShieldCheck,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
  useToast,
} from '../../components/ui'
import { useAuth } from '../../features/auth'
import { GpsMismatchWarningBanner } from '../../features/farming/components/GpsMismatchWarningBanner'
import { ProductionAreaMapPicker } from '../../features/farming/components/ProductionAreaMapPicker'
import { useSouthernProvinces } from '../../features/farming/hooks/useSouthernProvinces'
import {
  AREA_UNIT_OPTIONS,
  assessAreaInput,
  formatAreaEquivalentHint,
  formatAreaUnitLabel,
  formatUnitTypoFixDetails,
} from '../../features/farming/utils/productionAreaUtils'
import {
  evaluateGpsAdministrativeMismatch,
  resolveProvinceCameraTarget,
} from '../../features/farming/utils/southernVietnamGeo'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { AreaUnit, CreateProductionAreaPayload } from '../../types/productionArea'
import { parseApiValidationError } from '../../utils/apiError'

export function ProductionAreaCreatePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const toast = useToast()
  const { user } = useAuth()
  const {
    provinces,
    provinceLabelsByCode,
    loading: provincesLoading,
    error: provincesError,
  } = useSouthernProvinces()

  const prefillAreaValue = (() => {
    const raw = searchParams.get('area_value')
    if (!raw) return ''
    const num = Number(raw)
    return Number.isFinite(num) && num > 0 ? String(num) : ''
  })()
  const prefillAreaUnit: AreaUnit = searchParams.get('area_unit') === 'm2' ? 'm2' : 'ha'

  // Trường bắt buộc mặc định (không tự chọn tỉnh/xã đầu tiên)
  const [name, setName] = useState('')
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('')
  const [selectedCommuneCode, setSelectedCommuneCode] = useState('')
  const [areaValue, setAreaValue] = useState(prefillAreaValue)
  const [areaUnit, setAreaUnit] = useState<AreaUnit>(prefillAreaUnit)
  const [areaConfirmed, setAreaConfirmed] = useState(false)
  const [unitTypoFixPending, setUnitTypoFixPending] = useState(false)
  const [unitTypoFixConfirmed, setUnitTypoFixConfirmed] = useState(false)
  const [isStatsPublic, setIsStatsPublic] = useState(false)

  // Thông tin nâng cao: mở sẵn trên desktop (lg+), thu gọn mặc định trên mobile để không che nút Lưu
  const [showAdvanced, setShowAdvanced] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  )
  const [farmingStandard, setFarmingStandard] = useState('')
  const [certifiedAreaCode, setCertifiedAreaCode] = useState('')
  const [internalCode, setInternalCode] = useState('')
  const [exactLatitude, setExactLatitude] = useState('')
  const [exactLongitude, setExactLongitude] = useState('')
  const [mapFocusTrigger, setMapFocusTrigger] = useState(0)

  // Trạng thái submit & lỗi
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [profileBlocked, setProfileBlocked] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const isProfileIncomplete = user?.is_profile_completed === false || profileBlocked

  const selectedProvince = useMemo(
    () => provinces.find((province) => province.code === selectedProvinceCode) ?? null,
    [provinces, selectedProvinceCode],
  )

  const availableCommunes = useMemo(
    () => selectedProvince?.communes ?? [],
    [selectedProvince],
  )

  const selectedCommune = useMemo(
    () => availableCommunes.find((commune) => commune.code === selectedCommuneCode) ?? null,
    [availableCommunes, selectedCommuneCode],
  )

  const mapCameraTarget = useMemo(() => {
    if (!selectedProvinceCode) return undefined
    return resolveProvinceCameraTarget(
      selectedProvinceCode,
      selectedCommune,
      selectedProvince ? provinceLabelsByCode[selectedProvince.code] || selectedProvince.name : undefined,
    )
  }, [selectedProvinceCode, selectedProvince, selectedCommune, provinceLabelsByCode])

  const areaAssessment = useMemo(
    () => assessAreaInput(areaValue, areaUnit),
    [areaValue, areaUnit],
  )

  const areaEquivalentHint = useMemo(
    () => formatAreaEquivalentHint(areaValue, areaUnit),
    [areaValue, areaUnit],
  )

  const gpsMismatch = useMemo(
    () =>
      evaluateGpsAdministrativeMismatch({
        latitude: exactLatitude,
        longitude: exactLongitude,
        provinceCode: selectedProvinceCode,
        commune: selectedCommune,
      }),
    [exactLatitude, exactLongitude, selectedProvinceCode, selectedCommune],
  )

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleProvinceChange = (nextProvinceCode: string) => {
    setSelectedProvinceCode(nextProvinceCode)
    setSelectedCommuneCode('')
    clearFieldError('province_code')
    clearFieldError('commune_code')
    if (nextProvinceCode) {
      setMapFocusTrigger((prev) => prev + 1)
    }
  }

  const handleCommuneChange = (nextCommuneCode: string) => {
    setSelectedCommuneCode(nextCommuneCode)
    clearFieldError('commune_code')
    if (nextCommuneCode) {
      setMapFocusTrigger((prev) => prev + 1)
    }
  }

  const handleAreaValueChange = (nextValue: string) => {
    setAreaValue(nextValue)
    setAreaConfirmed(false)
    setUnitTypoFixPending(false)
    setUnitTypoFixConfirmed(false)
    clearFieldError('area_value')
    clearFieldError('area_confirmation')
  }

  const handleAreaUnitChange = (nextUnit: AreaUnit, fromTypoFix = false) => {
    setAreaUnit(nextUnit)
    setAreaConfirmed(false)
    setUnitTypoFixPending(fromTypoFix)
    setUnitTypoFixConfirmed(false)
    clearFieldError('area_value')
    clearFieldError('area_unit')
    clearFieldError('area_confirmation')
  }

  const handleClearGps = () => {
    setExactLatitude('')
    setExactLongitude('')
    clearFieldError('exact_latitude')
    clearFieldError('exact_longitude')
  }

  const handlePanMapToSelectedArea = () => {
    setMapFocusTrigger((prev) => prev + 1)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || isProfileIncomplete) return

    const nextErrors: Record<string, string> = {}

    if (!name.trim()) {
      nextErrors.name = 'Vui lòng nhập tên vùng trồng.'
    }

    if (!selectedProvinceCode) {
      nextErrors.province_code = 'Vui lòng chọn tỉnh/thành phố.'
    }

    if (!selectedCommuneCode) {
      nextErrors.commune_code = 'Vui lòng chọn xã/phường.'
    }

    if (!areaValue.trim()) {
      nextErrors.area_value = 'Vui lòng nhập diện tích.'
    } else if (areaAssessment.blockingError) {
      nextErrors.area_value = areaAssessment.blockingError
    } else if (unitTypoFixPending && !unitTypoFixConfirmed) {
      nextErrors.area_confirmation =
        'Vui lòng tích xác nhận việc sửa đơn vị từ ha sang m² trước khi lưu.'
    } else if (areaAssessment.requiresConfirmation && !areaConfirmed) {
      nextErrors.area_confirmation =
        'Vui lòng tích xác nhận lại diện tích bất thường trước khi lưu.'
    }

    const latTrimmed = exactLatitude.trim()
    const lngTrimmed = exactLongitude.trim()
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
      setFieldErrors(nextErrors)
      setSubmitError('Vui lòng kiểm tra lại các thông tin còn thiếu hoặc chưa hợp lệ.')
      if (
        (nextErrors.exact_latitude || nextErrors.exact_longitude) &&
        !showAdvanced
      ) {
        setShowAdvanced(true)
      }
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    setFieldErrors({})

    const payload: CreateProductionAreaPayload = {
      name: name.trim(),
      commune_code: selectedCommuneCode,
      area_value: areaValue.trim(),
      area_unit: areaUnit,
      is_gps_public: false,
      is_stats_public: isStatsPublic,
    }

    if (farmingStandard.trim()) payload.farming_standard = farmingStandard.trim()
    if (certifiedAreaCode.trim()) payload.certified_area_code = certifiedAreaCode.trim()
    if (internalCode.trim()) payload.internal_code = internalCode.trim()

    if (hasLat && hasLng) {
      payload.exact_latitude = Number(latTrimmed)
      payload.exact_longitude = Number(lngTrimmed)
      if (gpsMismatch.isMismatched) {
        payload.confirm_gps_override = true
      }
    }

    try {
      const created = await productionAreaService.createProductionArea(payload)
      toast.success('Đã thêm vùng trồng mới.')
      navigate(`/farmer/production-areas/${created.id}`, { replace: true })
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { status?: number } }).response?.status
          : undefined

      if (status === 403) {
        setProfileBlocked(true)
        setSubmitError(null)
        return
      }

      const parsed = parseApiValidationError(
        err,
        'Không thể lưu vùng trồng. Vui lòng kiểm tra lại dữ liệu.',
      )
      setFieldErrors(parsed.fieldErrors)
      setSubmitError(parsed.message)
      if (parsed.fieldErrors.exact_latitude || parsed.fieldErrors.exact_longitude) {
        setShowAdvanced(true)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & nút quay lại */}
      <div className="space-y-2 border-b border-slate-200/80 pb-5">
        <Link
          to="/farmer/production-areas"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay lại Vùng trồng của tôi</span>
        </Link>
        <h1 className="font-heading text-2xl sm:text-[30px] font-extrabold text-[#063D2C] tracking-[-0.02em]">
          Thêm vùng trồng mới
        </h1>
        <p className="text-sm text-slate-600">
          Thiết lập thông tin khu vườn để bắt đầu quản lý mùa vụ. Cột trái là thông tin khu vườn, cột phải là vị trí tham chiếu trên bản đồ (không bắt buộc).
        </p>
      </div>

      {/* Nhắc hoàn thiện hồ sơ khi bị chặn hoặc hồ sơ chưa đủ */}
      {isProfileIncomplete && (
        <Alert variant="warning" title="Cần hoàn thiện hồ sơ nông trại trước khi thêm vùng trồng">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>
              Tài khoản của bạn chưa cập nhật đầy đủ thông tin nông trại nên chưa thể lưu vùng
              trồng mới.
            </span>
            <Link
              to="/farmer/profile"
              className="inline-flex items-center justify-center px-4 py-2 min-h-[40px] rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs sm:text-sm font-semibold transition-colors shrink-0"
            >
              Hoàn thiện hồ sơ
            </Link>
          </div>
        </Alert>
      )}

      {provincesError && (
        <Alert variant="error" title="Không tải được danh sách tỉnh/xã">
          {provincesError}
        </Alert>
      )}

      {submitError && (
        <Alert variant="error" title="Chưa thể lưu vùng trồng">
          {submitError}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Desktop 2-Column Layout: Left (Basic + Additional + Privacy) | Right (Leaflet GPS Map) */}
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-6 ${
            showAdvanced ? 'items-stretch' : 'items-start'
          }`}
        >
          {/* LEFT COLUMN (6/12): Thông tin cơ bản + Chia sẻ thống kê */}
          <div className="lg:col-span-6 space-y-5">
            <Card className="rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div className="pb-3 border-b border-slate-100">
                  <h2 className="font-heading font-bold text-base sm:text-[17px] text-[#063D2C]">
                    Thông tin cơ bản
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Các trường có dấu (*) là bắt buộc để khởi tạo khu vườn.
                  </p>
                </div>
            <Input
              id="area-name"
              label="Tên vùng trồng"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                clearFieldError('name')
              }}
              placeholder="Ví dụ: Vườn xoài Cát Chu"
              error={fieldErrors.name}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                id="province-select"
                label="Tỉnh / Thành phố"
                required
                value={selectedProvinceCode}
                onChange={(e) => handleProvinceChange(e.target.value)}
                placeholder={provincesLoading ? 'Đang tải danh sách...' : 'Chọn tỉnh/thành phố'}
                disabled={provincesLoading || provinces.length === 0}
                error={fieldErrors.province_code}
              >
                {provinces.map((province) => (
                  <option key={province.code} value={province.code}>
                    {provinceLabelsByCode[province.code] || province.name}
                  </option>
                ))}
              </Select>

              <Select
                id="commune-select"
                label="Xã / Phường"
                required
                value={selectedCommuneCode}
                onChange={(e) => handleCommuneChange(e.target.value)}
                placeholder={
                  selectedProvinceCode ? 'Chọn xã/phường' : 'Chọn tỉnh/thành phố trước'
                }
                disabled={!selectedProvinceCode || availableCommunes.length === 0}
                error={fieldErrors.commune_code}
              >
                {availableCommunes.map((commune) => (
                  <option key={commune.code} value={commune.code}>
                    {commune.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <div className="sm:col-span-7">
                  <Input
                    id="area-value"
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    label="Diện tích"
                    required
                    value={areaValue}
                    onChange={(e) => handleAreaValueChange(e.target.value)}
                    placeholder="Ví dụ: 2.5"
                    helperText={
                      !fieldErrors.area_value && !areaAssessment.blockingError
                        ? areaEquivalentHint || 'Nhập số lớn hơn 0.'
                        : undefined
                    }
                    error={fieldErrors.area_value || areaAssessment.blockingError || undefined}
                  />
                </div>

                <div className="sm:col-span-5">
                  <Select
                    id="area-unit"
                    label="Đơn vị"
                    required
                    value={areaUnit}
                    onChange={(e) => handleAreaUnitChange(e.target.value as AreaUnit)}
                    error={fieldErrors.area_unit}
                  >
                    {AREA_UNIT_OPTIONS.map((unitOption) => (
                      <option key={unitOption.value} value={unitOption.value}>
                        {unitOption.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Phân biệt quy đổi đơn vị và sửa lỗi nhập nhầm đơn vị khi > 500 ha */}
              {(() => {
                const typoDetails = areaAssessment.canSuggestSwitchToM2
                  ? formatUnitTypoFixDetails(areaAssessment.numericValue)
                  : null
                if (!typoDetails) return null
                return (
                  <div className="p-3.5 rounded-[var(--radius-md,8px)] bg-red-50 border border-red-200 text-xs sm:text-sm text-red-950 space-y-2.5">
                    <div className="space-y-1 leading-relaxed">
                      <p className="font-semibold text-red-900">
                        Phân biệt quy đổi đơn vị và sửa lỗi nhập nhầm đơn vị:
                      </p>
                      <p>
                        • <strong>Quy đổi vật lý:</strong> {typoDetails.numFormatted} ha tương đương{' '}
                        <strong>{typoDetails.physicalM2Formatted} m²</strong> (vượt mức tối đa 500
                        ha).
                      </p>
                      <p>
                        • <strong>Sửa nhập nhầm đơn vị:</strong> Nếu thực tế khu vườn chỉ rộng{' '}
                        <strong>{typoDetails.numFormatted} m²</strong> (~
                        {typoDetails.correctedHaFormatted} ha) do chọn nhầm đơn vị ha, hãy bấm nút
                        bên dưới để giữ con số {typoDetails.numFormatted} và sửa đơn vị sang m²
                        (hoặc tự nhập lại số ha đúng).
                      </p>
                    </div>
                    <div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleAreaUnitChange('m2', true)}
                      >
                        Sửa đơn vị thành {typoDetails.numFormatted} m² (giữ số{' '}
                        {typoDetails.numFormatted})
                      </Button>
                    </div>
                  </div>
                )
              })()}

              {unitTypoFixPending && (
                <Alert variant="warning" title="Xác nhận sửa lỗi chọn nhầm đơn vị (ha → m²)">
                  <div className="space-y-2">
                    <p>
                      Bạn vừa giữ nguyên con số <strong>{areaValue.trim()}</strong> và đổi đơn vị từ{' '}
                      <strong>ha</strong> sang <strong>m²</strong> ({areaEquivalentHint}). Đây là
                      thao tác sửa lại đơn vị đã chọn nhầm, không phải quy đổi diện tích vật lý.
                    </p>
                    <label className="flex items-start gap-2.5 cursor-pointer select-none font-medium text-amber-950">
                      <input
                        id="confirm-unit-typo-fix"
                        type="checkbox"
                        checked={unitTypoFixConfirmed}
                        onChange={(e) => {
                          setUnitTypoFixConfirmed(e.target.checked)
                          clearFieldError('area_confirmation')
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[var(--color-brand-primary)]"
                      />
                      <span>
                        Tôi xác nhận diện tích thực tế của khu vườn là{' '}
                        <strong>{areaValue.trim()} m²</strong> (không phải {areaValue.trim()} ha).
                      </span>
                    </label>
                    {fieldErrors.area_confirmation && (
                      <p role="alert" className="text-xs font-semibold text-red-700">
                        {fieldErrors.area_confirmation}
                      </p>
                    )}
                  </div>
                </Alert>
              )}

              {/* Cảnh báo + checkbox xác nhận cho diện tích bất thường (50–500 ha hoặc < 50 m²) */}
              {areaAssessment.requiresConfirmation && areaAssessment.warningTitle && (
                <Alert variant="warning" title={areaAssessment.warningTitle}>
                  <div className="space-y-2.5">
                    <p>{areaAssessment.warningMessage}</p>
                    <label className="flex items-start gap-2.5 cursor-pointer select-none font-medium text-amber-950">
                      <input
                        id="confirm-abnormal-area"
                        type="checkbox"
                        checked={areaConfirmed}
                        onChange={(e) => {
                          setAreaConfirmed(e.target.checked)
                          clearFieldError('area_confirmation')
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[var(--color-brand-primary)] focus:ring-[var(--color-brand-primary)]"
                      />
                      <span>
                        Tôi xác nhận diện tích{' '}
                        <strong>
                          {areaValue.trim()} {formatAreaUnitLabel(areaUnit)}
                        </strong>{' '}
                        là đúng thực tế.
                      </span>
                    </label>
                    {fieldErrors.area_confirmation && (
                      <p role="alert" className="text-xs font-semibold text-red-700">
                        {fieldErrors.area_confirmation}
                      </p>
                    )}
                  </div>
                </Alert>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Thông tin bổ sung (không bắt buộc) */}
        <Card className="rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <CardContent className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-heading font-bold text-base text-[#063D2C]">
                  Thông tin bổ sung
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tiêu chuẩn canh tác và mã quản lý khu vườn nếu có.
                </p>
              </div>
              <Badge variant="neutral" size="sm">Không bắt buộc</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <Input
                id="farming-standard"
                label="Tiêu chuẩn canh tác"
                value={farmingStandard}
                onChange={(e) => {
                  setFarmingStandard(e.target.value)
                  clearFieldError('farming_standard')
                }}
                placeholder="VD: VietGAP"
                error={fieldErrors.farming_standard}
              />

              <Input
                id="certified-area-code"
                label="Mã số vùng trồng"
                value={certifiedAreaCode}
                onChange={(e) => {
                  setCertifiedAreaCode(e.target.value)
                  clearFieldError('certified_area_code')
                }}
                placeholder="VD: VN-DT-01"
                error={fieldErrors.certified_area_code}
              />

              <Input
                id="internal-code"
                label="Mã vườn nội bộ"
                value={internalCode}
                onChange={(e) => {
                  setInternalCode(e.target.value)
                  clearFieldError('internal_code')
                }}
                placeholder="VD: VUON-01"
                error={fieldErrors.internal_code}
              />
            </div>
          </CardContent>
        </Card>

        {/* Quyền chia sẻ thống kê công khai (mặc định TẮT) */}
        <Card className="rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <CardContent className="p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="w-4 h-4 text-[#087F5B] shrink-0"
                  aria-hidden="true"
                />
                <h2 className="font-heading font-bold text-base text-[#063D2C]">
                  Chia sẻ thống kê
                </h2>
              </div>
              <Badge variant={isStatsPublic ? 'success' : 'neutral'} size="sm">
                {isStatsPublic ? 'Đồng ý chia sẻ thống kê' : 'Đang riêng tư'}
              </Badge>
            </div>

            <label
              htmlFor="area-is-stats-public"
              className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-[#FAFAF7] hover:bg-[#F5FBF7] cursor-pointer select-none transition-colors"
            >
              <input
                id="area-is-stats-public"
                type="checkbox"
                checked={isStatsPublic}
                onChange={(e) => setIsStatsPublic(e.target.checked)}
                disabled={isProfileIncomplete || submitting}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#087F5B] focus:ring-[#087F5B]"
              />
              <span className="space-y-1 text-xs sm:text-sm leading-relaxed">
                <span className="block font-semibold text-[#063D2C]">
                  Đóng góp diện tích vào thống kê công khai cấp tỉnh/thành
                </span>
                <span className="block text-xs text-slate-600">
                  Mặc định <strong>tắt (riêng tư)</strong>. Tên vườn, thông tin cá nhân và tọa độ GPS luôn được giữ riêng tư.{' '}
                  <Link
                    to="/map"
                    className="font-semibold text-[#087F5B] hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Xem Bản đồ nông nghiệp →
                  </Link>
                </span>
              </span>
            </label>
          </CardContent>
        </Card>
          </div>

          {/* RIGHT COLUMN (6/12): Vị trí tham chiếu vùng trồng (GPS & Bản đồ vệ tinh) */}
          <div className="lg:col-span-6 flex flex-col">
        <Card className="rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex-1 flex flex-col">
          <button
            type="button"
            id="toggle-advanced-fields-btn"
            aria-expanded={showAdvanced}
            aria-controls="advanced-fields-panel"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer rounded-t-2xl shrink-0"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <MapPin
                className="w-4 h-4 text-[#087F5B] shrink-0 mt-1"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading font-bold text-base sm:text-[17px] text-[#063D2C]">
                    Vị trí tham chiếu vùng trồng
                  </span>
                  <Badge variant="neutral" size="sm">Không bắt buộc</Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Một ghim chỉ đại diện cho vị trí tham chiếu của vườn (không phải ranh giới hay diện tích) và luôn giữ riêng tư.
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                showAdvanced ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showAdvanced && (
            <CardContent
              id="advanced-fields-panel"
              className="px-5 pb-5 sm:px-6 sm:pb-6 pt-4 border-t border-[var(--color-border-subtle)] flex-1 flex flex-col gap-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 shrink-0">
                <Input
                  id="exact-latitude"
                  type="number"
                  step="any"
                  label="Vĩ độ (Latitude)"
                  value={exactLatitude}
                  onChange={(e) => {
                    setExactLatitude(e.target.value)
                    clearFieldError('exact_latitude')
                  }}
                  placeholder="Ví dụ: 10.4521"
                  error={fieldErrors.exact_latitude}
                />
                <Input
                  id="exact-longitude"
                  type="number"
                  step="any"
                  label="Kinh độ (Longitude)"
                  value={exactLongitude}
                  onChange={(e) => {
                    setExactLongitude(e.target.value)
                    clearFieldError('exact_longitude')
                  }}
                  placeholder="Ví dụ: 105.6328"
                  error={fieldErrors.exact_longitude}
                />
              </div>

              <GpsMismatchWarningBanner
                isMismatched={gpsMismatch.isMismatched}
                distKm={gpsMismatch.distKm}
                communeName={selectedCommune?.name}
                provinceName={
                  selectedProvince
                    ? provinceLabelsByCode[selectedProvince.code] || selectedProvince.name
                    : undefined
                }
                onPanMap={handlePanMapToSelectedArea}
              />

              <ProductionAreaMapPicker
                latitude={exactLatitude}
                longitude={exactLongitude}
                onChange={(lat, lng) => {
                  setExactLatitude(lat)
                  setExactLongitude(lng)
                  clearFieldError('exact_latitude')
                  clearFieldError('exact_longitude')
                }}
                onClear={handleClearGps}
                centerCommune={mapCameraTarget}
                focusTrigger={mapFocusTrigger}
                title="Vị trí tham chiếu vùng trồng"
                height="350px"
                fillHeight
              />
            </CardContent>
          )}
        </Card>
          </div>
        </div>

        {/* Thanh hành động */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-2 border-t border-slate-200/80">
          <Link
            to="/farmer/production-areas"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition-colors"
          >
            Hủy
          </Link>
          <Button
            type="submit"
            loading={submitting}
            loadingText="Đang lưu..."
            disabled={isProfileIncomplete}
            icon={<Save className="w-4 h-4" />}
            className="min-h-[44px] px-6 rounded-xl"
          >
            Lưu vùng trồng
          </Button>
        </div>
      </form>
    </div>
  )
}

export default ProductionAreaCreatePage
