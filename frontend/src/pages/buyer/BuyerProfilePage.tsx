import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Edit3, MapPin, RefreshCw, Save, Warehouse } from 'lucide-react'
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
import { useAuth } from '../../features/auth'
import { normalizeSouthernProvinceDisplayName } from '../../features/farming/utils/southernVietnamGeo'
import { profileService } from '../../services/api/profileService'
import {
  BUYER_TYPES,
  type AdministrativeUnit,
  type BuyerProfile,
  type BuyerType,
} from '../../types/auth'
import { parseApiValidationError } from '../../utils/apiError'

export function BuyerProfilePage() {
  const { user, refreshUser } = useAuth()

  // Form state
  const [companyName, setCompanyName] = useState('')
  const [buyerType, setBuyerType] = useState<BuyerType>('TRADER')
  const [taxCode, setTaxCode] = useState('')
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('')
  const [selectedCommuneCode, setSelectedCommuneCode] = useState('')
  const [addressDetail, setAddressDetail] = useState('')
  const [warehouseInfo, setWarehouseInfo] = useState('')
  const [targetCrops, setTargetCrops] = useState('')

  // Reference & status state
  const [administrativeUnits, setAdministrativeUnits] = useState<AdministrativeUnit[]>([])
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState<boolean>(false)
  const [successMessage, setSuccessMessage] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false)

  const initializedRef = useRef(false)
  const initialUserRef = useRef(user)
  const loadSeqRef = useRef(0)
  const savedSnapshotRef = useRef<{
    companyName: string
    buyerType: BuyerType
    taxCode: string
    addressDetail: string
    warehouseInfo: string
    targetCrops: string
    selectedProvinceCode: string
    selectedCommuneCode: string
  } | null>(null)

  const restoreSavedSnapshot = () => {
    const snap = savedSnapshotRef.current
    if (!snap) return
    setCompanyName(snap.companyName)
    setBuyerType(snap.buyerType)
    setTaxCode(snap.taxCode)
    setAddressDetail(snap.addressDetail)
    setWarehouseInfo(snap.warehouseInfo)
    setTargetCrops(snap.targetCrops)
    setSelectedProvinceCode(snap.selectedProvinceCode)
    setSelectedCommuneCode(snap.selectedCommuneCode)
    setFieldErrors({})
    setErrorMessage('')
  }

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
    const reqId = loadSeqRef.current + 1
    loadSeqRef.current = reqId

    try {
      setLoading(true)
      setLoadError(null)

      const [adminRes, profileRes] = await Promise.all([
        profileService.getAdministrativeUnits(),
        profileService.getBuyerProfile().catch(() => null),
      ])

      if (loadSeqRef.current !== reqId) return

      const units = adminRes?.data || []
      setAdministrativeUnits(units)

      if (profileRes && profileRes.profile) {
        const p = profileRes.profile
        const parentCode = p.commune_code
          ? p.commune?.parent_code ||
            units.find((u) => u.communes?.some((c) => c.code === p.commune_code))?.code ||
            ''
          : ''
        setCompanyName(p.company_name || '')
        setBuyerType(p.buyer_type || 'TRADER')
        setTaxCode(p.tax_code || '')
        setAddressDetail(p.address_detail || '')
        setWarehouseInfo(p.warehouse_info || '')
        setTargetCrops(p.target_crops || '')
        setSelectedCommuneCode(p.commune_code || '')
        setSelectedProvinceCode(parentCode)
        setIsCompleted(Boolean(profileRes.is_profile_completed))
        savedSnapshotRef.current = {
          companyName: p.company_name || '',
          buyerType: p.buyer_type || 'TRADER',
          taxCode: p.tax_code || '',
          addressDetail: p.address_detail || '',
          warehouseInfo: p.warehouse_info || '',
          targetCrops: p.target_crops || '',
          selectedProvinceCode: parentCode,
          selectedCommuneCode: p.commune_code || '',
        }
      } else {
        // Pre-fill once on first visit when buyer has not saved a profile yet;
        // never re-fill when user deliberately clears the input!
        if (!initializedRef.current) {
          setCompanyName(initialUserRef.current?.full_name || '')
        }
        setIsCompleted(false)
      }

      initializedRef.current = true
    } catch {
      if (loadSeqRef.current !== reqId) return
      setLoadError('Không thể tải thông tin hồ sơ thương nhân. Vui lòng kiểm tra kết nối và thử lại.')
    } finally {
      if (loadSeqRef.current === reqId) {
        setLoading(false)
      }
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

    const cleanCompanyName = companyName.trim()
    const cleanAddress = addressDetail.trim()
    const cleanTaxCode = taxCode.trim()
    const cleanWarehouse = warehouseInfo.trim()
    const cleanTargetCrops = targetCrops.trim()

    const nextErrors: Record<string, string> = {}

    if (!cleanCompanyName) {
      nextErrors.company_name = 'Vui lòng nhập tên đơn vị hoặc thương hiệu thu mua.'
    } else if (cleanCompanyName.length > 150) {
      nextErrors.company_name = 'Tên đơn vị thu mua tối đa 150 ký tự.'
    }

    if (!buyerType) {
      nextErrors.buyer_type = 'Vui lòng chọn loại hình thu mua.'
    }

    if (!selectedProvinceCode) {
      nextErrors.province_code = 'Vui lòng chọn tỉnh hoặc thành phố.'
    }

    if (!selectedCommuneCode) {
      nextErrors.commune_code = 'Vui lòng chọn xã hoặc phường.'
    }

    if (!cleanAddress) {
      nextErrors.address_detail = 'Vui lòng nhập địa chỉ trụ sở hoặc điểm thu mua.'
    } else if (cleanAddress.length > 255) {
      nextErrors.address_detail = 'Địa chỉ chi tiết tối đa 255 ký tự.'
    }

    if (cleanTaxCode && cleanTaxCode.length > 30) {
      nextErrors.tax_code = 'Mã số thuế tối đa 30 ký tự.'
    }

    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setErrorMessage('Vui lòng kiểm tra lại các trường đánh dấu lỗi bên dưới.')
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
      savedSnapshotRef.current = {
        companyName: cleanCompanyName,
        buyerType,
        taxCode: cleanTaxCode,
        addressDetail: cleanAddress,
        warehouseInfo: cleanWarehouse,
        targetCrops: cleanTargetCrops,
        selectedProvinceCode,
        selectedCommuneCode,
      }
      setSuccessMessage(res.message || 'Đã lưu hồ sơ thương nhân thành công.')
      setIsCompleted(Boolean(res.is_profile_completed))
      setEditModalOpen(false)
      setFieldErrors({})
      await refreshUser()
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể lưu hồ sơ thương nhân. Vui lòng kiểm tra lại thông tin.',
      )
      setFieldErrors(parsed.fieldErrors)
      setErrorMessage(parsed.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl sm:text-[30px] font-extrabold text-[#063D2C] tracking-[-0.02em]">
              Hồ sơ thương nhân
            </h1>
            {!loading && (
              <Badge variant={isCompleted ? 'success' : 'warning'}>
                {isCompleted ? 'Đã hoàn thiện' : 'Chưa hoàn thiện'}
              </Badge>
            )}
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Cập nhật thông tin đơn vị thu mua, địa bàn hoạt động và năng lực kho bãi để nhà vườn nắm
            rõ khi xem đề nghị thu mua.
          </p>
        </div>

        {user?.phone && (
          <div className="text-xs text-slate-500 bg-white px-3.5 py-2 rounded-xl border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)] shrink-0 self-start sm:self-center">
            Tài khoản: <strong className="text-[#063D2C] font-mono">{user.phone}</strong>
          </div>
        )}
      </div>

      {loading && (
        <Card className="rounded-2xl border-slate-200/90">
          <CardContent className="p-6 space-y-4">
            <Skeleton variant="rectangular" className="h-11 w-full" />
            <Skeleton variant="rectangular" className="h-11 w-full" />
            <Skeleton variant="rectangular" className="h-24 w-full" />
          </CardContent>
        </Card>
      )}

      {!loading && loadError && (
        <Alert variant="error" title="Không tải được hồ sơ thương nhân">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadData()}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {!loading && !loadError && (
        <>
          {successMessage && (
            <Alert variant="success">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{successMessage}</span>
                <Link
                  to="/buyer/supply"
                  className="font-semibold text-[#063D2C] underline hover:text-[#087F5B] shrink-0"
                >
                  Khám phá nguồn cung ngay →
                </Link>
              </div>
            </Alert>
          )}
          {errorMessage && !editModalOpen && <Alert variant="error">{errorMessage}</Alert>}

          {/* Read-only Summary Card (Figma 35:1585) with Edit Modal (36:1140) when profile exists */}
          {isCompleted && (
            <Card className="rounded-2xl border-[#DFE7E2] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#DFE7E2]">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#087F5B]">
                      {BUYER_TYPES[buyerType] || buyerType}
                    </div>
                    <h2 className="font-heading text-xl font-extrabold text-[#063D2C] mt-0.5">
                      {companyName || 'Đơn vị thu mua MEKAGREEN'}
                    </h2>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Edit3 className="w-4 h-4" />}
                    onClick={() => {
                      setErrorMessage('')
                      setEditModalOpen(true)
                    }}
                    className="rounded-xl min-h-[40px]"
                  >
                    Chỉnh sửa hồ sơ
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="rounded-xl bg-[#F5F7F6] p-4 space-y-1">
                    <div className="text-xs text-[#52645C] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                      <span>Mã số thuế</span>
                    </div>
                    <div className="font-semibold text-[#063D2C]">
                      {taxCode || 'Chưa khai báo'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F5F7F6] p-4 space-y-1">
                    <div className="text-xs text-[#52645C] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                      <span>Địa bàn hoạt động</span>
                    </div>
                    <div className="font-semibold text-[#063D2C]">
                      {[
                        availableCommunes.find((c) => c.code === selectedCommuneCode)?.name,
                        currentProvince
                          ? normalizeSouthernProvinceDisplayName(
                              currentProvince.code,
                              currentProvince.name,
                            )
                          : '',
                      ]
                        .filter(Boolean)
                        .join(', ') || 'Chưa cập nhật'}
                    </div>
                    <div className="text-xs text-[#52645C]">{addressDetail}</div>
                  </div>
                  <div className="rounded-xl bg-[#F5F7F6] p-4 space-y-1">
                    <div className="text-xs text-[#52645C]">Nông sản quan tâm thu mua</div>
                    <div className="font-semibold text-[#063D2C]">
                      {targetCrops || 'Chưa khai báo'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F5F7F6] p-4 space-y-1">
                    <div className="text-xs text-[#52645C] flex items-center gap-1.5">
                      <Warehouse className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                      <span>Quy mô kho bãi &amp; sơ chế</span>
                    </div>
                    <div className="font-semibold text-[#063D2C]">
                      {warehouseInfo || 'Chưa khai báo'}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Inline Form for First-Time Profile Completion, OR Edit Modal (Figma 36:1140) when completed */}
          {!isCompleted ? (
          <Card className="rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <CardContent className="p-5 sm:p-6">
              <form onSubmit={handleSubmit} noValidate className="space-y-6">
                {/* Section 1: Business Info */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 font-heading text-sm sm:text-base font-bold text-[#063D2C]">
                    <Building2 className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                    <span>Thông tin đơn vị thu mua</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                      id="company-name-input"
                      label="Tên đơn vị / Doanh nghiệp thu mua"
                      required
                      value={companyName}
                      onChange={(e) => {
                        setCompanyName(e.target.value)
                        clearFieldError('company_name')
                      }}
                      placeholder="VD: Công ty Nông sản Mekong"
                      error={fieldErrors.company_name}
                      disabled={saving}
                    />

                    <Select
                      id="buyer-type-select"
                      label="Loại hình thu mua"
                      required
                      value={buyerType}
                      onChange={(e) => {
                        setBuyerType(e.target.value as BuyerType)
                        clearFieldError('buyer_type')
                      }}
                      error={fieldErrors.buyer_type}
                      disabled={saving}
                    >
                      {Object.entries(BUYER_TYPES).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                      id="tax-code-input"
                      label="Mã số thuế (không bắt buộc)"
                      value={taxCode}
                      onChange={(e) => {
                        setTaxCode(e.target.value)
                        clearFieldError('tax_code')
                      }}
                      placeholder="VD: 1201556889"
                      error={fieldErrors.tax_code}
                      disabled={saving}
                    />

                    <Input
                      id="target-crops-input"
                      label="Nông sản quan tâm thu mua"
                      value={targetCrops}
                      onChange={(e) => {
                        setTargetCrops(e.target.value)
                        clearFieldError('target_crops')
                      }}
                      placeholder="VD: Sầu riêng Ri6, Xoài Cát Hòa Lộc, Mít Thái"
                      error={fieldErrors.target_crops}
                      disabled={saving}
                    />
                  </div>
                </div>

                {/* Section 2: Location */}
                <div className="space-y-4 pt-5 border-t border-slate-100">
                  <div className="flex items-center gap-2 font-heading text-sm sm:text-base font-bold text-[#063D2C]">
                    <MapPin className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                    <span>Địa bàn hoạt động chính</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Select
                      id="province-select"
                      label="Tỉnh / Thành phố"
                      required
                      value={selectedProvinceCode}
                      onChange={(e) => handleProvinceChange(e.target.value)}
                      error={fieldErrors.province_code}
                      disabled={saving}
                    >
                      <option value="">-- Chọn tỉnh / thành phố --</option>
                      {administrativeUnits.map((u) => (
                        <option key={u.code} value={u.code}>
                          {normalizeSouthernProvinceDisplayName(u.code, u.name)}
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
                        {selectedProvinceCode ? '-- Chọn xã / phường --' : 'Chọn tỉnh trước'}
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
                    label="Địa chỉ trụ sở / Trạm thu mua"
                    required
                    value={addressDetail}
                    onChange={(e) => {
                      setAddressDetail(e.target.value)
                      clearFieldError('address_detail')
                    }}
                    placeholder="VD: Số 123 Quốc lộ 1A, Khu phố Mỹ Đức"
                    error={fieldErrors.address_detail}
                    disabled={saving}
                  />
                </div>

                {/* Section 3: Warehouse & Capacity */}
                <div className="space-y-3 pt-5 border-t border-[var(--color-border-subtle)]">
                  <Textarea
                    id="warehouse-info-input"
                    label="Quy mô kho bãi & năng lực sơ chế (không bắt buộc)"
                    value={warehouseInfo}
                    onChange={(e) => {
                      setWarehouseInfo(e.target.value)
                      clearFieldError('warehouse_info')
                    }}
                    placeholder="VD: Kho mát 300 tấn, nhận bốc hàng bằng xe tải lạnh tại vườn..."
                    rows={3}
                    error={fieldErrors.warehouse_info}
                    disabled={saving}
                  />
                </div>

                {/* Submit Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100">
                  <span className="text-xs text-slate-500">
                    Số điện thoại tài khoản chỉ được chia sẻ với nhà vườn sau khi hai bên xác nhận
                    thỏa thuận.
                  </span>

                  <Button
                    id="submit-buyer-profile-btn"
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={saving}
                    icon={<Save className="w-4 h-4" />}
                    className="sm:min-w-[170px] min-h-[42px] rounded-xl justify-center"
                  >
                    {saving ? 'Đang lưu...' : isCompleted ? 'Cập nhật hồ sơ' : 'Lưu hồ sơ'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
          ) : (
            <Modal
              isOpen={editModalOpen}
              onClose={() => {
                if (saving) return
                restoreSavedSnapshot()
                setEditModalOpen(false)
              }}
              title="Chỉnh sửa hồ sơ thương nhân"
              size="xl"
            >
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input
                    id="company-name-input"
                    label="Tên đơn vị / Doanh nghiệp thu mua"
                    required
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value)
                      clearFieldError('company_name')
                    }}
                    error={fieldErrors.company_name}
                    disabled={saving}
                  />

                  <Select
                    id="buyer-type-select"
                    label="Loại hình thu mua"
                    required
                    value={buyerType}
                    onChange={(e) => {
                      setBuyerType(e.target.value as BuyerType)
                      clearFieldError('buyer_type')
                    }}
                    error={fieldErrors.buyer_type}
                    disabled={saving}
                  >
                    {Object.entries(BUYER_TYPES).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </Select>

                  <Input
                    id="tax-code-input"
                    label="Mã số thuế (không bắt buộc)"
                    value={taxCode}
                    onChange={(e) => {
                      setTaxCode(e.target.value)
                      clearFieldError('tax_code')
                    }}
                    error={fieldErrors.tax_code}
                    disabled={saving}
                  />

                  <Input
                    id="target-crops-input"
                    label="Nông sản quan tâm thu mua"
                    value={targetCrops}
                    onChange={(e) => {
                      setTargetCrops(e.target.value)
                      clearFieldError('target_crops')
                    }}
                    error={fieldErrors.target_crops}
                    disabled={saving}
                  />

                  <Select
                    id="province-select"
                    label="Tỉnh / Thành phố"
                    required
                    value={selectedProvinceCode}
                    onChange={(e) => handleProvinceChange(e.target.value)}
                    error={fieldErrors.province_code}
                    disabled={saving}
                  >
                    <option value="">-- Chọn tỉnh / thành phố --</option>
                    {administrativeUnits.map((u) => (
                      <option key={u.code} value={u.code}>
                        {normalizeSouthernProvinceDisplayName(u.code, u.name)}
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
                      {selectedProvinceCode ? '-- Chọn xã / phường --' : 'Chọn tỉnh trước'}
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
                  label="Địa chỉ trụ sở / Trạm thu mua"
                  required
                  value={addressDetail}
                  onChange={(e) => {
                    setAddressDetail(e.target.value)
                    clearFieldError('address_detail')
                  }}
                  error={fieldErrors.address_detail}
                  disabled={saving}
                />

                <Textarea
                  id="warehouse-info-input"
                  label="Quy mô kho bãi & năng lực sơ chế (không bắt buộc)"
                  value={warehouseInfo}
                  onChange={(e) => {
                    setWarehouseInfo(e.target.value)
                    clearFieldError('warehouse_info')
                  }}
                  rows={3}
                  error={fieldErrors.warehouse_info}
                  disabled={saving}
                />

                <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE7E2]">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => {
                      restoreSavedSnapshot()
                      setEditModalOpen(false)
                    }}
                  >
                    Hủy
                  </Button>
                  <Button
                    id="submit-buyer-profile-btn"
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={saving}
                    icon={<Save className="w-4 h-4" />}
                  >
                    Lưu thay đổi
                  </Button>
                </div>
              </form>
            </Modal>
          )}
        </>
      )}
    </div>
  )
}

export default BuyerProfilePage
