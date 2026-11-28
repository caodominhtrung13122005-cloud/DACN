import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Calendar,
  Eye,
  Lock,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sprout,
  X,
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
import {
  formatViDate,
  getListingStatusLabel,
} from '../../features/farming/constants/farmerLabels'
import type { ApiApprovedHarvestSupply } from '../../features/farming/types/apiContract'
import { normalizeSouthernProvinceDisplayName } from '../../features/farming/utils/southernVietnamGeo'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import { profileService } from '../../services/api/profileService'
import type { AdministrativeUnit } from '../../types/auth'
import type { ProposalPickupMethod } from '../../types/connectionCore'
import {
  formatKgValue,
  parseApiValidationError,
  validatePositiveQuantityKg,
} from '../../utils/apiError'

const CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'Tất cả nhóm cây trồng' },
  ...PUBLIC_CATEGORIES.map((category) => ({
    value: category.key,
    label: category.name,
  })),
]

const STANDARD_OPTIONS = [
  { value: 'ALL', label: 'Tất cả tiêu chuẩn' },
  { value: 'VietGAP', label: 'VietGAP' },
  { value: 'GlobalGAP', label: 'GlobalGAP' },
  { value: 'Organic', label: 'Hữu cơ' },
]

function getStatusBadgeVariant(status: string): BadgeVariant {
  switch (status) {
    case 'AVAILABLE':
      return 'info'
    case 'PARTIALLY_COMMITTED':
      return 'warning'
    case 'FULLY_COMMITTED':
      return 'success'
    default:
      return 'neutral'
  }
}

interface ProposalDraft {
  proposed_quantity_kg: string
  proposed_price: string
  pickup_date: string
  pickup_method: ProposalPickupMethod
  note: string
}

export function BuyerSupplyPage() {
  const { id: routeSupplyId } = useParams<{ id?: string }>()
  const navigate = useNavigate()

  // Filters
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState('ALL')
  const [provinceCode, setProvinceCode] = useState('ALL')
  const [communeCode, setCommuneCode] = useState('ALL')
  const [farmingStandard, setFarmingStandard] = useState('ALL')
  const [minQuantityKg, setMinQuantityKg] = useState('')
  const [maxQuantityKg, setMaxQuantityKg] = useState('')
  const [harvestFrom, setHarvestFrom] = useState('')
  const [harvestTo, setHarvestTo] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)

  // Reference & list state
  const [provinces, setProvinces] = useState<AdministrativeUnit[]>([])
  const [supplies, setSupplies] = useState<ApiApprovedHarvestSupply[]>([])
  const [totalSupplies, setTotalSupplies] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)

  // Supply Detail Modal
  const [detailSupply, setDetailSupply] = useState<ApiApprovedHarvestSupply | null>(null)
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  // Submit Proposal Modal
  const [proposalTarget, setProposalTarget] = useState<ApiApprovedHarvestSupply | null>(null)
  const [proposalDraft, setProposalDraft] = useState<ProposalDraft>({
    proposed_quantity_kg: '',
    proposed_price: '',
    pickup_date: '',
    pickup_method: 'AT_FARM',
    note: '',
  })
  const [proposalErrors, setProposalErrors] = useState<Record<string, string>>({})
  const [proposalSubmitError, setProposalSubmitError] = useState<string | null>(null)
  const [submittingProposal, setSubmittingProposal] = useState<boolean>(false)

  const reqSeqRef = useRef(0)

  useEffect(() => {
    let active = true
    void profileService
      .getAdministrativeUnits()
      .then((res) => {
        if (active && res?.data) setProvinces(res.data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const availableCommunes = useMemo(() => {
    if (provinceCode === 'ALL') return []
    return provinces.find((p) => p.code === provinceCode)?.communes ?? []
  }, [provinces, provinceCode])

  const loadSupplies = useCallback(async () => {
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId
    setLoading(true)
    setLoadError(null)

    try {
      const res = await buyerDemandService.getApprovedSupplies({
        q: keyword,
        category,
        province_code: provinceCode,
        commune_code: communeCode,
        farming_standard: farmingStandard,
        min_quantity_kg: minQuantityKg,
        max_quantity_kg: maxQuantityKg,
        harvest_from: harvestFrom || undefined,
        harvest_to: harvestTo || undefined,
        only_available: onlyAvailable || undefined,
        per_page: 30,
      })
      if (reqSeqRef.current !== reqId) return
      setSupplies(res.data ?? [])
      setTotalSupplies(res.meta?.total ?? res.data?.length ?? 0)
    } catch (err) {
      if (reqSeqRef.current !== reqId) return
      const parsed = parseApiValidationError(
        err,
        'Không thể tải danh sách nguồn cung đã duyệt. Vui lòng thử lại.',
      )
      setLoadError(parsed.message)
    } finally {
      if (reqSeqRef.current === reqId) {
        setLoading(false)
      }
    }
  }, [
    keyword,
    category,
    provinceCode,
    communeCode,
    farmingStandard,
    minQuantityKg,
    maxQuantityKg,
    harvestFrom,
    harvestTo,
    onlyAvailable,
  ])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSupplies()
    }, 180)
    return () => window.clearTimeout(timer)
  }, [loadSupplies])

  // Open detail automatically when visiting /buyer/supply/:id
  useEffect(() => {
    if (!routeSupplyId) return
    let active = true
    void Promise.resolve().then(async () => {
      setLoadingDetail(true)
      setDetailError(null)
      try {
        const fresh = await buyerDemandService.getApprovedSupplyDetail(routeSupplyId)
        if (active) setDetailSupply(fresh)
      } catch (err) {
        if (active) {
          const parsed = parseApiValidationError(
            err,
            'Không tìm thấy tin nguồn cung đã duyệt yêu cầu.',
          )
          setDetailError(parsed.message)
        }
      } finally {
        if (active) setLoadingDetail(false)
      }
    })
    return () => {
      active = false
    }
  }, [routeSupplyId])

  const handleOpenDetail = async (supply: ApiApprovedHarvestSupply) => {
    setDetailSupply(supply)
    setDetailError(null)
    setLoadingDetail(true)
    try {
      const fresh = await buyerDemandService.getApprovedSupplyDetail(supply.id)
      setDetailSupply(fresh)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải chi tiết tin nguồn cung.',
      )
      setDetailError(parsed.message)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleCloseDetail = () => {
    setDetailSupply(null)
    setDetailError(null)
    if (routeSupplyId) {
      navigate('/buyer/supply', { replace: true })
    }
  }

  const handleOpenProposalModal = (supply: ApiApprovedHarvestSupply) => {
    setDetailSupply(null)
    setProposalTarget(supply)
    setProposalErrors({})
    setProposalSubmitError(null)
    setProposalDraft({
      proposed_quantity_kg: '',
      proposed_price: supply.reference_price || '',
      pickup_date: supply.expected_harvest_date || '',
      pickup_method: 'AT_FARM',
      note: '',
    })
  }

  const handleSubmitProposal = async (e: FormEvent) => {
    e.preventDefault()
    if (!proposalTarget || submittingProposal) return

    setProposalSubmitError(null)
    const errs: Record<string, string> = {}

    const maxAvail = Number(proposalTarget.available_quantity_kg)
    const qtyCheck = validatePositiveQuantityKg(proposalDraft.proposed_quantity_kg, {
      required: true,
      fieldLabel: 'Khối lượng đề nghị',
      requiredMessage: 'Vui lòng nhập khối lượng muốn đề nghị (kg).',
      max: Number.isFinite(maxAvail) ? maxAvail : undefined,
      maxMessage: `Khối lượng đề nghị không được vượt quá phần khả dụng hiện tại (${formatKgValue(proposalTarget.available_quantity_kg)}).`,
    })
    if (!qtyCheck.valid && qtyCheck.error) {
      errs.proposed_quantity_kg = qtyCheck.error
    }

    if (!proposalDraft.proposed_price.trim() || proposalDraft.proposed_price.trim().length < 2) {
      errs.proposed_price = 'Vui lòng nhập mức giá đề xuất.'
    }

    if (!proposalDraft.pickup_date) {
      errs.pickup_date = 'Vui lòng chọn ngày nhận hàng dự kiến.'
    }

    setProposalErrors(errs)
    if (Object.keys(errs).length > 0 || !qtyCheck.normalized) return

    setSubmittingProposal(true)
    try {
      const res = await connectionCoreService.createBuyerProposal({
        listing_id: proposalTarget.id,
        proposed_quantity_kg: qtyCheck.normalized,
        proposed_price: proposalDraft.proposed_price.trim(),
        pickup_date: proposalDraft.pickup_date,
        pickup_method: proposalDraft.pickup_method,
        note: proposalDraft.note.trim() || null,
      })
      setProposalTarget(null)
      setBanner({
        variant: 'success',
        text: `${res.message} Bạn có thể theo dõi phản hồi của nhà vườn tại mục Đề nghị thu mua.`,
      })
      await loadSupplies()
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể gửi đề nghị thu mua. Vui lòng kiểm tra lại thông tin.',
      )
      setProposalErrors(parsed.fieldErrors)
      setProposalSubmitError(parsed.message)
    } finally {
      setSubmittingProposal(false)
    }
  }

  const hasActiveFilters =
    keyword.trim() !== '' ||
    category !== 'ALL' ||
    provinceCode !== 'ALL' ||
    communeCode !== 'ALL' ||
    farmingStandard !== 'ALL' ||
    minQuantityKg !== '' ||
    maxQuantityKg !== '' ||
    harvestFrom !== '' ||
    harvestTo !== '' ||
    onlyAvailable

  const handleResetFilters = () => {
    setKeyword('')
    setCategory('ALL')
    setProvinceCode('ALL')
    setCommuneCode('ALL')
    setFarmingStandard('ALL')
    setMinQuantityKg('')
    setMaxQuantityKg('')
    setHarvestFrom('')
    setHarvestTo('')
    setOnlyAvailable(false)
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            Khám phá nguồn cung đã duyệt
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            Tra cứu các tin nguồn cung nông sản do nhà vườn công bố và đã qua kiểm duyệt, sau đó
            gửi đề nghị thu mua trực tiếp.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void loadSupplies()}
          disabled={loading}
          icon={<RefreshCw className="w-4 h-4" />}
          className="self-start sm:self-center shrink-0"
        >
          Làm mới
        </Button>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{banner.text}</span>
            <div className="flex items-center gap-3 shrink-0">
              {banner.variant === 'success' && (
                <Link
                  to="/buyer/proposals"
                  className="text-xs font-semibold underline text-emerald-900"
                >
                  Xem đề nghị đã gửi
                </Link>
              )}
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="text-xs font-medium underline cursor-pointer"
              >
                Ẩn
              </button>
            </div>
          </div>
        </Alert>
      )}

      {/* Filters Card */}
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              id="supply-search-input"
              label="Tìm cây trồng hoặc giống"
              placeholder="Ví dụ: Xoài, Sầu riêng Ri6..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />

            <Select
              id="supply-category-select"
              label="Nhóm cây trồng"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Select
              id="supply-province-select"
              label="Tỉnh / Thành phố"
              value={provinceCode}
              onChange={(e) => {
                setProvinceCode(e.target.value)
                setCommuneCode('ALL')
              }}
            >
              <option value="ALL">Tất cả 8 tỉnh Nam Bộ</option>
              {provinces.map((p) => (
                <option key={p.code} value={p.code}>
                  {normalizeSouthernProvinceDisplayName(p.code, p.name)}
                </option>
              ))}
            </Select>

            <Select
              id="supply-commune-select"
              label="Xã / Phường"
              value={communeCode}
              disabled={provinceCode === 'ALL'}
              onChange={(e) => setCommuneCode(e.target.value)}
            >
              <option value="ALL">
                {provinceCode === 'ALL' ? 'Chọn tỉnh trước' : 'Tất cả xã/phường'}
              </option>
              {availableCommunes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <Select
              id="supply-standard-select"
              label="Tiêu chuẩn canh tác"
              value={farmingStandard}
              onChange={(e) => setFarmingStandard(e.target.value)}
            >
              {STANDARD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Input
              id="supply-min-qty-input"
              label="Khả dụng từ (kg)"
              type="number"
              min="0"
              placeholder="VD: 500"
              value={minQuantityKg}
              onChange={(e) => setMinQuantityKg(e.target.value)}
            />

            <Input
              id="supply-max-qty-input"
              label="Khả dụng đến (kg)"
              type="number"
              min="0"
              placeholder="VD: 5000"
              value={maxQuantityKg}
              onChange={(e) => setMaxQuantityKg(e.target.value)}
            />

            <Input
              id="supply-harvest-from"
              label="Thu hoạch từ ngày"
              type="date"
              value={harvestFrom}
              onChange={(e) => setHarvestFrom(e.target.value)}
            />

            <Input
              id="supply-harvest-to"
              label="Thu hoạch đến ngày"
              type="date"
              value={harvestTo}
              onChange={(e) => setHarvestTo(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border-subtle)] text-xs">
            <label className="inline-flex items-center gap-2 text-[var(--color-text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Chỉ hiển thị nguồn cung đang còn khối lượng khả dụng</span>
            </label>

            <div className="flex items-center gap-3">
              <span className="text-[var(--color-text-muted)]">
                Tìm thấy <strong className="text-[var(--color-text-primary)]">{totalSupplies}</strong>{' '}
                nguồn cung
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Xóa bộ lọc</span>
                </button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <Skeleton variant="rectangular" className="h-64 w-full" />
          <Skeleton variant="rectangular" className="h-64 w-full" />
          <Skeleton variant="rectangular" className="h-64 w-full" />
        </div>
      )}

      {/* Error */}
      {!loading && loadError && (
        <Alert variant="error" title="Không tải được danh sách nguồn cung">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadSupplies()}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Empty */}
      {!loading && !loadError && supplies.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-emerald-50 text-[var(--color-brand-primary)] flex items-center justify-center mx-auto">
              <Search className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                {hasActiveFilters
                  ? 'Không tìm thấy nguồn cung phù hợp với bộ lọc'
                  : 'Hiện chưa có nguồn cung nào được công bố'}
              </h2>
              <p className="text-sm text-[var(--color-text-muted)] max-w-md mx-auto">
                {hasActiveFilters
                  ? 'Thử mở rộng khoảng ngày thu hoạch, khối lượng hoặc xóa bớt điều kiện lọc.'
                  : 'Bạn có thể đăng nhu cầu thu mua để nhà vườn chủ động xem và đối chiếu với mùa vụ sắp thu hoạch.'}
              </p>
            </div>
            <div className="pt-1">
              {hasActiveFilters ? (
                <Button type="button" variant="secondary" size="sm" onClick={handleResetFilters}>
                  Xóa bộ lọc
                </Button>
              ) : (
                <Link to="/buyer/demands">
                  <Button variant="primary" size="sm">
                    Đăng nhu cầu thu mua
                  </Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Supply Cards Grid */}
      {!loading && !loadError && supplies.length > 0 && (
        <div
          data-testid="buyer-supplies-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {supplies.map((supply) => {
            const cropTitle = [supply.crop_name, supply.variety].filter(Boolean).join(' — ')
            const locationText = [supply.location?.commune_name, supply.location?.province_name]
              .filter(Boolean)
              .join(', ')
            const canPropose =
              supply.can_submit_proposal ??
              (Number(supply.available_quantity_kg) > 0 &&
                (supply.status === 'AVAILABLE' || supply.status === 'PARTIALLY_COMMITTED'))

            return (
              <Card
                key={supply.id}
                data-testid={`buyer-supply-card-${supply.id}`}
                className="flex flex-col justify-between overflow-hidden"
              >
                <CardContent className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    {/* Top badges */}
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        {supply.code}
                      </span>
                      <Badge variant={getStatusBadgeVariant(supply.status)} size="sm">
                        {getListingStatusLabel(supply.status)}
                      </Badge>
                    </div>

                    {/* Title & Farm */}
                    <div className="space-y-1">
                      <h2 className="font-heading text-base font-bold text-[var(--color-text-primary)] leading-snug">
                        {cropTitle || 'Nguồn cung nông sản'}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-text-muted)]">
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--color-text-secondary)]">
                          <Sprout className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                          <span>{supply.producer_summary.farm_name}</span>
                        </span>
                        {supply.producer_summary.farming_standard && (
                          <Badge variant="success" size="sm">
                            {supply.producer_summary.farming_standard}
                          </Badge>
                        )}
                      </div>
                      {locationText && (
                        <div className="text-xs text-[var(--color-text-muted)] inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          <span>{locationText}</span>
                        </div>
                      )}
                    </div>

                    {/* Server Quantities */}
                    <div className="grid grid-cols-2 gap-2.5 p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)] text-xs">
                      <div>
                        <div className="text-[var(--color-text-muted)]">Khả dụng hiện tại</div>
                        <div className="font-bold text-sm text-emerald-800 mt-0.5">
                          {formatKgValue(supply.available_quantity_kg)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[var(--color-text-muted)]">Dự kiến cung ứng</div>
                        <div className="font-semibold text-sm text-[var(--color-text-primary)] mt-0.5">
                          {formatKgValue(supply.expected_quantity_kg)}
                        </div>
                      </div>
                      {supply.reserved_quantity_kg !== undefined && (
                        <div className="col-span-2 pt-1.5 border-t border-[var(--color-border-subtle)] text-[11px] text-[var(--color-text-muted)]">
                          Đang giữ chỗ: {formatKgValue(supply.reserved_quantity_kg)} · Đã cam kết:{' '}
                          {formatKgValue(supply.committed_quantity_kg ?? '0')}
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span>
                          Thu hoạch dự kiến:{' '}
                          <strong>{formatViDate(supply.expected_harvest_date)}</strong> (±
                          {supply.harvest_window_days} ngày)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">Quy cách: {supply.packaging_spec}</span>
                      </div>
                      {supply.reference_price && (
                        <div>
                          Giá tham khảo:{' '}
                          <strong className="text-[var(--color-text-primary)]">
                            {supply.reference_price}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="flex-1 justify-center"
                      onClick={() => void handleOpenDetail(supply)}
                      icon={<Eye className="w-3.5 h-3.5" />}
                      data-testid={`view-supply-detail-btn-${supply.id}`}
                    >
                      Chi tiết
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      className="flex-1 justify-center"
                      disabled={!canPropose}
                      onClick={() => handleOpenProposalModal(supply)}
                      icon={<Send className="w-3.5 h-3.5" />}
                      data-testid={`open-propose-btn-${supply.id}`}
                    >
                      {canPropose ? 'Gửi đề nghị' : 'Tạm hết'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 1: APPROVED SUPPLY DETAIL (REAL API, ZERO PRIVATE GPS/CONTACT) */}
      {/* =================================================================== */}
      <Modal
        isOpen={detailSupply !== null || (Boolean(routeSupplyId) && (loadingDetail || Boolean(detailError)))}
        onClose={handleCloseDetail}
        title="Chi tiết nguồn cung nông sản"
        size="lg"
      >
        {loadingDetail && !detailSupply ? (
          <div className="space-y-3 py-4">
            <Skeleton variant="rectangular" className="h-16 w-full" />
            <Skeleton variant="rectangular" className="h-28 w-full" />
          </div>
        ) : detailError && !detailSupply ? (
          <div className="space-y-4">
            <Alert variant="error">{detailError}</Alert>
            <div className="flex justify-end">
              <Button type="button" variant="secondary" size="sm" onClick={handleCloseDetail}>
                Đóng
              </Button>
            </div>
          </div>
        ) : detailSupply ? (
          <div className="space-y-4 text-sm" data-testid="buyer-supply-detail-modal">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    {detailSupply.code}
                  </span>
                  <h3 className="font-heading font-bold text-base text-[var(--color-text-primary)]">
                    {[detailSupply.crop_name, detailSupply.variety].filter(Boolean).join(' — ')}
                  </h3>
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1">
                  Nhà vườn:{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    {detailSupply.producer_summary.farm_name}
                  </strong>
                  {detailSupply.producer_summary.farming_standard
                    ? ` · Tiêu chuẩn ${detailSupply.producer_summary.farming_standard}`
                    : ''}
                </div>
              </div>
              <Badge variant={getStatusBadgeVariant(detailSupply.status)}>
                {getListingStatusLabel(detailSupply.status)}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-emerald-50/70 border border-emerald-200">
                <div className="text-emerald-900">Khả dụng</div>
                <div className="font-bold text-sm text-emerald-800 mt-0.5">
                  {formatKgValue(detailSupply.available_quantity_kg)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-[var(--color-text-muted)]">Dự kiến cung ứng</div>
                <div className="font-semibold text-sm text-[var(--color-text-primary)] mt-0.5">
                  {formatKgValue(detailSupply.expected_quantity_kg)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-[var(--color-text-muted)]">Đang giữ chỗ</div>
                <div className="font-semibold text-sm text-amber-800 mt-0.5">
                  {formatKgValue(detailSupply.reserved_quantity_kg ?? '0')}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-[var(--color-border-subtle)]">
                <div className="text-[var(--color-text-muted)]">Đã cam kết</div>
                <div className="font-semibold text-sm text-[var(--color-text-primary)] mt-0.5">
                  {formatKgValue(detailSupply.committed_quantity_kg ?? '0')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
                <div className="text-[var(--color-text-muted)]">Khu vực sản xuất</div>
                <div className="font-medium text-[var(--color-text-primary)]">
                  {[detailSupply.location?.commune_name, detailSupply.location?.province_name]
                    .filter(Boolean)
                    .join(', ') || 'Nam Bộ'}
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)]">
                  {detailSupply.location?.is_gps_public
                    ? 'Nhà vườn đã công khai vị trí vườn'
                    : 'Chỉ hiển thị địa bàn hành chính, bảo mật tọa độ chính xác của vườn'}
                </div>
              </div>

              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
                <div className="text-[var(--color-text-muted)]">Thời điểm thu hoạch dự kiến</div>
                <div className="font-medium text-[var(--color-text-primary)]">
                  {formatViDate(detailSupply.expected_harvest_date)} (±
                  {detailSupply.harvest_window_days} ngày)
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)]">
                  Sản lượng là mức dự kiến của đợt thu hoạch, không phải hàng lưu kho sẵn
                </div>
              </div>

              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
                <div className="text-[var(--color-text-muted)]">Quy cách đóng gói</div>
                <div className="font-medium text-[var(--color-text-primary)]">
                  {detailSupply.packaging_spec}
                </div>
              </div>

              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-[var(--color-border-subtle)] space-y-1">
                <div className="text-[var(--color-text-muted)]">Giá tham khảo</div>
                <div className="font-semibold text-[var(--color-text-primary)]">
                  {detailSupply.reference_price || 'Thỏa thuận khi gửi đề nghị'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)] bg-slate-50 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3.5 py-2.5">
              <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Số điện thoại, Zalo và Facebook của nhà vườn được bảo mật và chỉ mở sau khi nhà
                vườn chấp nhận đề nghị và cả hai bên cùng xác nhận thỏa thuận thu mua.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
              <Button type="button" variant="secondary" size="sm" onClick={handleCloseDetail}>
                Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={
                  !(
                    detailSupply.can_submit_proposal ??
                    (Number(detailSupply.available_quantity_kg) > 0 &&
                      (detailSupply.status === 'AVAILABLE' ||
                        detailSupply.status === 'PARTIALLY_COMMITTED'))
                  )
                }
                icon={<Send className="w-3.5 h-3.5" />}
                onClick={() => handleOpenProposalModal(detailSupply)}
                data-testid="detail-modal-propose-btn"
              >
                Gửi đề nghị thu mua
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 2: SUBMIT REAL PURCHASE PROPOSAL                               */}
      {/* =================================================================== */}
      <Modal
        isOpen={proposalTarget !== null}
        onClose={() => !submittingProposal && setProposalTarget(null)}
        title="Gửi đề nghị thu mua tới nhà vườn"
        size="md"
      >
        {proposalTarget && (
          <form onSubmit={handleSubmitProposal} noValidate className="space-y-4 text-sm">
            <div className="p-3 rounded-[var(--radius-md,8px)] bg-emerald-50/60 border border-emerald-200/80 space-y-1 text-xs">
              <div className="font-semibold text-emerald-950">
                {[proposalTarget.crop_name, proposalTarget.variety].filter(Boolean).join(' — ')} (
                {proposalTarget.code})
              </div>
              <div className="text-emerald-900">
                Nhà vườn: <strong>{proposalTarget.producer_summary.farm_name}</strong> · Khả dụng
                hiện tại: <strong>{formatKgValue(proposalTarget.available_quantity_kg)}</strong>
              </div>
            </div>

            {proposalSubmitError && <Alert variant="error">{proposalSubmitError}</Alert>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                id="proposal-qty-input"
                label="Khối lượng đề nghị (kg)"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                placeholder={`Tối đa ${proposalTarget.available_quantity_kg}`}
                value={proposalDraft.proposed_quantity_kg}
                onChange={(e) => {
                  setProposalDraft((prev) => ({ ...prev, proposed_quantity_kg: e.target.value }))
                  setProposalErrors((prev) => ({ ...prev, proposed_quantity_kg: '' }))
                }}
                error={proposalErrors.proposed_quantity_kg || undefined}
                disabled={submittingProposal}
              />

              <Input
                id="proposal-price-input"
                label="Mức giá đề xuất"
                required
                placeholder="VD: 46.000 đ/kg tại vườn"
                value={proposalDraft.proposed_price}
                onChange={(e) => {
                  setProposalDraft((prev) => ({ ...prev, proposed_price: e.target.value }))
                  setProposalErrors((prev) => ({ ...prev, proposed_price: '' }))
                }}
                error={proposalErrors.proposed_price || undefined}
                disabled={submittingProposal}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                id="proposal-pickup-date-input"
                label="Ngày dự kiến nhận hàng"
                type="date"
                required
                value={proposalDraft.pickup_date}
                onChange={(e) => {
                  setProposalDraft((prev) => ({ ...prev, pickup_date: e.target.value }))
                  setProposalErrors((prev) => ({ ...prev, pickup_date: '' }))
                }}
                error={proposalErrors.pickup_date || undefined}
                disabled={submittingProposal}
              />

              <Select
                id="proposal-pickup-method-select"
                label="Hình thức giao nhận"
                required
                value={proposalDraft.pickup_method}
                onChange={(e) =>
                  setProposalDraft((prev) => ({
                    ...prev,
                    pickup_method: e.target.value as ProposalPickupMethod,
                  }))
                }
                disabled={submittingProposal}
              >
                <option value="AT_FARM">Nhận tại vườn</option>
                <option value="AT_COLLECTION_POINT">Nhận tại điểm tập kết</option>
              </Select>
            </div>

            <Textarea
              id="proposal-note-input"
              label="Ghi chú gửi nhà vườn (không bắt buộc)"
              rows={3}
              placeholder="Ví dụ: Yêu cầu phân loại trái đều, khung giờ xe vào bốc hàng..."
              value={proposalDraft.note}
              onChange={(e) =>
                setProposalDraft((prev) => ({ ...prev, note: e.target.value }))
              }
              disabled={submittingProposal}
            />

            <div className="flex items-start gap-2 text-xs text-[var(--color-text-muted)] bg-slate-50 border border-[var(--color-border-subtle)] rounded-[var(--radius-md,8px)] px-3 py-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Đề nghị mới gửi chưa giữ chỗ khối lượng. Khi nhà vườn chấp nhận, hệ thống mới giữ
                chỗ và tạo thỏa thuận để cả hai bên cùng xác nhận.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submittingProposal}
                onClick={() => setProposalTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={submittingProposal}
                icon={<Send className="w-3.5 h-3.5" />}
                data-testid="submit-proposal-modal-btn"
              >
                {submittingProposal ? 'Đang gửi...' : 'Gửi đề nghị thu mua'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

export default BuyerSupplyPage
