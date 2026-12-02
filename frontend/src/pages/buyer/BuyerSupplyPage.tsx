import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Calendar,
  Eye,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Send,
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
  Select,
  Skeleton,
} from '../../components/ui'
import { PUBLIC_CATEGORIES } from '../../data/farming/publicDataset'
import {
  BuyerProposalSubmitModal,
  BuyerSupplyDetailModal,
} from '../../features/farming/components/BuyerSupplyActionModals'
import {
  canSubmitProposalForSupply,
  getSupplyStatusBadgeVariant,
} from '../../features/farming/utils/buyerSupplyUtils'
import {
  formatViDate,
  getListingStatusLabel,
} from '../../features/farming/constants/farmerLabels'
import type {
  ApiApprovedHarvestSupply,
  ApiPaginationMeta,
} from '../../features/farming/types/apiContract'
import { normalizeSouthernProvinceDisplayName } from '../../features/farming/utils/southernVietnamGeo'
import { normalizeSouthernProvinceCode } from '../../features/marketplace/filterUtils'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { profileService } from '../../services/api/profileService'
import { publicMapService } from '../../services/api/publicMapService'
import type { AdministrativeUnit } from '../../types/auth'
import type { PublicMapCropOption } from '../../types/publicMap'
import {
  formatKgValue,
  parseApiValidationError,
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

function sanitizeMonthParam(raw: string | null): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(trimmed) ? trimmed : ''
}

function sanitizeCropIdParam(raw: string | null): string {
  if (!raw) return 'ALL'
  const num = Number(raw.trim())
  return Number.isInteger(num) && num > 0 ? String(num) : 'ALL'
}

export function BuyerSupplyPage() {
  const { id: routeSupplyId } = useParams<{ id?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // Filters initialized from URL query params (supports ?province_code=82 or ?province=82, ?category=, ?crop_id=, ?harvest_month=, ?q=)
  const [keyword, setKeyword] = useState(() => (searchParams.get('q') || '').trim())
  const [category, setCategory] = useState(() => (searchParams.get('category') || '').trim() || 'ALL')
  const [cropId, setCropId] = useState(() => sanitizeCropIdParam(searchParams.get('crop_id')))
  const [harvestMonth, setHarvestMonth] = useState(() =>
    sanitizeMonthParam(searchParams.get('harvest_month')),
  )
  const [provinceCode, setProvinceCode] = useState(() => {
    const raw = searchParams.get('province_code') || searchParams.get('province')
    return normalizeSouthernProvinceCode(raw) || 'ALL'
  })
  const [communeCode, setCommuneCode] = useState('ALL')
  const [farmingStandard, setFarmingStandard] = useState('ALL')
  const [minQuantityKg, setMinQuantityKg] = useState('')
  const [maxQuantityKg, setMaxQuantityKg] = useState('')
  const [harvestFrom, setHarvestFrom] = useState('')
  const [harvestTo, setHarvestTo] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)

  // Reference & list state
  const [provinces, setProvinces] = useState<AdministrativeUnit[]>([])
  const [cropOptions, setCropOptions] = useState<PublicMapCropOption[]>([])
  const [supplies, setSupplies] = useState<ApiApprovedHarvestSupply[]>([])
  const [totalSupplies, setTotalSupplies] = useState<number>(0)
  const [supplyMeta, setSupplyMeta] = useState<ApiPaginationMeta | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)

  // Supply Detail Modal
  const [detailSupply, setDetailSupply] = useState<ApiApprovedHarvestSupply | null>(null)
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  // Submit Proposal Modal
  const [proposalTarget, setProposalTarget] = useState<ApiApprovedHarvestSupply | null>(null)

  const reqSeqRef = useRef(0)
  const lastWrittenSearchRef = useRef<string>(searchParams.toString())

  useEffect(() => {
    let active = true
    void Promise.all([
      profileService.getAdministrativeUnits().catch(() => null),
      publicMapService.getMapOptions().catch(() => null),
    ]).then(([adminRes, mapOptionsRes]) => {
      if (!active) return
      if (adminRes?.data) setProvinces(adminRes.data)
      if (mapOptionsRes?.crops) setCropOptions(mapOptionsRes.crops)
    })
    return () => {
      active = false
    }
  }, [])

  // Sync URL -> state when user presses Browser Back/Forward or clicks Sidebar reset link
  useEffect(() => {
    const incoming = searchParams.toString()
    if (incoming === lastWrittenSearchRef.current) return
    lastWrittenSearchRef.current = incoming

    const nextProv = normalizeSouthernProvinceCode(
      searchParams.get('province_code') || searchParams.get('province'),
    ) || 'ALL'
    const nextCat = (searchParams.get('category') || '').trim() || 'ALL'
    const nextCrop = sanitizeCropIdParam(searchParams.get('crop_id'))
    const nextMonth = sanitizeMonthParam(searchParams.get('harvest_month'))
    const nextQ = (searchParams.get('q') || '').trim()

    setProvinceCode(nextProv)
    setCommuneCode('ALL')
    setCategory(nextCat)
    setCropId(nextCrop)
    setHarvestMonth(nextMonth)
    setKeyword(nextQ)
  }, [searchParams])

  // Sync state -> URL when Buyer adjusts filters (never overwrites external URL navigation)
  useEffect(() => {
    const next = new URLSearchParams()
    if (provinceCode !== 'ALL') next.set('province_code', provinceCode)
    if (category !== 'ALL') next.set('category', category)
    if (cropId !== 'ALL') next.set('crop_id', cropId)
    if (harvestMonth) next.set('harvest_month', harvestMonth)
    if (keyword.trim()) next.set('q', keyword.trim())

    const nextStr = next.toString()
    if (nextStr !== lastWrittenSearchRef.current) {
      lastWrittenSearchRef.current = nextStr
      setSearchParams(next, { replace: true })
    }
  }, [provinceCode, category, cropId, harvestMonth, keyword, setSearchParams])

  const filteredCropOptions = useMemo(() => {
    if (category === 'ALL') return cropOptions
    return cropOptions.filter((c) => !c.category_key || c.category_key === category)
  }, [cropOptions, category])

  const availableCommunes = useMemo(() => {
    if (provinceCode === 'ALL') return []
    return provinces.find((p) => p.code === provinceCode)?.communes ?? []
  }, [provinces, provinceCode])

  const filterKey = useMemo(
    () =>
      [
        keyword,
        category,
        cropId,
        harvestMonth,
        provinceCode,
        communeCode,
        farmingStandard,
        minQuantityKg,
        maxQuantityKg,
        harvestFrom,
        harvestTo,
        String(onlyAvailable),
      ].join('|'),
    [
      keyword,
      category,
      cropId,
      harvestMonth,
      provinceCode,
      communeCode,
      farmingStandard,
      minQuantityKg,
      maxQuantityKg,
      harvestFrom,
      harvestTo,
      onlyAvailable,
    ],
  )
  const [pageState, setPageState] = useState<{ key: string; page: number }>({
    key: '',
    page: 1,
  })
  const currentPage = pageState.key === filterKey ? pageState.page : 1

  const loadSupplies = useCallback(async () => {
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId
    setLoading(true)
    setLoadError(null)

    try {
      const res = await buyerDemandService.getApprovedSupplies({
        q: keyword,
        category,
        crop_id: cropId !== 'ALL' ? cropId : undefined,
        harvest_month: harvestMonth || undefined,
        province_code: provinceCode,
        commune_code: communeCode,
        farming_standard: farmingStandard,
        min_quantity_kg: minQuantityKg,
        max_quantity_kg: maxQuantityKg,
        harvest_from: harvestFrom || undefined,
        harvest_to: harvestTo || undefined,
        only_available: onlyAvailable || undefined,
        page: currentPage,
        per_page: 18,
      })
      if (reqSeqRef.current !== reqId) return
      setSupplies(res.data ?? [])
      setSupplyMeta(res.meta ?? null)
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
    cropId,
    harvestMonth,
    provinceCode,
    communeCode,
    farmingStandard,
    minQuantityKg,
    maxQuantityKg,
    harvestFrom,
    harvestTo,
    onlyAvailable,
    currentPage,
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
  }

  const handleProposalSuccess = (message: string) => {
    setProposalTarget(null)
    setBanner({ variant: 'success', text: message })
    void loadSupplies()
  }

  const hasActiveFilters =
    keyword.trim() !== '' ||
    category !== 'ALL' ||
    cropId !== 'ALL' ||
    harvestMonth !== '' ||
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
    setCropId('ALL')
    setHarvestMonth('')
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
              onChange={(e) => {
                const nextCat = e.target.value
                setCategory(nextCat)
                if (
                  nextCat !== 'ALL' &&
                  cropId !== 'ALL' &&
                  !cropOptions.some(
                    (c) => String(c.id) === cropId && (!c.category_key || c.category_key === nextCat),
                  )
                ) {
                  setCropId('ALL')
                }
              }}
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Select
              id="supply-crop-select"
              label="Loại cây trồng"
              value={cropId}
              onChange={(e) => setCropId(e.target.value)}
            >
              <option value="ALL">Tất cả cây trồng</option>
              {filteredCropOptions.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.common_name}
                </option>
              ))}
            </Select>

            <Input
              id="supply-harvest-month"
              label="Tháng thu hoạch dự kiến"
              type="month"
              value={harvestMonth}
              onChange={(e) => setHarvestMonth(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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

            <div className="grid grid-cols-2 gap-2">
              <Input
                id="supply-min-qty-input"
                label="Từ (kg)"
                type="number"
                min="0"
                placeholder="500"
                value={minQuantityKg}
                onChange={(e) => setMinQuantityKg(e.target.value)}
              />
              <Input
                id="supply-max-qty-input"
                label="Đến (kg)"
                type="number"
                min="0"
                placeholder="5000"
                value={maxQuantityKg}
                onChange={(e) => setMaxQuantityKg(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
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
          className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {supplies.map((supply) => {
            const cropTitle = [supply.crop_name, supply.variety].filter(Boolean).join(' — ')
            const locationText = [supply.location?.commune_name, supply.location?.province_name]
              .filter(Boolean)
              .join(', ')
            const canPropose = canSubmitProposalForSupply(supply)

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
                      <Badge variant={getSupplyStatusBadgeVariant(supply.status)} size="sm">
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
                        <div className="text-[var(--color-text-muted)]">Còn khả dụng</div>
                        <div className="font-heading font-bold text-base text-emerald-800 tabular-nums mt-0.5">
                          {formatKgValue(supply.available_quantity_kg)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[var(--color-text-muted)]">Tổng đăng bán</div>
                        <div className="font-heading font-semibold text-base text-[var(--color-text-primary)] tabular-nums mt-0.5">
                          {formatKgValue(supply.expected_quantity_kg)}
                        </div>
                      </div>
                      {(Number(supply.reserved_quantity_kg || 0) > 0 ||
                        Number(supply.committed_quantity_kg || 0) > 0) && (
                        <div className="col-span-2 pt-1.5 border-t border-[var(--color-border-subtle)] text-[11px] text-[var(--color-text-muted)] tabular-nums">
                          Giữ chỗ: {formatKgValue(supply.reserved_quantity_kg ?? '0')} · Cam kết:{' '}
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

      {!loading && !loadError && supplyMeta && supplyMeta.last_page > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white px-4 py-3 text-xs text-[var(--color-text-muted)] shadow-[var(--shadow-subtle)]">
          <span>
            Trang <strong>{supplyMeta.current_page}</strong> / {supplyMeta.last_page} (Tổng{' '}
            {supplyMeta.total} nguồn cung)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={supplyMeta.current_page <= 1}
              onClick={() =>
                setPageState({ key: filterKey, page: Math.max(1, currentPage - 1) })
              }
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={supplyMeta.current_page >= supplyMeta.last_page}
              onClick={() => setPageState({ key: filterKey, page: currentPage + 1 })}
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}

      {/* Shared Detail & Proposal Modals */}
      <BuyerSupplyDetailModal
        isOpen={
          detailSupply !== null ||
          (Boolean(routeSupplyId) && (loadingDetail || Boolean(detailError)))
        }
        supply={detailSupply}
        loading={loadingDetail}
        error={detailError}
        onClose={handleCloseDetail}
        onOpenProposal={handleOpenProposalModal}
      />

      <BuyerProposalSubmitModal
        supply={proposalTarget}
        onClose={() => setProposalTarget(null)}
        onSuccess={handleProposalSuccess}
      />
    </div>
  )
}

export default BuyerSupplyPage
