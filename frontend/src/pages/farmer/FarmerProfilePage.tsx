import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  MapPin,
  RefreshCw,
  Save,
  Sprout,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
  Skeleton,
} from '../../components/ui'
import { useAuth } from '../../features/auth'
import { getFarmerAccountTypeLabel } from '../../features/farming/constants/farmerLabels'
import { profileService } from '../../services/api/profileService'
import type { AdministrativeUnit, FarmerProfile } from '../../types/auth'
import { parseApiValidationError } from '../../utils/apiError'

const VN_PHONE_REGEX = /^0[35789][0-9]{8}$/

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function FarmerProfilePage() {
  const { user, refreshUser } = useAuth()

  // Form fields
  const [farmName, setFarmName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phoneContact, setPhoneContact] = useState('')
  const [zaloPhone, setZaloPhone] = useState('')
  const [facebookUrl, setFacebookUrl] = useState('')
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('')
  const [selectedCommuneCode, setSelectedCommuneCode] = useState('')
  const [addressDetail, setAddressDetail] = useState('')

  // Reference & status state
  const [administrativeUnits, setAdministrativeUnits] = useState<AdministrativeUnit[]>([])
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState<boolean>(false)
  const [successMessage, setSuccessMessage] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const initializedRef = useRef(false)
  const initialUserRef = useRef(user)

  useEffect(() => {
    initialUserRef.current = user
  }, [user])

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError(null)
      const [adminRes, profileRes] = await Promise.all([
        profileService.getAdministrativeUnits(),
        profileService.getFarmerProfile(),
      ])

      const units = adminRes?.data || []
      setAdministrativeUnits(units)

      if (profileRes && profileRes.profile) {
        const p = profileRes.profile
        setFarmName(p.farm_name || '')
        setContactPerson(p.contact_person || '')
        setPhoneContact(p.phone_contact || '')
        setZaloPhone(p.zalo_phone || '')
        setFacebookUrl(p.facebook_url || '')
        setAddressDetail(p.address_detail || '')
        setIsCompleted(Boolean(profileRes.is_profile_completed))

        if (p.commune_code) {
          setSelectedCommuneCode(p.commune_code)
          const parentCode =
            p.commune?.parent_code ||
            units.find((u) => u.communes?.some((c) => c.code === p.commune_code))?.code ||
            ''
          setSelectedProvinceCode(parentCode)
        }
      } else {
        // Pre-fill once on initial load when farmer has no saved profile yet
        if (!initializedRef.current) {
          setContactPerson(initialUserRef.current?.full_name || '')
          setPhoneContact(initialUserRef.current?.phone || '')
        }
        setIsCompleted(false)
      }

      initializedRef.current = true
    } catch {
      setLoadError('Không thể tải thông tin hồ sơ nông hộ. Vui lòng kiểm tra kết nối và thử lại.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [loadData])

  const currentProvince = administrativeUnits.find((u) => u.code === selectedProvinceCode)
  const availableCommunes = currentProvince?.communes || []

  const handleProvinceChange = (provinceCode: string) => {
    setSelectedProvinceCode(provinceCode)
    setSelectedCommuneCode('')
    clearFieldError('province_code')
    clearFieldError('commune_code')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return

    setSuccessMessage('')
    setErrorMessage('')

    const cleanFarmName = farmName.trim()
    const cleanContactPerson = contactPerson.trim()
    const cleanPhone = phoneContact.trim()
    const cleanZalo = zaloPhone.trim()
    const cleanAddress = addressDetail.trim()
    const cleanFacebook = facebookUrl.trim()

    const nextErrors: Record<string, string> = {}

    if (!cleanFarmName) {
      nextErrors.farm_name = 'Vui lòng nhập tên nhà vườn hoặc nông trại.'
    } else if (cleanFarmName.length > 150) {
      nextErrors.farm_name = 'Tên nhà vườn tối đa 150 ký tự.'
    }

    if (!cleanContactPerson) {
      nextErrors.contact_person = 'Vui lòng nhập họ tên người đại diện.'
    } else if (cleanContactPerson.length > 100) {
      nextErrors.contact_person = 'Họ tên người đại diện tối đa 100 ký tự.'
    }

    if (!cleanPhone) {
      nextErrors.phone_contact = 'Vui lòng nhập số điện thoại liên hệ.'
    } else if (!VN_PHONE_REGEX.test(cleanPhone)) {
      nextErrors.phone_contact = 'Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam.'
    }

    if (cleanZalo && !VN_PHONE_REGEX.test(cleanZalo)) {
      nextErrors.zalo_phone = 'Số Zalo phải gồm 10 chữ số hợp lệ tại Việt Nam.'
    }

    if (cleanFacebook && !isValidHttpUrl(cleanFacebook)) {
      nextErrors.facebook_url = 'Vui lòng nhập đường dẫn hợp lệ bắt đầu bằng https:// hoặc http://.'
    }

    if (!selectedProvinceCode) {
      nextErrors.province_code = 'Vui lòng chọn tỉnh/thành phố.'
    }

    if (!selectedCommuneCode) {
      nextErrors.commune_code = 'Vui lòng chọn xã/phường.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setErrorMessage('Vui lòng kiểm tra lại các thông tin còn thiếu hoặc chưa hợp lệ.')
      return
    }

    try {
      setSaving(true)
      setFieldErrors({})
      const payload: Partial<FarmerProfile> = {
        farm_name: cleanFarmName,
        contact_person: cleanContactPerson,
        phone_contact: cleanPhone,
        zalo_phone: cleanZalo || null,
        facebook_url: cleanFacebook || null,
        commune_code: selectedCommuneCode,
        address_detail: cleanAddress || null,
      }

      const res = await profileService.updateFarmerProfile(payload)
      setSuccessMessage(res.message || 'Đã lưu hồ sơ nông hộ thành công.')
      setIsCompleted(Boolean(res.is_profile_completed))
      await refreshUser()
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể lưu hồ sơ nông hộ. Vui lòng kiểm tra lại thông tin.',
      )
      setFieldErrors(parsed.fieldErrors)
      setErrorMessage(parsed.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DFE7E2] pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-[28px] sm:text-[30px] font-bold text-[#063D2C] tracking-tight">
              Hồ sơ nông hộ
            </h1>
            {!loading && !loadError && (
              <Badge variant={isCompleted ? 'success' : 'warning'} size="sm">
                {isCompleted ? 'Đã hoàn thiện' : 'Chưa hoàn thiện'}
              </Badge>
            )}
          </div>
          <p className="text-sm text-[var(--color-text-muted)]">
            Cập nhật thông tin nhà vườn, người liên hệ và địa chỉ cơ sở để quản lý vùng trồng và hỗ
            trợ đầu ra.
          </p>
        </div>

        <div className="text-xs text-[var(--color-text-muted)] bg-white px-3 py-2 rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] shrink-0 self-start sm:self-center">
          Loại hình:{' '}
          <strong className="text-[var(--color-text-primary)]">
            {getFarmerAccountTypeLabel(user?.account_type)}
          </strong>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-4" aria-label="Đang tải hồ sơ nông hộ">
          <Skeleton variant="rectangular" height={180} />
          <Skeleton variant="rectangular" height={180} />
        </div>
      )}

      {/* Load Error + Retry */}
      {!loading && loadError && (
        <Alert variant="error" title="Không tải được hồ sơ nông hộ">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={loadData}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Main Form */}
      {!loading && !loadError && (
        <>
          {successMessage && (
            <Alert variant="success">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{successMessage}</span>
                <Link
                  to="/farmer/production-areas/new"
                  className="font-semibold text-[#063D2C] underline hover:text-[#087F5B] shrink-0"
                >
                  Thêm vùng trồng ngay →
                </Link>
              </div>
            </Alert>
          )}

          {errorMessage && (
            <Alert variant="error">
              <span className="text-sm">{errorMessage}</span>
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Nhóm 1: Thông tin nông hộ & liên hệ */}
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                  <Sprout className="w-4 h-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  <span>Thông tin nông hộ &amp; liên hệ</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    id="farm-name-input"
                    label="Tên nông trại / Nhà vườn"
                    required
                    maxLength={150}
                    value={farmName}
                    onChange={(e) => {
                      setFarmName(e.target.value)
                      clearFieldError('farm_name')
                    }}
                    placeholder="Ví dụ: Vườn xoài Út Được, HTX Sen Hồng"
                    helperText="Tên hiển thị khi giới thiệu nguồn cung đã duyệt."
                    error={fieldErrors.farm_name}
                    disabled={saving}
                  />

                  <Input
                    id="contact-person-input"
                    label="Người đại diện liên hệ"
                    required
                    maxLength={100}
                    value={contactPerson}
                    onChange={(e) => {
                      setContactPerson(e.target.value)
                      clearFieldError('contact_person')
                    }}
                    placeholder="Ví dụ: Nguyễn Văn Minh"
                    helperText="Họ và tên người trực tiếp trao đổi với đơn vị thu mua."
                    error={fieldErrors.contact_person}
                    disabled={saving}
                  />
                </div>

                <Input
                  id="phone-contact-input"
                  label="Số điện thoại liên hệ"
                  required
                  value={phoneContact}
                  onChange={(e) => {
                    setPhoneContact(e.target.value)
                    clearFieldError('phone_contact')
                  }}
                  placeholder="Ví dụ: 0912345678"
                  helperText="Chỉ chia sẻ cho đối tác thu mua khi bạn đồng ý kết nối."
                  error={fieldErrors.phone_contact}
                  disabled={saving}
                />
              </CardContent>
            </Card>

            {/* Nhóm 2: Địa chỉ cơ sở */}
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                  <MapPin className="w-4 h-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  <span>Địa phương đặt nhà vườn</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    id="province-select"
                    label="Tỉnh / Thành phố"
                    required
                    value={selectedProvinceCode}
                    onChange={(e) => handleProvinceChange(e.target.value)}
                    error={fieldErrors.province_code}
                    disabled={saving}
                  >
                    <option value="">Chọn tỉnh / thành phố</option>
                    {administrativeUnits.map((u) => (
                      <option key={u.code} value={u.code}>
                        {u.name}
                      </option>
                    ))}
                  </Select>

                  <Select
                    id="commune-select"
                    label="Xã / Phường"
                    required
                    value={selectedCommuneCode}
                    onChange={(e) => {
                      setSelectedCommuneCode(e.target.value)
                      clearFieldError('commune_code')
                    }}
                    error={fieldErrors.commune_code}
                    disabled={saving || !selectedProvinceCode}
                  >
                    <option value="">
                      {selectedProvinceCode ? 'Chọn xã / phường' : 'Chọn tỉnh/thành trước'}
                    </option>
                    {availableCommunes.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <Input
                  id="address-detail-input"
                  label="Địa chỉ chi tiết (không bắt buộc)"
                  maxLength={255}
                  value={addressDetail}
                  onChange={(e) => {
                    setAddressDetail(e.target.value)
                    clearFieldError('address_detail')
                  }}
                  placeholder="Ví dụ: Ấp Mỹ Hòa, gần cầu Cái Thia"
                  helperText="Không hiển thị công khai trên bản đồ hay tin nguồn cung."
                  error={fieldErrors.address_detail}
                  disabled={saving}
                />
              </CardContent>
            </Card>

            {/* Nhóm 3: Kênh liên hệ bổ sung */}
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="text-sm font-bold text-[var(--color-text-primary)]">
                  Kênh liên hệ bổ sung (không bắt buộc)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    id="zalo-phone-input"
                    label="Số Zalo"
                    value={zaloPhone}
                    onChange={(e) => {
                      setZaloPhone(e.target.value)
                      clearFieldError('zalo_phone')
                    }}
                    placeholder="Ví dụ: 0912345678"
                    error={fieldErrors.zalo_phone}
                    disabled={saving}
                  />

                  <Input
                    id="facebook-url-input"
                    label="Trang Facebook nhà vườn"
                    value={facebookUrl}
                    onChange={(e) => {
                      setFacebookUrl(e.target.value)
                      clearFieldError('facebook_url')
                    }}
                    placeholder="https://facebook.com/..."
                    error={fieldErrors.facebook_url}
                    disabled={saving}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Action Bar (Mobile-friendly) */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <p className="text-xs text-[var(--color-text-muted)]">
                Thông tin cá nhân và địa chỉ chi tiết được bảo vệ theo quy định quyền riêng tư của
                MEKAGREEN.
              </p>

              <Button
                id="submit-farmer-profile-btn"
                type="submit"
                variant="primary"
                size="md"
                loading={saving}
                disabled={saving}
                icon={<Save className="w-4 h-4" />}
                className="w-full sm:w-auto sm:min-w-[170px] justify-center shrink-0"
              >
                {isCompleted ? 'Lưu thay đổi' : 'Hoàn thiện hồ sơ'}
              </Button>
            </div>
          </form>
        </>
      )}
    </div>
  )
}

export default FarmerProfilePage
