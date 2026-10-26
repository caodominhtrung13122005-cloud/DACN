import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Info,
  Lock,
  MapPin,
  Save,
  Sprout,
} from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Select,
} from '../../components/ui'
import { useAuth } from '../../features/auth'
import { profileService } from '../../services/api/profileService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { AdministrativeUnit } from '../../types/auth'
import type { AreaUnit } from '../../types/productionArea'

export function ProductionAreaCreatePage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  // Form Fields
  const [name, setName] = useState('')
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('')
  const [selectedCommuneCode, setSelectedCommuneCode] = useState('')
  const [areaValue, setAreaValue] = useState('')
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('ha')
  const [internalCode, setInternalCode] = useState('')
  const [certifiedAreaCode, setCertifiedAreaCode] = useState('')
  const [farmingStandard, setFarmingStandard] = useState('')
  const [exactLatitude, setExactLatitude] = useState('')
  const [exactLongitude, setExactLongitude] = useState('')

  // State Management
  const [administrativeUnits, setAdministrativeUnits] = useState<AdministrativeUnit[]>([])
  const [adminNotice, setAdminNotice] = useState<string>('')
  const [loadingUnits, setLoadingUnits] = useState<boolean>(true)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [generalError, setGeneralError] = useState<string | null>(null)

  // Fetch verified administrative units from database
  useEffect(() => {
    let isMounted = true

    async function loadUnits() {
      try {
        setLoadingUnits(true)
        const res = await profileService.getAdministrativeUnits()
        if (!isMounted) return

        if (res && res.data) {
          setAdministrativeUnits(res.data)
          if (res.notice) {
            setAdminNotice(res.notice)
          }

          if (res.data.length > 0) {
            const firstProvince = res.data[0]
            setSelectedProvinceCode(firstProvince.code)
            if (firstProvince.communes && firstProvince.communes.length > 0) {
              setSelectedCommuneCode(firstProvince.communes[0].code)
            }
          }
        }
      } catch {
        if (!isMounted) return
        setGeneralError('Không thể tải danh mục đơn vị hành chính từ máy chủ.')
      } finally {
        if (isMounted) setLoadingUnits(false)
      }
    }

    loadUnits()

    return () => {
      isMounted = false
    }
  }, [])

  // Communes list for currently selected province
  const currentProvince = administrativeUnits.find((u) => u.code === selectedProvinceCode)
  const availableCommunes = currentProvince?.communes || []

  const handleProvinceChange = (provinceCode: string) => {
    setSelectedProvinceCode(provinceCode)
    const prov = administrativeUnits.find((u) => u.code === provinceCode)
    if (prov && prov.communes && prov.communes.length > 0) {
      setSelectedCommuneCode(prov.communes[0].code)
    } else {
      setSelectedCommuneCode('')
    }
    // Clear province/commune errors on change
    setFormErrors((prev) => {
      const next = { ...prev }
      delete next.commune_code
      return next
    })
  }

  // Client-side validation prior to sending request
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {}

    // 1. Tên vùng sản xuất
    if (!name.trim()) {
      errors.name = 'Vui lòng nhập tên vùng sản xuất.'
    } else if (name.trim().length > 150) {
      errors.name = 'Tên vùng sản xuất không được vượt quá 150 ký tự.'
    }

    // 2. Địa bàn xã/phường
    if (!selectedCommuneCode) {
      errors.commune_code = 'Vui lòng chọn Xã/Phường hợp lệ.'
    }

    // 3. Diện tích
    const trimmedArea = areaValue.trim()
    if (!trimmedArea) {
      errors.area_value = 'Vui lòng nhập diện tích canh tác.'
    } else {
      const numericArea = Number(trimmedArea)
      if (isNaN(numericArea) || numericArea <= 0) {
        errors.area_value = 'Diện tích phải là số dương lớn hơn 0.'
      } else if (numericArea > 999999.99) {
        errors.area_value = 'Diện tích không được vượt quá 999,999.99.'
      } else if (!/^\d+(\.\d{1,2})?$/.test(trimmedArea)) {
        errors.area_value = 'Diện tích chỉ được có tối đa 2 chữ số thập phân (vd: 1.50 hoặc 2500).'
      }
    }

    // 4. Mã nội bộ & mã số vùng trồng
    if (internalCode && internalCode.trim().length > 50) {
      errors.internal_code = 'Mã nội bộ không được quá 50 ký tự.'
    }
    if (certifiedAreaCode && certifiedAreaCode.trim().length > 50) {
      errors.certified_area_code = 'Mã số cấp không được quá 50 ký tự.'
    }
    if (farmingStandard && farmingStandard.trim().length > 150) {
      errors.farming_standard = 'Tiêu chuẩn canh tác không được quá 150 ký tự.'
    }

    // 5. GPS Pair Validation
    const trimmedLat = exactLatitude.trim()
    const trimmedLng = exactLongitude.trim()
    const hasLat = trimmedLat !== ''
    const hasLng = trimmedLng !== ''

    if (hasLat !== hasLng) {
      errors.exact_latitude =
        'Tọa độ GPS phải có đủ cả vĩ độ (latitude) và kinh độ (longitude), hoặc để trống cả hai.'
      errors.exact_longitude =
        'Tọa độ GPS phải có đủ cả vĩ độ (latitude) và kinh độ (longitude), hoặc để trống cả hai.'
    } else if (hasLat && hasLng) {
      const latNum = Number(trimmedLat)
      const lngNum = Number(trimmedLng)

      if (isNaN(latNum) || latNum < -90 || latNum > 90) {
        errors.exact_latitude = 'Vĩ độ không hợp lệ (phải từ -90 đến 90 độ).'
      } else if (!/^-?\d+(\.\d{1,7})?$/.test(trimmedLat)) {
        errors.exact_latitude = 'Vĩ độ tối đa 7 chữ số thập phân.'
      }

      if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
        errors.exact_longitude = 'Kinh độ không hợp lệ (phải từ -180 đến 180 độ).'
      } else if (!/^-?\d+(\.\d{1,7})?$/.test(trimmedLng)) {
        errors.exact_longitude = 'Kinh độ tối đa 7 chữ số thập phân.'
      }
    }

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setGeneralError(null)

    // Check profile completion policy
    if (user && !user.is_profile_completed) {
      setGeneralError('Bạn cần hoàn thiện hồ sơ Nông hộ trước khi tạo vùng sản xuất mới.')
      return
    }

    if (!validateForm()) {
      return
    }

    try {
      setSubmitting(true)

      const payload = {
        name: name.trim(),
        commune_code: selectedCommuneCode,
        area_value: areaValue.trim(),
        area_unit: areaUnit,
        internal_code: internalCode.trim() || null,
        certified_area_code: certifiedAreaCode.trim() || null,
        farming_standard: farmingStandard.trim() || null,
        exact_latitude: exactLatitude.trim() ? exactLatitude.trim() : null,
        exact_longitude: exactLongitude.trim() ? exactLongitude.trim() : null,
        is_gps_public: false, // Default private per ADR-009 & BR-033b
        status: 'ACTIVE' as const,
      }

      await productionAreaService.createProductionArea(payload)

      // Navigate back to production areas list on success
      navigate('/farmer/production-areas', {
        replace: true,
        state: { createdSuccess: true, createdName: name.trim() },
      })
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'response' in err) {
        const axiosErr = err as {
          response?: {
            status?: number
            data?: {
              message?: string
              errors?: Record<string, string[]>
            }
          }
        }

        if (axiosErr.response?.status === 422 && axiosErr.response.data?.errors) {
          const apiErrors: Record<string, string> = {}
          for (const [key, msgs] of Object.entries(axiosErr.response.data.errors)) {
            if (msgs && msgs.length > 0) {
              apiErrors[key] = msgs[0]
            }
          }
          setFormErrors(apiErrors)
          setGeneralError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra các trường báo lỗi.')
        } else if (axiosErr.response?.status === 403) {
          setGeneralError(
            axiosErr.response.data?.message ||
              'Nông dân cần hoàn thiện hồ sơ trước khi tạo vùng sản xuất.',
          )
        } else {
          setGeneralError(
            axiosErr.response?.data?.message ||
              'Đã xảy ra lỗi khi tạo vùng sản xuất. Vui lòng thử lại.',
          )
        }
      } else {
        setGeneralError('Lỗi kết nối máy chủ. Vui lòng kiểm tra đường truyền mạng.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header & Back Navigation */}
      <div className="flex items-center gap-3 pb-2 border-b border-[var(--color-border-subtle)]">
        <Link to="/farmer/production-areas">
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowLeft className="w-4 h-4" />}
            className="text-[var(--color-text-secondary)]"
          >
            Quay lại
          </Button>
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-heading text-[var(--color-text-primary)]">
            Thêm vùng sản xuất mới
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
            Khai báo thông tin thửa vườn, mã số vùng trồng và vị trí địa lý phục vụ truy xuất
          </p>
        </div>
      </div>

      {/* Profile Incomplete Warning Banner */}
      {user && !user.is_profile_completed && (
        <Alert
          variant="warning"
          title="Yêu cầu hoàn thiện hồ sơ"
          icon={<AlertCircle className="w-5 h-5" />}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>
              Theo quy định hệ thống, Nông dân cần hoàn tất thông tin hồ sơ (Tên nông hộ, Người liên hệ,
              Địa chỉ cơ sở) trước khi đăng ký vùng sản xuất.
            </span>
            <Link to="/farmer/profile" className="shrink-0">
              <Button variant="primary" size="sm">
                Đến trang Hồ sơ
              </Button>
            </Link>
          </div>
        </Alert>
      )}

      {/* General Submission Error */}
      {generalError && (
        <Alert
          variant="error"
          title="Không thể lưu vùng sản xuất"
          icon={<AlertCircle className="w-5 h-5" />}
        >
          {generalError}
        </Alert>
      )}

      {/* Administrative Units Notice */}
      {adminNotice && (
        <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-[var(--radius-md,8px)] text-xs text-amber-900 flex items-start gap-2">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Lưu ý danh mục hành chính:</strong> {adminNotice}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Card 1: Thông tin cơ bản */}
        <Card className="border border-[var(--color-border-default)] shadow-sm">
          <CardHeader>
            <div className="flex items-center gap-2 text-emerald-800 font-semibold text-base">
              <Sprout className="w-5 h-5 text-emerald-600" />
              <span>1. Thông tin cơ bản (Bắt buộc)</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            {/* Tên vùng sản xuất */}
            <Input
              label="Tên vùng sản xuất"
              required
              placeholder="Vd: Vườn xoài Cát Chu Tân Thuận, Ruộng lúa ST25 Kênh 7..."
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (formErrors.name) {
                  setFormErrors((prev) => ({ ...prev, name: '' }))
                }
              }}
              error={formErrors.name}
              helperText="Tên gọi quen thuộc để bạn và thương lái dễ dàng nhận diện."
              disabled={submitting}
            />

            {/* Địa bàn hành chính: Tỉnh + Xã */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Tỉnh / Thành phố"
                required
                value={selectedProvinceCode}
                onChange={(e) => handleProvinceChange(e.target.value)}
                disabled={loadingUnits || submitting || administrativeUnits.length === 0}
              >
                {administrativeUnits.map((prov) => (
                  <option key={prov.code} value={prov.code}>
                    {prov.name}
                  </option>
                ))}
              </Select>

              <Select
                label="Xã / Phường / Thị trấn"
                required
                value={selectedCommuneCode}
                onChange={(e) => {
                  setSelectedCommuneCode(e.target.value)
                  if (formErrors.commune_code) {
                    setFormErrors((prev) => ({ ...prev, commune_code: '' }))
                  }
                }}
                error={formErrors.commune_code}
                disabled={loadingUnits || submitting || availableCommunes.length === 0}
                helperText={
                  availableCommunes.length === 0 && !loadingUnits
                    ? 'Tỉnh này chưa có xã trong dữ liệu chuẩn hóa.'
                    : undefined
                }
              >
                {availableCommunes.map((comm) => (
                  <option key={comm.code} value={comm.code}>
                    {comm.name}
                    {comm.historical_names ? ` (${comm.historical_names})` : ''}
                  </option>
                ))}
              </Select>
            </div>

            {/* Diện tích & Đơn vị */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Diện tích canh tác"
                  required
                  type="text"
                  inputMode="decimal"
                  placeholder="Vd: 2.50 hoặc 1500"
                  value={areaValue}
                  onChange={(e) => {
                    setAreaValue(e.target.value)
                    if (formErrors.area_value) {
                      setFormErrors((prev) => ({ ...prev, area_value: '' }))
                    }
                  }}
                  error={formErrors.area_value}
                  helperText="Số dương, tối đa 2 chữ số thập phân."
                  disabled={submitting}
                />
              </div>

              <div>
                <Select
                  label="Đơn vị tính"
                  required
                  value={areaUnit}
                  onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
                  disabled={submitting}
                >
                  <option value="ha">Hecta (ha)</option>
                  <option value="m2">Mét vuông (m²)</option>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Thông tin bổ sung */}
        <Card className="border border-[var(--color-border-default)] shadow-sm">
          <CardHeader>
            <div className="flex items-center gap-2 text-slate-800 font-semibold text-base">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>2. Thông tin bổ sung & Tiêu chuẩn canh tác (Tùy chọn)</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Mã vùng trồng nội bộ"
                placeholder="Vd: VT-01, LO-B2..."
                value={internalCode}
                onChange={(e) => {
                  setInternalCode(e.target.value)
                  if (formErrors.internal_code) {
                    setFormErrors((prev) => ({ ...prev, internal_code: '' }))
                  }
                }}
                error={formErrors.internal_code}
                helperText="Mã tự quản lý của hộ / hợp tác xã."
                disabled={submitting}
              />

              <Input
                label="Mã số vùng trồng chính thức"
                placeholder="Vd: MSVT-82-01-XXXX"
                value={certifiedAreaCode}
                onChange={(e) => {
                  setCertifiedAreaCode(e.target.value)
                  if (formErrors.certified_area_code) {
                    setFormErrors((prev) => ({ ...prev, certified_area_code: '' }))
                  }
                }}
                error={formErrors.certified_area_code}
                helperText="Do Chi cục Trồng trọt & BVTV cấp nếu có."
                disabled={submitting}
              />
            </div>

            <Input
              label="Tiêu chuẩn canh tác áp dụng"
              placeholder="Vd: VietGAP, GlobalGAP, Hữu cơ (Organic), An toàn sinh học..."
              value={farmingStandard}
              onChange={(e) => {
                setFarmingStandard(e.target.value)
                if (formErrors.farming_standard) {
                  setFormErrors((prev) => ({ ...prev, farming_standard: '' }))
                }
              }}
              error={formErrors.farming_standard}
              helperText="Ghi rõ tiêu chuẩn áp dụng để tăng độ tin cậy với thương lái."
              disabled={submitting}
            />
          </CardContent>
        </Card>

        {/* Card 3: Vị trí GPS & Quyền riêng tư */}
        <Card className="border border-[var(--color-border-default)] shadow-sm">
          <CardHeader>
            <div className="flex items-center gap-2 text-slate-800 font-semibold text-base">
              <MapPin className="w-5 h-5 text-emerald-600" />
              <span>3. Tọa độ vị trí GPS (Tùy chọn)</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            {/* GPS Privacy Info Box */}
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/80 rounded-[var(--radius-md,8px)] text-xs text-emerald-950 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                <Lock className="w-4 h-4 text-emerald-700" />
                <span>Bảo vệ quyền riêng tư vị trí nhà vườn (Quy tắc BR-033b)</span>
              </div>
              <p className="leading-relaxed text-emerald-900/90">
                Mặc định hệ thống <strong>luôn giữ bí mật tọa độ chính xác</strong> của bạn. Trên bản
                đồ công cộng chỉ hiển thị nhãn <em>"Vị trí gần đúng"</em> theo cấp Xã. Tọa độ chỉ
                dùng cho bạn quản lý nội bộ.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Vĩ độ (Latitude)"
                type="text"
                inputMode="decimal"
                placeholder="Vd: 10.3541200"
                value={exactLatitude}
                onChange={(e) => {
                  setExactLatitude(e.target.value)
                  if (formErrors.exact_latitude) {
                    setFormErrors((prev) => ({ ...prev, exact_latitude: '' }))
                  }
                }}
                error={formErrors.exact_latitude}
                helperText="Giá trị từ -90 đến 90, tối đa 7 số thập phân."
                disabled={submitting}
              />

              <Input
                label="Kinh độ (Longitude)"
                type="text"
                inputMode="decimal"
                placeholder="Vd: 105.8923400"
                value={exactLongitude}
                onChange={(e) => {
                  setExactLongitude(e.target.value)
                  if (formErrors.exact_longitude) {
                    setFormErrors((prev) => ({ ...prev, exact_longitude: '' }))
                  }
                }}
                error={formErrors.exact_longitude}
                helperText="Giá trị từ -180 đến 180, tối đa 7 số thập phân."
                disabled={submitting}
              />
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)] italic">
              * Lưu ý: Bạn có thể để trống tọa độ GPS nếu chưa có thiết bị đo.
            </p>
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
          <Link to="/farmer/production-areas" className="w-full sm:w-auto">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full sm:w-auto"
              disabled={submitting}
            >
              Hủy bỏ
            </Button>
          </Link>

          <Button
            type="submit"
            variant="primary"
            size="md"
            icon={<Save className="w-4 h-4" />}
            loading={submitting}
            disabled={submitting || (user !== null && !user?.is_profile_completed)}
            className="w-full sm:w-auto shadow-sm"
          >
            Lưu vùng sản xuất
          </Button>
        </div>
      </form>
    </div>
  )
}

export default ProductionAreaCreatePage
