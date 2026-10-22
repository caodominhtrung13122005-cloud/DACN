import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Save,
  Sprout,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Select,
} from '../../components/ui'
import { useAuth } from '../../features/auth'
import { profileService } from '../../services/api/profileService'
import type { AdministrativeUnit, FarmerProfile } from '../../types/auth'

export function FarmerProfilePage() {
  const { user, refreshUser } = useAuth()

  // Profile Form State
  const [farmName, setFarmName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phoneContact, setPhoneContact] = useState('')
  const [zaloPhone, setZaloPhone] = useState('')
  const [facebookUrl, setFacebookUrl] = useState('')
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('DT')
  const [selectedCommuneCode, setSelectedCommuneCode] = useState('')
  const [addressDetail, setAddressDetail] = useState('')

  // Metadata & Status State
  const [administrativeUnits, setAdministrativeUnits] = useState<AdministrativeUnit[]>([])
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(true)
  const [saving, setSaving] = useState<boolean>(false)
  const [successMessage, setSuccessMessage] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')

  // Fetch administrative units and current farmer profile
  useEffect(() => {
    let isMounted = true

    async function loadData() {
      try {
        setLoading(true)
        const [adminRes, profileRes] = await Promise.all([
          profileService.getAdministrativeUnits(),
          profileService.getFarmerProfile().catch(() => null),
        ])

        if (!isMounted) return

        if (adminRes && adminRes.data) {
          setAdministrativeUnits(adminRes.data)
          if (adminRes.data.length > 0) {
            setSelectedProvinceCode(adminRes.data[0].code)
            if (adminRes.data[0].communes && adminRes.data[0].communes.length > 0) {
              setSelectedCommuneCode(adminRes.data[0].communes[0].code)
            }
          }
        }

        if (profileRes && profileRes.profile) {
          const p = profileRes.profile
          setFarmName(p.farm_name || '')
          setContactPerson(p.contact_person || '')
          setPhoneContact(p.phone_contact || user?.phone || '')
          setZaloPhone(p.zalo_phone || '')
          setFacebookUrl(p.facebook_url || '')
          setAddressDetail(p.address_detail || '')
          setIsCompleted(profileRes.is_profile_completed)

          if (p.commune_code) {
            setSelectedCommuneCode(p.commune_code)
            if (p.commune?.parent_code) {
              setSelectedProvinceCode(p.commune.parent_code)
            }
          }
        } else {
          if (user?.full_name) setContactPerson(user.full_name)
          if (user?.phone) setPhoneContact(user.phone)
          setIsCompleted(false)
        }
      } catch {
        if (!isMounted) return
        setErrorMessage('Không thể tải thông tin hồ sơ. Vui lòng kiểm tra kết nối.')
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadData()

    return () => {
      isMounted = false
    }
  }, [user])

  // Sync user info into fields if empty
  useEffect(() => {
    if (user) {
      if (!contactPerson && user.full_name) setContactPerson(user.full_name)
      if (!phoneContact && user.phone) setPhoneContact(user.phone)
    }
  }, [user, contactPerson, phoneContact])

  // Get available communes for the selected province
  const currentProvince = administrativeUnits.find((u) => u.code === selectedProvinceCode)
  const availableCommunes = currentProvince?.communes || []

  // When province changes, update selected commune to first child
  const handleProvinceChange = (provinceCode: string) => {
    setSelectedProvinceCode(provinceCode)
    const prov = administrativeUnits.find((u) => u.code === provinceCode)
    if (prov && prov.communes && prov.communes.length > 0) {
      setSelectedCommuneCode(prov.communes[0].code)
    } else {
      setSelectedCommuneCode('')
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSuccessMessage('')
    setErrorMessage('')

    const cleanFarmName = farmName.trim()
    const cleanContactPerson = contactPerson.trim()
    const cleanPhone = phoneContact.trim()
    const cleanZalo = zaloPhone.trim()
    const cleanAddress = addressDetail.trim()
    const cleanFacebook = facebookUrl.trim()

    if (!cleanFarmName || !cleanContactPerson || !cleanPhone || !selectedCommuneCode) {
      setErrorMessage('Vui lòng điền đầy đủ các thông tin bắt buộc (*).')
      return
    }

    const phoneRegex = /^0[35789][0-9]{8}$/
    if (!phoneRegex.test(cleanPhone)) {
      setErrorMessage('Số điện thoại liên hệ phải là số hợp lệ 10 chữ số của Việt Nam.')
      return
    }

    if (cleanZalo && !phoneRegex.test(cleanZalo)) {
      setErrorMessage('Số điện thoại Zalo phải là số hợp lệ 10 chữ số của Việt Nam.')
      return
    }

    try {
      setSaving(true)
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
      setSuccessMessage(res.message || 'Hồ sơ nông hộ đã được cập nhật thành công vào cơ sở dữ liệu!')
      setIsCompleted(res.is_profile_completed)

      // Refresh Auth context so global layout knows profile is complete
      await refreshUser()
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        'Đã xảy ra lỗi khi lưu hồ sơ. Vui lòng kiểm tra lại thông tin.'
      setErrorMessage(msg)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6 max-w-4xl mx-auto flex items-center justify-center min-h-[300px]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-3 border-[var(--color-brand-primary)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[var(--color-text-muted)]">Đang tải hồ sơ nông hộ...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--color-border-subtle)]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold font-heading text-[var(--color-text-primary)]">
              Hồ sơ Nông hộ & Vườn trồng
            </h1>
            <Badge variant={isCompleted ? 'success' : 'warning'}>
              {isCompleted ? 'Hồ sơ đã hoàn thiện' : 'Hồ sơ chưa hoàn thiện'}
            </Badge>
          </div>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Thiết lập thông tin nhà vườn để hiển thị trên Chợ nguồn cung và xác thực truy xuất nguồn gốc.
          </p>
        </div>

        <div className="text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded border border-slate-200">
          Loại tài khoản: <strong className="text-emerald-800">{user?.account_type || 'Cá thể (INDIVIDUAL)'}</strong>
        </div>
      </div>

      {/* Administrative Notice Alert per S1C Prompt Rule */}
      <Alert variant="info">
        <div className="text-xs space-y-1">
          <div className="font-semibold flex items-center gap-1.5 text-blue-900">
            <MapPin className="w-4 h-4 text-blue-700 shrink-0" />
            Thông tin Danh mục Địa giới Hành chính 2 Cấp (2026):
          </div>
          <p className="text-blue-800/90 leading-relaxed">
            Hệ thống áp dụng danh mục địa giới chính thức theo Nghị quyết của Quốc hội. Hiện tại, khu vực chuẩn hóa khả dụng là <strong>Tỉnh Đồng Tháp → Xã Mỹ Đức Tây (vùng Cái Bè cũ)</strong>. Danh mục đầy đủ 34 tỉnh toàn quốc đang trong tiến trình đồng bộ dữ liệu số quốc gia.
          </p>
        </div>
      </Alert>

      {/* Status Notifications */}
      {successMessage && (
        <Alert variant="success">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successMessage}</span>
          </div>
        </Alert>
      )}

      {errorMessage && (
        <Alert variant="error">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        </Alert>
      )}

      {/* Main Profile Form Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sprout className="w-5 h-5 text-[var(--color-brand-primary)]" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Thông tin chi tiết Nông hộ (Farmer Profile)
            </h2>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Row 1: Farm Name & Contact Person */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                id="farm-name-input"
                label="Tên nông trại / Nhà vườn"
                required
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder="VD: Nhà vườn Út Được / HTX Sen Hồng"
                helperText="Tên hiển thị công khai trên bài đăng nông sản."
              />

              <Input
                id="contact-person-input"
                label="Người đại diện / liên hệ"
                required
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="VD: Nguyễn Văn Nông"
                helperText="Họ và tên người chịu trách nhiệm trao đổi với thương nhân."
              />
            </div>

            {/* Row 2: Phone Numbers & Facebook */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                id="phone-contact-input"
                label="Số điện thoại liên hệ"
                required
                value={phoneContact}
                onChange={(e) => setPhoneContact(e.target.value)}
                placeholder="0912345678"
                helperText="Số điện thoại nhận cuộc gọi đặt hàng."
              />

              <Input
                id="zalo-phone-input"
                label="Số Zalo kết nối"
                value={zaloPhone}
                onChange={(e) => setZaloPhone(e.target.value)}
                placeholder="0912345678 (tùy chọn)"
                helperText="Để thương nhân nhắn tin trao đổi nhanh."
              />

              <Input
                id="facebook-url-input"
                label="Trang Facebook nhà vườn"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="https://facebook.com/... (tùy chọn)"
                helperText="Kênh giới thiệu thêm hình ảnh vườn."
              />
            </div>

            {/* Row 3: Administrative Location & Detail */}
            <div className="p-4 bg-slate-50/75 rounded-[var(--radius-md,8px)] border border-slate-200 space-y-4">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                Địa chỉ hành chính cơ sở (Cấp Tỉnh & Xã)
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  id="province-select"
                  label="Tỉnh / Thành phố"
                  required
                  value={selectedProvinceCode}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  helperText="Tỉnh trực thuộc trung ương theo mô hình hành chính 2 cấp 2026."
                >
                  {administrativeUnits.map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.name}
                    </option>
                  ))}
                </Select>

                <Select
                  id="commune-select"
                  label="Xã / Phường trực thuộc"
                  required
                  value={selectedCommuneCode}
                  onChange={(e) => setSelectedCommuneCode(e.target.value)}
                  helperText="Đơn vị hành chính cấp cơ sở nơi đặt nông trại."
                >
                  {availableCommunes.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} {c.historical_names ? `(${c.historical_names})` : ''}
                    </option>
                  ))}
                </Select>
              </div>

              <Input
                id="address-detail-input"
                label="Địa chỉ chi tiết (Thôn / Ấp / Số nhà / Cột mốc)"
                value={addressDetail}
                onChange={(e) => setAddressDetail(e.target.value)}
                placeholder="VD: Ấp Mỹ Hòa, cạnh cầu Cái Thia (tùy chọn)"
                helperText="Chỉ hiển thị cho thương nhân sau khi đạt thỏa thuận thu mua."
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border-subtle)]">
              <div className="text-xs text-[var(--color-text-muted)]">
                Dữ liệu được lưu trữ an toàn trong hệ thống MEKAGREEN.
              </div>

              <Button
                id="submit-farmer-profile-btn"
                type="submit"
                variant="primary"
                size="md"
                disabled={saving}
                className="min-w-[160px] justify-center"
              >
                <Save className="w-4 h-4 mr-2" />
                {saving ? 'Đang lưu...' : isCompleted ? 'Cập nhật hồ sơ' : 'Hoàn tất hồ sơ'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default FarmerProfilePage
