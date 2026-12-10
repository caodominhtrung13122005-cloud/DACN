import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Eye,
  Info,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Send,
  Sprout,
  Target,
} from 'lucide-react'
import { Alert, Badge, Button, Select, Skeleton } from '../../components/ui'
import {
  BuyerProposalSubmitModal,
  BuyerSaveSupplyModal,
  BuyerSupplyDetailModal,
} from '../../features/farming/components/BuyerSupplyActionModals'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
import type {
  ApiApprovedHarvestSupply,
  ApiBuyerDemand,
} from '../../features/farming/types/apiContract'
import { canSubmitProposalForSupply } from '../../features/farming/utils/buyerSupplyUtils'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { buyerPortalService } from '../../services/api/buyerPortalService'
import type {
  ApiBuyerOutputMatchData,
  ApiBuyerOutputMatchItem,
} from '../../types/buyerPortal'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

type MatchSortOption = 'score_desc' | 'quantity_desc' | 'harvest_asc'
type FulfillmentFilter = 'ALL' | 'FULL' | 'PARTIAL'

export function BuyerMatchesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedDemandId, setSelectedDemandId] = useState<string>(
    () => searchParams.get('demand_id')?.trim() || '',
  )
  const [fulfillmentFilter, setFulfillmentFilter] = useState<FulfillmentFilter>('ALL')
  const [sortBy, setSortBy] = useState<MatchSortOption>('score_desc')

  const [openDemands, setOpenDemands] = useState<ApiBuyerDemand[]>([])
  const [loadingDemands, setLoadingDemands] = useState<boolean>(true)
  const [matchData, setMatchData] = useState<ApiBuyerOutputMatchData | null>(null)
  const [loadingMatches, setLoadingMatches] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)

  const [savedOverrides, setSavedOverrides] = useState<Record<number, boolean>>({})
  const [detailSupply, setDetailSupply] = useState<ApiApprovedHarvestSupply | null>(null)
  const [saveTarget, setSaveTarget] = useState<ApiApprovedHarvestSupply | null>(null)
  const [proposalTarget, setProposalTarget] = useState<ApiApprovedHarvestSupply | null>(null)

  const loadOpenDemands = useCallback(async () => {
    setLoadingDemands(true)
    try {
      const res = await buyerDemandService.getMyDemands({ status: 'OPEN', per_page: 50 })
      const loaded = res.data ?? []
      setOpenDemands(loaded)
      setSelectedDemandId((prev) =>
        prev && loaded.some((d) => String(d.id) === prev) ? prev : '',
      )
    } catch {
      setOpenDemands([])
    } finally {
      setLoadingDemands(false)
    }
  }, [])

  const loadMatches = useCallback(async (demandId: string) => {
    setLoadingMatches(true)
    setError(null)
    try {
      const data = await buyerPortalService.getOutputMatches(demandId || undefined)
      setMatchData(data)
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể tải danh sách nguồn cung phù hợp. Vui lòng thử lại.',
      )
      setError(parsed.message)
      setMatchData(null)
    } finally {
      setLoadingMatches(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadOpenDemands())
  }, [loadOpenDemands])

  useEffect(() => {
    const next = new URLSearchParams()
    if (selectedDemandId) next.set('demand_id', selectedDemandId)
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true })
    }
  }, [selectedDemandId, searchParams, setSearchParams])

  useEffect(() => {
    void Promise.resolve().then(() => loadMatches(selectedDemandId))
  }, [selectedDemandId, loadMatches])

  const isSupplySaved = useCallback(
    (supply: ApiApprovedHarvestSupply & { is_saved?: boolean }): boolean => {
      if (supply.id in savedOverrides) return savedOverrides[supply.id]
      return Boolean(supply.is_saved)
    },
    [savedOverrides],
  )

  const selectedDemandObj = useMemo(
    () => openDemands.find((d) => String(d.id) === selectedDemandId) ?? null,
    [openDemands, selectedDemandId],
  )

  const allMatches = useMemo(() => matchData?.matches ?? [], [matchData])

  const fullMatchesCount = useMemo(
    () => allMatches.filter((m) => m.fulfillment_tier === 'FULL').length,
    [allMatches],
  )

  const displayedMatches = useMemo(() => {
    let list: ApiBuyerOutputMatchItem[] = [...allMatches]

    if (fulfillmentFilter === 'FULL') {
      list = list.filter((m) => m.fulfillment_tier === 'FULL')
    } else if (fulfillmentFilter === 'PARTIAL') {
      list = list.filter((m) => m.fulfillment_tier !== 'FULL')
    }

    if (sortBy === 'quantity_desc') {
      list.sort(
        (a, b) =>
          (Number(b.harvest_supply.available_quantity_kg) || 0) -
          (Number(a.harvest_supply.available_quantity_kg) || 0),
      )
    } else if (sortBy === 'harvest_asc') {
      list.sort((a, b) =>
        String(a.harvest_supply.expected_harvest_date || '9999-12-31').localeCompare(
          String(b.harvest_supply.expected_harvest_date || '9999-12-31'),
        ),
      )
    } else {
      list.sort((a, b) => b.match_score - a.match_score)
    }

    return list
  }, [allMatches, fulfillmentFilter, sortBy])

  const isLoading = loadingDemands || loadingMatches
  const hasNoOpenDemands = !loadingDemands && openDemands.length === 0

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#063D2C] tracking-[-0.02em]">
            Nguồn cung phù hợp
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            Đối chiếu tự động các nhu cầu thu mua đang mở của bạn với tin nguồn cung đã kiểm duyệt và còn khả dụng tại Nam Bộ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isLoading}
            onClick={() => void loadMatches(selectedDemandId)}
            icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            className="rounded-xl min-h-[40px]"
          >
            Làm mới
          </Button>
          <Link
            to="/buyer/demands"
            className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold transition-colors"
          >
            <ClipboardList className="w-4 h-4" aria-hidden="true" />
            <span>Quản lý nhu cầu</span>
          </Link>
        </div>
      </div>

      {/* 3 Real KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Nhu cầu đang đối chiếu</div>
            <div className="font-heading text-2xl font-extrabold text-[#063D2C] mt-1 tabular-nums">
              {isLoading && !matchData ? (
                <Skeleton className="h-7 w-14 rounded" />
              ) : (
                (matchData?.evaluated_demands_count ?? 0)
              )}
            </div>
            <div className="text-xs text-[#52645C] mt-0.5 tabular-nums">
              Trên tổng {openDemands.length} nhu cầu đang mở
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Nguồn cung phù hợp</div>
            <div className="font-heading text-2xl font-extrabold text-[#087F5B] mt-1 tabular-nums">
              {isLoading && !matchData ? <Skeleton className="h-7 w-14 rounded" /> : allMatches.length}
            </div>
            <div className="text-xs text-[#52645C] mt-0.5 tabular-nums">
              Quét từ {matchData?.evaluated_supplies_count ?? 0} tin đã duyệt còn khả dụng
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#52645C]">Đáp ứng đầy đủ khối lượng</div>
            <div className="font-heading text-2xl font-extrabold text-[#063D2C] mt-1 tabular-nums">
              {isLoading && !matchData ? <Skeleton className="h-7 w-14 rounded" /> : fullMatchesCount}
            </div>
            <div className="text-xs text-[#52645C] mt-0.5 tabular-nums">
              Đáp ứng một phần: {Math.max(0, allMatches.length - fullMatchesCount)}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#063D2C] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline cursor-pointer self-start sm:self-center shrink-0"
            >
              Ẩn
            </button>
          </div>
        </Alert>
      )}

      {/* Demand Selector & Sort/Filter Toolbar */}
      {!hasNoOpenDemands && (
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <Select
              id="buyer-matches-demand-select"
              label="Chọn nhu cầu thu mua để đối chiếu"
              value={selectedDemandId}
              onChange={(e) => setSelectedDemandId(e.target.value)}
              disabled={loadingDemands}
            >
              <option value="">Tất cả nhu cầu đang mở ({openDemands.length})</option>
              {openDemands.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.title} — {d.crop_name} ({formatKgValue(d.required_quantity_kg)})
                </option>
              ))}
            </Select>

            <Select
              id="buyer-matches-fulfillment-filter"
              label="Mức đáp ứng khối lượng"
              value={fulfillmentFilter}
              onChange={(e) => setFulfillmentFilter(e.target.value as FulfillmentFilter)}
            >
              <option value="ALL">Tất cả mức đáp ứng</option>
              <option value="FULL">Chỉ nguồn đáp ứng đầy đủ</option>
              <option value="PARTIAL">Chỉ nguồn đáp ứng một phần (ghép nguồn)</option>
            </Select>

            <Select
              id="buyer-matches-sort-select"
              label="Sắp xếp kết quả"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MatchSortOption)}
            >
              <option value="score_desc">Điểm phù hợp cao nhất</option>
              <option value="quantity_desc">Khối lượng khả dụng lớn nhất</option>
              <option value="harvest_asc">Thời gian thu hoạch sớm nhất</option>
            </Select>
          </div>

          {/* Selected Demand Context Card */}
          {selectedDemandObj && (
            <div className="rounded-xl bg-[#F5F7F6] border border-[#DFE7E2] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono font-semibold text-[#087F5B] bg-[#E6F3EB] px-2 py-0.5 rounded">
                    {selectedDemandObj.code}
                  </span>
                  <span className="font-heading font-bold text-sm text-[#063D2C]">
                    {selectedDemandObj.title}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52645C]">
                  <span>
                    Nông sản:{' '}
                    <strong className="text-[#063D2C]">
                      {selectedDemandObj.crop_name}
                      {selectedDemandObj.variety ? ` (${selectedDemandObj.variety})` : ''}
                    </strong>
                  </span>
                  <span>
                    Cần thu mua:{' '}
                    <strong className="text-[#087F5B]">
                      {formatKgValue(selectedDemandObj.required_quantity_kg)}
                    </strong>
                  </span>
                  <span>
                    Thời gian:{' '}
                    <strong className="text-[#063D2C]">
                      {formatViDate(selectedDemandObj.needed_from_date)} –{' '}
                      {formatViDate(selectedDemandObj.needed_to_date)}
                    </strong>
                  </span>
                  <span>
                    Khu vực:{' '}
                    <strong className="text-[#063D2C]">
                      {[selectedDemandObj.commune?.name, selectedDemandObj.province?.name]
                        .filter(Boolean)
                        .join(', ') || 'Toàn Nam Bộ'}
                    </strong>
                  </span>
                </div>
              </div>
              <Link
                to="/buyer/demands"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] shrink-0"
              >
                <span>Chỉnh sửa nhu cầu</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <Alert variant="error" title="Không thể đối chiếu nguồn cung">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadMatches(selectedDemandId)}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-4">
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      )}

      {/* Empty State 1: Buyer has NO OPEN demands yet */}
      {!isLoading && !error && hasNoOpenDemands && (
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-10 text-center space-y-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#E6F3EB] text-[#087F5B] flex items-center justify-center mx-auto">
            <Target className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-lg mx-auto">
            <h2 className="font-heading text-lg font-bold text-[#063D2C]">
              Bạn chưa có nhu cầu thu mua đang mở để đối chiếu
            </h2>
            <p className="text-sm text-[#52645C] leading-relaxed">
              Hãy đăng nhu cầu thu mua (loại nông sản, khối lượng, khu vực và khung thời gian) để hệ thống tự động chấm điểm và gợi ý các nguồn cung đã kiểm duyệt phù hợp nhất.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              to="/buyer/demands"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold transition-colors"
            >
              <ClipboardList className="w-4 h-4" aria-hidden="true" />
              <span>Đăng nhu cầu thu mua</span>
            </Link>
            <Link
              to="/buyer/supply"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F5F7F6] text-[#063D2C] border border-[#DFE7E2] text-sm font-semibold transition-colors"
            >
              <Search className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
              <span>Khám phá nguồn cung ngay</span>
            </Link>
          </div>
        </div>
      )}

      {/* Empty State 2: Has open demands but 0 matching supplies */}
      {!isLoading && !error && !hasNoOpenDemands && displayedMatches.length === 0 && (
        <div className="rounded-2xl bg-white border border-[#DFE7E2] p-10 text-center space-y-3">
          <Sprout className="w-10 h-10 text-[#087F5B]/40 mx-auto" aria-hidden="true" />
          <h2 className="font-heading text-base font-bold text-[#063D2C]">
            Chưa tìm thấy tin nguồn cung khớp tiêu chí hiện tại
          </h2>
          <p className="text-sm text-[#52645C] max-w-lg mx-auto">
            {fulfillmentFilter !== 'ALL'
              ? 'Thử chuyển bộ lọc mức đáp ứng sang "Tất cả mức đáp ứng" để xem thêm các nhà vườn phù hợp ghép nguồn.'
              : 'Hiện chưa có tin nguồn cung đã kiểm duyệt còn khả dụng khớp loại nông sản trong nhu cầu này. Bạn có thể chủ động duyệt toàn bộ danh sách nguồn cung.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {fulfillmentFilter !== 'ALL' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setFulfillmentFilter('ALL')}
              >
                Xem tất cả mức đáp ứng
              </Button>
            )}
            <Link
              to="/buyer/supply"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold transition-colors"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Khám phá toàn bộ nguồn cung</span>
            </Link>
          </div>
        </div>
      )}

      {/* Matches List */}
      {!isLoading && !error && displayedMatches.length > 0 && (
        <div className="space-y-4" data-testid="buyer-matches-list">
          {displayedMatches.map((item) => {
            const supply = item.harvest_supply
            const demand = item.buyer_demand
            const saved = isSupplySaved(supply)
            const canPropose = canSubmitProposalForSupply(supply)
            const loc = [supply.location?.commune_name, supply.location?.province_name]
              .filter(Boolean)
              .join(', ')

            return (
              <article
                key={`${demand.id}-${supply.id}`}
                className="rounded-2xl bg-white border border-[#DFE7E2] hover:border-[#087F5B]/60 p-5 space-y-4 transition-colors"
              >
                {/* Top Row: Supply Info + Match Score & Fulfillment Badge */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono font-semibold text-[#063D2C] bg-[#E6F3EB] px-2 py-0.5 rounded">
                        {supply.code}
                      </span>
                      <h2 className="font-heading text-base sm:text-lg font-bold text-[#063D2C]">
                        {[supply.crop_name, supply.variety].filter(Boolean).join(' — ')}
                      </h2>
                      {supply.producer_summary.farming_standard && (
                        <Badge variant="success" size="sm">
                          {supply.producer_summary.farming_standard}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52645C]">
                      <span className="font-medium text-[#172B24]">
                        {supply.producer_summary.farm_name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                        <span>{loc || 'Nam Bộ'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                        <span>
                          Thu hoạch dự kiến:{' '}
                          <strong className="text-[#172B24]">
                            {formatViDate(supply.expected_harvest_date)}
                          </strong>{' '}
                          (±{supply.harvest_window_days} ngày)
                        </span>
                      </span>
                    </div>

                    {!selectedDemandId && (
                      <div className="text-xs text-[#52645C]">
                        Đối chiếu với nhu cầu:{' '}
                        <Link
                          to="/buyer/demands"
                          className="font-semibold text-[#087F5B] hover:underline"
                        >
                          {demand.title} ({demand.code} · cần {formatKgValue(demand.required_quantity_kg)})
                        </Link>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Badge
                      variant={item.fulfillment_tier === 'FULL' ? 'success' : 'info'}
                      size="sm"
                    >
                      {item.fulfillment_label}
                    </Badge>
                    <div className="px-3 py-1 rounded-xl bg-[#063D2C] text-white text-xs font-extrabold tabular-nums">
                      {item.match_score}/100 điểm
                    </div>
                  </div>
                </div>

                {/* Key Metrics + 4-Criteria Score Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                  <div className="lg:col-span-4 rounded-xl bg-[#F5F7F6] border border-[#DFE7E2]/80 p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-medium text-[#52645C]">
                        Khối lượng còn khả dụng
                      </div>
                      <div className="font-heading text-lg font-extrabold text-[#087F5B] tabular-nums mt-0.5">
                        {formatKgValue(supply.available_quantity_kg)}
                      </div>
                      <div className="text-[11px] text-[#52645C] mt-0.5">
                        Giá tham khảo: {supply.reference_price || 'Thỏa thuận'}
                      </div>
                    </div>
                    <Package className="w-5 h-5 text-[#087F5B] shrink-0" aria-hidden="true" />
                  </div>

                  <div className="lg:col-span-8 rounded-xl bg-[#F5F7F6] border border-[#DFE7E2]/80 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="text-[#52645C]">Cây trồng &amp; giống</div>
                      <div className="font-bold text-sm text-[#063D2C] mt-0.5 tabular-nums">
                        {item.score_breakdown.crop} / 40
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52645C]">Địa bàn</div>
                      <div className="font-bold text-sm text-[#063D2C] mt-0.5 tabular-nums">
                        {item.score_breakdown.location} / 20
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52645C]">Thời gian thu hoạch</div>
                      <div className="font-bold text-sm text-[#063D2C] mt-0.5 tabular-nums">
                        {item.score_breakdown.timeline} / 20
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52645C]">Mức đáp ứng lượng</div>
                      <div className="font-bold text-sm text-[#063D2C] mt-0.5 tabular-nums">
                        {item.score_breakdown.quantity} / 20
                      </div>
                    </div>
                  </div>
                </div>

                {/* Match Reasons */}
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-xs text-[#172B24] list-disc pl-4">
                  {item.match_reasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>

                {/* Actions Row */}
                <div className="pt-3 border-t border-[#DFE7E2] flex flex-wrap items-center justify-between gap-2">
                  <Link
                    to="/buyer/demands"
                    className="text-xs font-semibold text-[#52645C] hover:text-[#063D2C]"
                  >
                    Xem nhu cầu {demand.code} →
                  </Link>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setSaveTarget(supply)}
                      icon={
                        saved ? (
                          <BookmarkCheck className="w-3.5 h-3.5 text-[#087F5B]" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {saved ? 'Đã lưu' : 'Lưu nguồn cung'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setDetailSupply(supply)}
                      icon={<Eye className="w-3.5 h-3.5" />}
                    >
                      Chi tiết
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!canPropose}
                      onClick={() => setProposalTarget(supply)}
                      icon={<Send className="w-3.5 h-3.5" />}
                    >
                      {canPropose ? 'Gửi đề nghị thu mua' : 'Tạm hết'}
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Advisory Disclaimer */}
      <div className="rounded-2xl bg-[#E6F3EB]/60 border border-[#CBEAD5] p-4 flex items-start gap-3 text-xs text-[#172B24] leading-relaxed">
        <Info className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          {matchData?.advisory_disclaimer ||
            'Điểm đối chiếu chỉ phản ánh mức độ khớp thông tin giữa nhu cầu thu mua và tin nguồn cung đã kiểm duyệt; không phải xác suất giao dịch thành công hay đơn đặt hàng tự động.'}
        </span>
      </div>

      {/* Shared Supply Detail, Save & Proposal Modals */}
      <BuyerSupplyDetailModal
        isOpen={detailSupply !== null}
        supply={detailSupply}
        loading={false}
        error={null}
        isSaved={detailSupply ? isSupplySaved(detailSupply) : false}
        onClose={() => setDetailSupply(null)}
        onOpenSave={(s) => {
          setDetailSupply(null)
          setSaveTarget(s)
        }}
        onOpenProposal={(s) => {
          setDetailSupply(null)
          setProposalTarget(s)
        }}
      />

      <BuyerSaveSupplyModal
        key={saveTarget?.id ?? 'match-save-none'}
        supply={saveTarget}
        isSaved={saveTarget ? isSupplySaved(saveTarget) : false}
        onClose={() => setSaveTarget(null)}
        onSaved={(listingId, saved, message) => {
          setSavedOverrides((prev) => ({ ...prev, [listingId]: saved }))
          setSaveTarget(null)
          setBanner({ variant: 'success', text: message })
        }}
      />

      <BuyerProposalSubmitModal
        supply={proposalTarget}
        onClose={() => setProposalTarget(null)}
        onSuccess={(msg) => {
          setProposalTarget(null)
          setBanner({ variant: 'success', text: msg })
          void loadMatches(selectedDemandId)
        }}
      />
    </div>
  )
}

export default BuyerMatchesPage
