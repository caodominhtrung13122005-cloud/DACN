import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  MapPin,
  Save,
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
  Textarea,
} from '../../components/ui'
import { useAuth } from '../../features/auth'
import { profileService } from '../../services/api/profileService'
import {
  BUYER_TYPES,
  type AdministrativeUnit,
  type BuyerProfile,
  type BuyerType,
} from '../../types/auth'

export function BuyerProfilePage() {
  const { user, refreshUser } = useAuth()

  // Profile Form State
  const [companyName, setCompanyName] = useState('')
  const [buyerType, setBuyerType] = useState<BuyerType>('TRADER')
  const [taxCode, setTaxCode] = useState('')
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('DT')
  const [selectedCommuneCode, setSelectedCommuneCode] = useState('')
  const [addressDetail, setAddressDetail] = useState('')
  const [warehouseInfo, setWarehouseInfo] = useState('')
  const [targetCrops, setTargetCrops] = useState('')

  // Metadata & Status State
  const [administrativeUnits, setAdministrativeUnits] = useState<AdministrativeUnit[]>([])
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(true)
  const [saving, setSaving] = useState<boolean>(false)
  const [successMessage, setSuccessMessage] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')

  // Fetch administrative units and current buyer profile
  useEffect(() => {
    let isMounted = true

    async function loadData() {
      try {
        setLoading(true)
        const [adminRes, profileRes] = await Promise.all([
          profileService.getAdministrativeUnits(),
          profileService.getBuyerProfile().catch(() => null),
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
          setCompanyName(p.company_name || '')
          setBuyerType(p.buyer_type || 'TRADER')
          setTaxCode(p.tax_code || '')
          setAddressDetail(p.address_detail || '')
          setWarehouseInfo(p.warehouse_info || '')
          setTargetCrops(p.target_crops || '')
          setIsCompleted(profileRes.is_profile_completed)

          if (p.commune_code) {
            setSelectedCommuneCode(p.commune_code)
            if (p.commune?.parent_code) {
              setSelectedProvinceCode(p.commune.parent_code)
            }
          }
        } else {
          if (user?.full_name) setCompanyName(user.full_name)
          setIsCompleted(false)
        }
      } catch {
        if (!isMounted) return
        setErrorMessage('Không thể tải thông tin hồ sơ thương nhân. Vui lòng thử lại.')
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadData()

    return () => {
      isMounted = false
    }
  }, [user])

  // Sync user full name into companyName if empty
  useEffect(() => {
    if (user && !companyName && user.full_name) {
      setCompanyName(user.full_name)
    }
  }, [user, companyName])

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
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSuccessMessage('')
    setErrorMessage('')

    const cleanCompanyName = companyName.trim()
    const cleanAddress = addressDetail.trim()
    const cleanTaxCode = taxCode.trim()
    const cleanWarehouse = warehouseInfo.trim()
    const cleanTargetCrops = targetCrops.trim()

    if (!cleanCompanyName || !buyerType || !selectedCommuneCode || !cleanAddress) {
      setErrorMessage('Vui lòng điền đầy đủ các thông tin bắt buộc (*).')
      return
    }

    try {
      setSaving(true)
      const payload: Partial<BuyerProfile> = {
        company_name: cleanCompanyName,
        buyer_type: buyerType,
        commune_code: selectedCommuneCode,
        address_detail: cleanAddress,
        tax_code: cleanTaxCode || null,
        warehouse_info: cleanWarehouse || null,
        target_crops: cleanTargetCrops || null,
      }

      const res = await profileService.updateBuyerProfile(payload)
      setSuccessMessage(res.message || 'Hồ sơ thương nhân đã được cập nhật thành công vào cơ sở dữ liệu!')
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
          <p className="text-sm text-[var(--color-text-muted)]">Đang tải hồ sơ thương nhân...</p>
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
              Hồ sơ Đơn vị Thu mua & Doanh nghiệp
            </h1>
            <Badge variant={isCompleted ? 'success' : 'warning'}>
              {isCompleted ? 'Hồ sơ đã hoàn thiện' : 'Hồ sơ chưa hoàn thiện'}
            </Badge>
          </div>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Cung cấp thông tin pháp nhân và năng lực thu mua để tăng độ tin cậy khi gửi đề xuất tới nhà vườn.
          </p>
        </div>

        <div className="text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded border border-slate-200">
          Tài khoản: <strong className="text-emerald-800">{user?.phone}</strong>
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
            Hệ thống áp dụng danh mục địa giới chính thức theo Nghị quyết của Quốc hội. Hiện tại, khu vực chuẩn hóa khả dụng là <strong>Tỉnh Đồng Tháp → Xã Mỹ Đức Tây (Cái Bè cũ)</strong>. Toàn bộ 34 tỉnh toàn quốc đang trong tiến trình đồng bộ dữ liệu số quốc gia.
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
            <Building2 className="w-5 h-5 text-[var(--color-brand-primary)]" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Thông tin Doanh nghiệp / Thương nhân (Buyer Profile)
            </h2>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Row 1: Company Name & Buyer Type */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                id="company-name-input"
                label="Tên đơn vị / Doanh nghiệp thu mua"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="VD: Công ty CP Nông sản Xuất khẩu Mekong"
                helperText="Tên pháp nhân hoặc tên thương hiệu giao dịch."
              />

              <Select
                id="buyer-type-select"
                label="Loại hình thu mua"
                required
                value={buyerType}
                onChange={(e) => setBuyerType(e.target.value as BuyerType)}
                helperText="Mô hình hoạt động chính của đơn vị thu mua."
              >
                {Object.entries(BUYER_TYPES).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            {/* Row 2: Tax Code & Target Crops */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                id="tax-code-input"
                label="Mã số thuế doanh nghiệp (MST)"
                value={taxCode}
                onChange={(e) => setTaxCode(e.target.value)}
                placeholder="VD: 1201556889 (tùy chọn với thương lái)"
                helperText="Xác thực pháp nhân đối với doanh nghiệp & HTX."
              />

              <Input
                id="target-crops-input"
                label="Cây trồng / Nông sản quan tâm thu mua"
                value={targetCrops}
                onChange={(e) => setTargetCrops(e.target.value)}
                placeholder="VD: Sầu riêng Ri6, Xoài cát Hòa Lộc, Mít Thái"
                helperText="Hệ thống gợi ý các nguồn cung phù hợp nhất."
              />
            </div>

            {/* Row 3: Administrative Location & Detail */}
            <div className="p-4 bg-slate-50/75 rounded-[var(--radius-md,8px)] border border-slate-200 space-y-4">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                Trụ sở / Địa bàn hoạt động chính (Cấp Tỉnh & Xã)
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  id="province-select"
                  label="Tỉnh / Thành phố"
                  required
                  value={selectedProvinceCode}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  helperText="Tỉnh trực thuộc trung ương theo mô hình hành chính 2026."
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
                  helperText="Đơn vị hành chính cấp cơ sở nơi đặt văn phòng hoặc trạm thu mua."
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
                label="Địa chỉ trụ sở / Văn phòng đại diện"
                required
                value={addressDetail}
                onChange={(e) => setAddressDetail(e.target.value)}
                placeholder="VD: Số 123 Quốc lộ 1A, Khu phố Mỹ Đức"
                helperText="Địa chỉ chính thức để hiển thị trong biên bản xác nhận thỏa thuận."
              />
            </div>

            {/* Row 4: Warehouse & Logistics Info */}
            <Textarea
              id="warehouse-info-input"
              label="Quy mô kho bãi & Năng lực sơ chế / đóng gói"
              value={warehouseInfo}
              onChange={(e) => setWarehouseInfo(e.target.value)}
              placeholder="VD: Kho mát 500 tấn tiêu chuẩn HACCP, 2 trạm sơ chế sầu riêng và đóng thùng chuyên nghiệp..."
              rows={3}
              helperText="Thông tin này giúp nhà vườn yên tâm về năng lực tiêu thụ sản lượng lớn."
            />

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border-subtle)]">
              <div className="text-xs text-[var(--color-text-muted)]">
                Dữ liệu được lưu trữ an toàn trong hệ thống MEKAGREEN.
              </div>

              <Button
                id="submit-buyer-profile-btn"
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

export default BuyerProfilePage
