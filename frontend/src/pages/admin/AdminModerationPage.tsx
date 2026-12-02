import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EyeOff,
  History,
  MapPin,
  Package,
  RotateCcw,
  RotateCw,
  ShoppingBag,
  XCircle,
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
} from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { farmerHarvestListingService } from '../../services/api/farmerHarvestListingService'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
import { formatAdminDateTime, formatAdminModerationAction } from '../../types/adminPortal'
import type {
  ApiBuyerDemand,
  BuyerDemandModerationStatus,
  BuyerDemandStatus,
} from '../../features/farming/types/apiContract'
import type {
  AdminHarvestListing,
  HarvestListingBusinessStatus,
  HarvestListingModerationStatus,
} from '../../types/farmerHarvestListing'

type ModerationQueueTab = 'listings' | 'demands'

const LISTING_MOD_BADGE: Record<
  HarvestListingModerationStatus,
  { label: string; variant: 'warning' | 'success' | 'error' | 'neutral' }
> = {
  PENDING: { label: 'Chờ duyệt', variant: 'warning' },
  APPROVED: { label: 'Đã duyệt', variant: 'success' },
  REJECTED: { label: 'Đã từ chối', variant: 'error' },
  FLAGGED: { label: 'Cần xem lại', variant: 'warning' },
  HIDDEN: { label: 'Tạm ẩn', variant: 'neutral' },
}

const DEMAND_MOD_BADGE: Record<
  BuyerDemandModerationStatus,
  { label: string; variant: 'warning' | 'success' | 'error' | 'neutral' }
> = {
  PENDING: { label: 'Chờ duyệt', variant: 'warning' },
  APPROVED: { label: 'Đã duyệt', variant: 'success' },
  REJECTED: { label: 'Đã từ chối', variant: 'error' },
  HIDDEN: { label: 'Tạm ẩn', variant: 'neutral' },
}

const LISTING_STATUS_LABEL: Record<HarvestListingBusinessStatus, string> = {
  AVAILABLE: 'Đang mở kết nối',
  PARTIALLY_COMMITTED: 'Cam kết một phần',
  FULLY_COMMITTED: 'Đã cam kết đủ',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã hủy',
}

const DEMAND_STATUS_LABEL: Record<BuyerDemandStatus, string> = {
  OPEN: 'Đang mở thu mua',
  CLOSED: 'Đã đóng',
  FULFILLED: 'Đã đủ sản lượng',
  CANCELLED: 'Đã hủy',
}

const FILTER_DISPLAY_LABEL: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  HIDDEN: 'Tạm ẩn',
  FLAGGED: 'Cần xem lại',
  ALL: 'Tất cả trạng thái',
}

export function AdminModerationPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') === 'demands' ? 'demands' : 'listings'
  const [activeTab, setActiveTab] = useState<ModerationQueueTab>(initialTab)

  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)
  const [actingKey, setActingKey] = useState<string | null>(null)

  // ---- Tab 1: Harvest Listings Moderation Queue ----
  const [listingFilter, setListingFilter] = useState<HarvestListingModerationStatus | 'ALL'>(
    'PENDING',
  )
  const [listingPage, setListingPage] = useState(1)
  const [listingMeta, setListingMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [listings, setListings] = useState<AdminHarvestListing[]>([])
  const [loadingListings, setLoadingListings] = useState<boolean>(true)
  const [listingsError, setListingsError] = useState<string | null>(null)
  const [expandedListingHistory, setExpandedListingHistory] = useState<Record<number, boolean>>({})
  const listingSeqRef = useRef(0)

  // ---- Tab 2: Buyer Demands Moderation Queue ----
  const [demandFilter, setDemandFilter] = useState<BuyerDemandModerationStatus | 'ALL'>('PENDING')
  const [demandPage, setDemandPage] = useState(1)
  const [demandMeta, setDemandMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [demands, setDemands] = useState<ApiBuyerDemand[]>([])
  const [loadingDemands, setLoadingDemands] = useState<boolean>(false)
  const [demandsError, setDemandsError] = useState<string | null>(null)
  const [expandedDemandHistory, setExpandedDemandHistory] = useState<Record<number, boolean>>({})
  const demandSeqRef = useRef(0)

  // ---- Shared Reason Modal (Reject / Hide for Listing or Demand) ----
  const [reasonModal, setReasonModal] = useState<{
    targetType: 'listing' | 'demand'
    action: 'reject' | 'hide'
    id: number
    code: string
  } | null>(null)
  const [reasonInput, setReasonInput] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)

  const handleTabChange = (tab: ModerationQueueTab) => {
    setActiveTab(tab)
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

  const fetchListings = useCallback(async () => {
    const seq = ++listingSeqRef.current
    try {
      setLoadingListings(true)
      setListingsError(null)
      const res = await farmerHarvestListingService.adminGetHarvestListings(
        listingFilter,
        listingPage,
      )
      if (seq !== listingSeqRef.current) return
      setListings(res.data || [])
      setListingMeta({
        current_page: res.meta?.current_page ?? listingPage,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
    } catch (err) {
      if (seq !== listingSeqRef.current) return
      setListingsError(
        parseApiValidationError(err, 'Không thể tải hàng đợi kiểm duyệt tin nguồn cung.').message,
      )
    } finally {
      if (seq === listingSeqRef.current) {
        setLoadingListings(false)
      }
    }
  }, [listingFilter, listingPage])

  const fetchDemands = useCallback(async () => {
    const seq = ++demandSeqRef.current
    try {
      setLoadingDemands(true)
      setDemandsError(null)
      const res = await buyerDemandService.adminGetBuyerDemands(demandFilter, demandPage)
      if (seq !== demandSeqRef.current) return
      setDemands(res.data || [])
      setDemandMeta({
        current_page: res.meta?.current_page ?? demandPage,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
    } catch (err) {
      if (seq !== demandSeqRef.current) return
      setDemandsError(
        parseApiValidationError(err, 'Không thể tải hàng đợi kiểm duyệt nhu cầu thu mua.').message,
      )
    } finally {
      if (seq === demandSeqRef.current) {
        setLoadingDemands(false)
      }
    }
  }, [demandFilter, demandPage])

  useEffect(() => {
    if (activeTab === 'listings') {
      void Promise.resolve().then(() => fetchListings())
    }
  }, [activeTab, fetchListings])

  useEffect(() => {
    if (activeTab === 'demands') {
      void Promise.resolve().then(() => fetchDemands())
    }
  }, [activeTab, fetchDemands])

  // ---- Harvest Listing Direct Actions ----
  const handleApproveListing = async (listing: AdminHarvestListing) => {
    const key = `listing-approve-${listing.id}`
    try {
      setActingKey(key)
      const res = await farmerHarvestListingService.adminApproveHarvestListing(listing.id)
      setBanner({ variant: 'success', text: `${res.message} (${listing.code})` })
      await fetchListings()
    } catch (err) {
      setBanner({ variant: 'error', text: parseApiValidationError(err).message })
    } finally {
      setActingKey(null)
    }
  }

  const handleRestoreListing = async (listing: AdminHarvestListing) => {
    const key = `listing-restore-${listing.id}`
    try {
      setActingKey(key)
      const res = await adminPortalService.restoreHarvestListing(listing.id)
      setBanner({ variant: 'success', text: `${res.message} (${listing.code})` })
      await fetchListings()
    } catch (err) {
      setBanner({ variant: 'error', text: parseApiValidationError(err).message })
    } finally {
      setActingKey(null)
    }
  }

  // ---- Buyer Demand Direct Actions ----
  const handleApproveDemand = async (demand: ApiBuyerDemand) => {
    const key = `demand-approve-${demand.id}`
    try {
      setActingKey(key)
      const res = await buyerDemandService.adminApproveBuyerDemand(demand.id)
      setBanner({ variant: 'success', text: `${res.message} (${demand.code})` })
      await fetchDemands()
    } catch (err) {
      setBanner({ variant: 'error', text: parseApiValidationError(err).message })
    } finally {
      setActingKey(null)
    }
  }

  const handleRestoreDemand = async (demand: ApiBuyerDemand) => {
    const key = `demand-restore-${demand.id}`
    try {
      setActingKey(key)
      const res = await adminPortalService.restoreBuyerDemand(demand.id)
      setBanner({ variant: 'success', text: `${res.message} (${demand.code})` })
      await fetchDemands()
    } catch (err) {
      setBanner({ variant: 'error', text: parseApiValidationError(err).message })
    } finally {
      setActingKey(null)
    }
  }

  // ---- Reject / Hide Modal Submit ----
  const openReasonModal = (
    targetType: 'listing' | 'demand',
    action: 'reject' | 'hide',
    id: number,
    code: string,
  ) => {
    setReasonModal({ targetType, action, id, code })
    setReasonInput('')
    setReasonError(null)
  }

  const handleReasonSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!reasonModal) return
    const trimmed = reasonInput.trim()
    if (trimmed.length < 3) {
      setReasonError('Vui lòng nhập lý do rõ ràng (tối thiểu 3 ký tự).')
      return
    }

    const key = `${reasonModal.targetType}-${reasonModal.action}-${reasonModal.id}`
    try {
      setActingKey(key)
      setReasonError(null)
      let message = ''
      if (reasonModal.targetType === 'listing') {
        const res =
          reasonModal.action === 'reject'
            ? await farmerHarvestListingService.adminRejectHarvestListing(reasonModal.id, trimmed)
            : await adminPortalService.hideHarvestListing(reasonModal.id, trimmed)
        message = res.message
        setReasonModal(null)
        setReasonInput('')
        setBanner({ variant: 'success', text: `${message} (${reasonModal.code})` })
        await fetchListings()
      } else {
        const res =
          reasonModal.action === 'reject'
            ? await buyerDemandService.adminRejectBuyerDemand(reasonModal.id, trimmed)
            : await adminPortalService.hideBuyerDemand(reasonModal.id, trimmed)
        message = res.message
        setReasonModal(null)
        setReasonInput('')
        setBanner({ variant: 'success', text: `${message} (${reasonModal.code})` })
        await fetchDemands()
      }
    } catch (err) {
      setReasonError(parseApiValidationError(err).message)
    } finally {
      setActingKey(null)
    }
  }

  const isBusy = actingKey !== null

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-heading text-slate-900">
            Kiểm duyệt nội dung
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Duyệt, từ chối, tạm ẩn hoặc khôi phục tin nguồn cung của nông dân và nhu cầu thu mua của
            thương nhân.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={activeTab === 'listings' ? fetchListings : fetchDemands}
          disabled={activeTab === 'listings' ? loadingListings : loadingDemands}
          icon={
            <RotateCw
              className={`w-3.5 h-3.5 ${
                (activeTab === 'listings' ? loadingListings : loadingDemands) ? 'animate-spin' : ''
              }`}
            />
          }
          className="self-start sm:self-auto"
        >
          Tải lại
        </Button>
      </div>

      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex items-center justify-between text-xs gap-2">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}

      {/* Moderation Queue Tabs */}
      <div
        role="tablist"
        aria-label="Loại hàng đợi kiểm duyệt"
        className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'listings'}
          onClick={() => handleTabChange('listings')}
          className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 shrink-0 ${
            activeTab === 'listings'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Tin nguồn cung</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'demands'}
          onClick={() => handleTabChange('demands')}
          className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 shrink-0 ${
            activeTab === 'demands'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Nhu cầu thu mua</span>
        </button>
      </div>

      {/* TAB 1: HARVEST LISTINGS MODERATION */}
      {activeTab === 'listings' && (
        <div className="space-y-4">
          <Card className="border border-slate-200 bg-white">
            <CardContent className="p-4 max-w-sm">
              <Select
                label="Lọc trạng thái kiểm duyệt"
                value={listingFilter}
                onChange={(e) => {
                  setListingFilter(e.target.value as HarvestListingModerationStatus | 'ALL')
                  setListingPage(1)
                }}
              >
                <option value="PENDING">Chờ duyệt</option>
                <option value="APPROVED">Đã duyệt</option>
                <option value="REJECTED">Đã từ chối</option>
                <option value="HIDDEN">Tạm ẩn</option>
                <option value="FLAGGED">Cần xem lại</option>
                <option value="ALL">Tất cả trạng thái</option>
              </Select>
            </CardContent>
          </Card>

          {listingsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>{listingsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchListings}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingListings ? (
            <div className="space-y-3">
              <Skeleton variant="rectangular" height={120} />
              <Skeleton variant="rectangular" height={120} />
            </div>
          ) : listings.length === 0 && !listingsError ? (
            <div className="rounded-[var(--radius-lg,12px)] border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              Không có tin nguồn cung nào ở mục{' '}
              <strong>{FILTER_DISPLAY_LABEL[listingFilter] ?? 'đã chọn'}</strong>.
            </div>
          ) : (
            <div className="rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
              {listings.map((item) => {
                const modMeta = LISTING_MOD_BADGE[item.moderation_status]
                const historyOpen = Boolean(expandedListingHistory[item.id])
                const canHide =
                  item.moderation_status === 'APPROVED' || item.moderation_status === 'FLAGGED'
                const canRestore = item.moderation_status === 'HIDDEN' && item.status !== 'CANCELLED'
                const canApprove =
                  item.status !== 'CANCELLED' &&
                  item.moderation_status !== 'APPROVED' &&
                  item.moderation_status !== 'HIDDEN'

                return (
                  <div key={item.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono text-slate-500">{item.code}</span>
                          <Badge variant={modMeta.variant} size="sm">
                            {modMeta.label}
                          </Badge>
                          <Badge variant="info" size="sm">
                            {LISTING_STATUS_LABEL[item.status] ?? 'Đang cập nhật'}
                          </Badge>
                          {(item.is_public_map_consented ?? item.public_stats_consent) && (
                            <Badge variant="success" size="sm">
                              Lên bản đồ
                            </Badge>
                          )}
                        </div>

                        <h2 className="font-bold text-base text-slate-900">
                          {item.crop_season
                            ? `${item.crop_season.crop_name} (${item.crop_season.variety}) — ${item.crop_season.season_name}`
                            : `Mùa vụ #${item.crop_season_id}`}
                        </h2>

                        <div className="text-xs text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                          {item.farmer_summary && (
                            <span>
                              <strong>Nông hộ:</strong>{' '}
                              {item.farmer_summary.farm_name || item.farmer_summary.full_name}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <MapPin
                              className="w-3.5 h-3.5 text-[var(--color-brand-primary)] shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {[
                                item.location.production_area_name,
                                item.location.commune_name,
                                item.location.province_name,
                              ]
                                .filter(Boolean)
                                .join(' • ') || 'Chưa cập nhật địa bàn'}
                            </span>
                          </span>
                          {item.location.farming_standard && (
                            <span>
                              <strong>Tiêu chuẩn:</strong> {item.location.farming_standard}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canApprove && (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            loading={actingKey === `listing-approve-${item.id}`}
                            disabled={isBusy}
                            onClick={() => handleApproveListing(item)}
                          >
                            Duyệt công bố
                          </Button>
                        )}
                        {canHide && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<EyeOff className="w-3.5 h-3.5" />}
                            disabled={isBusy}
                            onClick={() => openReasonModal('listing', 'hide', item.id, item.code)}
                          >
                            Tạm ẩn
                          </Button>
                        )}
                        {canRestore && (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<RotateCcw className="w-3.5 h-3.5" />}
                            loading={actingKey === `listing-restore-${item.id}`}
                            disabled={isBusy}
                            onClick={() => handleRestoreListing(item)}
                          >
                            Khôi phục
                          </Button>
                        )}
                        {(item.moderation_status === 'PENDING' ||
                          item.moderation_status === 'FLAGGED') && (
                          <Button
                            variant="destructive"
                            size="sm"
                            icon={<XCircle className="w-3.5 h-3.5" />}
                            disabled={isBusy}
                            onClick={() => openReasonModal('listing', 'reject', item.id, item.code)}
                          >
                            Từ chối
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50/80 rounded-[var(--radius-md,8px)] border border-slate-200/70 p-3.5">
                      <div>
                        <span className="text-xs text-slate-500 block">Sản lượng đăng bán</span>
                        <strong className="font-heading text-base font-bold text-slate-900 tabular-nums mt-0.5 block">
                          {formatKgValue(item.expected_quantity_kg)}
                        </strong>
                        {item.crop_season?.expected_yield_kg && (
                          <span className="block text-xs text-slate-500 mt-0.5 tabular-nums">
                            Cả vụ ước tính: {formatKgValue(item.crop_season.expected_yield_kg)}
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="text-xs text-slate-500 block">Dự kiến thu hoạch</span>
                        <strong className="font-heading text-base font-bold text-slate-900 tabular-nums mt-0.5 block">
                          {item.expected_harvest_date ? formatViDate(item.expected_harvest_date) : '—'}
                        </strong>
                        <span className="block text-xs text-slate-500 mt-0.5">
                          Dao động ± {item.harvest_window_days} ngày
                        </span>
                      </div>

                      <div>
                        <span className="text-xs text-slate-500 block">Quy cách &amp; giá</span>
                        <strong className="text-sm font-semibold text-slate-900 block truncate mt-0.5">
                          {item.packaging_spec}
                        </strong>
                        {item.reference_price && (
                          <span className="block text-xs text-slate-600 mt-0.5">
                            {item.reference_price}
                          </span>
                        )}
                      </div>
                    </div>

                    {item.moderation_note && (
                      <p className="text-xs text-slate-600">
                        <strong>Ghi chú duyệt:</strong> {item.moderation_note}
                      </p>
                    )}

                    {item.moderation_history.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedListingHistory((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[var(--color-brand-primary)] cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Lịch sử kiểm duyệt ({item.moderation_history.length})</span>
                          {historyOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                        {historyOpen && (
                          <ul className="mt-2 pl-4 border-l-2 border-slate-200 space-y-1.5 text-xs text-slate-600">
                            {item.moderation_history.map((log) => (
                              <li key={log.id}>
                                <strong className="text-slate-800">
                                  {formatAdminModerationAction(log.action, 'HARVEST_LISTING')}
                                </strong>
                                {log.admin_name ? ` (${log.admin_name})` : ''}
                                {log.created_at ? ` • ${formatAdminDateTime(log.created_at)}` : ''}:{' '}
                                {log.reason}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {listingMeta.last_page > 1 && (
            <div className="flex items-center justify-between px-4 py-3 rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white text-xs text-slate-600">
              <span>
                Trang {listingMeta.current_page} / {listingMeta.last_page} (Tổng {listingMeta.total} tin)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={listingPage <= 1 || loadingListings}
                  onClick={() => setListingPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={listingPage >= listingMeta.last_page || loadingListings}
                  onClick={() => setListingPage((p) => Math.min(listingMeta.last_page, p + 1))}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BUYER DEMANDS MODERATION */}
      {activeTab === 'demands' && (
        <div className="space-y-4">
          <Card className="border border-slate-200 bg-white">
            <CardContent className="p-4 max-w-sm">
              <Select
                label="Lọc trạng thái kiểm duyệt"
                value={demandFilter}
                onChange={(e) => {
                  setDemandFilter(e.target.value as BuyerDemandModerationStatus | 'ALL')
                  setDemandPage(1)
                }}
              >
                <option value="PENDING">Chờ duyệt</option>
                <option value="APPROVED">Đã duyệt</option>
                <option value="REJECTED">Đã từ chối</option>
                <option value="HIDDEN">Tạm ẩn</option>
                <option value="ALL">Tất cả trạng thái</option>
              </Select>
            </CardContent>
          </Card>

          {demandsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>{demandsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchDemands}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingDemands ? (
            <div className="space-y-3">
              <Skeleton variant="rectangular" height={110} />
              <Skeleton variant="rectangular" height={110} />
            </div>
          ) : demands.length === 0 && !demandsError ? (
            <div className="rounded-[var(--radius-lg,12px)] border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              Không có nhu cầu thu mua nào ở mục{' '}
              <strong>{FILTER_DISPLAY_LABEL[demandFilter] ?? 'đã chọn'}</strong>.
            </div>
          ) : (
            <div className="space-y-3">
              {demands.map((d) => {
                const modMeta = DEMAND_MOD_BADGE[d.moderation_status]
                const history = d.moderation_history ?? []
                const historyOpen = Boolean(expandedDemandHistory[d.id])
                const canApprove =
                  d.status !== 'CANCELLED' &&
                  d.moderation_status !== 'APPROVED' &&
                  d.moderation_status !== 'HIDDEN'
                const canHide = d.moderation_status === 'APPROVED'
                const canRestore = d.moderation_status === 'HIDDEN' && d.status !== 'CANCELLED'

                return (
                  <Card key={d.id} className="border border-slate-200 bg-white">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono text-slate-500">{d.code}</span>
                            <Badge variant={modMeta.variant} size="sm">
                              {modMeta.label}
                            </Badge>
                            <Badge variant="info" size="sm">
                              {DEMAND_STATUS_LABEL[d.status] ?? 'Đang cập nhật'}
                            </Badge>
                          </div>
                          <h2 className="font-bold text-base text-slate-900">{d.title}</h2>
                          <div className="text-xs text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                            <span>
                              <strong>Đơn vị thu mua:</strong> {d.buyer_organization.display_name}
                            </span>
                            <span>
                              <strong>Nông sản:</strong> {d.crop_name} (
                              {formatKgValue(d.required_quantity_kg)})
                            </span>
                            <span>
                              <strong>Thời gian cần:</strong> {formatViDate(d.needed_from_date)} –{' '}
                              {formatViDate(d.needed_to_date)}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {canApprove && (
                            <Button
                              variant="primary"
                              size="sm"
                              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                              loading={actingKey === `demand-approve-${d.id}`}
                              disabled={isBusy}
                              onClick={() => handleApproveDemand(d)}
                            >
                              Duyệt công bố
                            </Button>
                          )}
                          {canHide && (
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={<EyeOff className="w-3.5 h-3.5" />}
                              disabled={isBusy}
                              onClick={() => openReasonModal('demand', 'hide', d.id, d.code)}
                            >
                              Tạm ẩn
                            </Button>
                          )}
                          {canRestore && (
                            <Button
                              variant="primary"
                              size="sm"
                              icon={<RotateCcw className="w-3.5 h-3.5" />}
                              loading={actingKey === `demand-restore-${d.id}`}
                              disabled={isBusy}
                              onClick={() => handleRestoreDemand(d)}
                            >
                              Khôi phục
                            </Button>
                          )}
                          {d.moderation_status !== 'REJECTED' && (
                            <Button
                              variant="destructive"
                              size="sm"
                              icon={<XCircle className="w-3.5 h-3.5" />}
                              disabled={isBusy}
                              onClick={() => openReasonModal('demand', 'reject', d.id, d.code)}
                            >
                              Từ chối
                            </Button>
                          )}
                        </div>
                      </div>

                      {d.moderation_note && (
                        <p className="text-xs text-slate-600">
                          <strong>Ghi chú kiểm duyệt gần nhất:</strong> {d.moderation_note}
                        </p>
                      )}

                      {history.length > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDemandHistory((prev) => ({
                                ...prev,
                                [d.id]: !prev[d.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[var(--color-brand-primary)] cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lịch sử kiểm duyệt ({history.length})</span>
                            {historyOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                          {historyOpen && (
                            <ul className="mt-2 pl-4 border-l-2 border-slate-200 space-y-1.5 text-xs text-slate-600">
                              {history.map((log) => (
                                <li key={log.id}>
                                  <strong className="text-slate-800">
                                    {formatAdminModerationAction(log.action, 'BUYER_DEMAND')}
                                  </strong>
                                  {log.admin_name ? ` (${log.admin_name})` : ''}
                                  {log.created_at
                                    ? ` • ${formatAdminDateTime(log.created_at)}`
                                    : ''}
                                  : {log.reason}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}

          {demandMeta.last_page > 1 && (
            <div className="flex items-center justify-between px-4 py-3 rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white text-xs text-slate-600">
              <span>
                Trang {demandMeta.current_page} / {demandMeta.last_page} (Tổng {demandMeta.total} nhu cầu)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={demandPage <= 1 || loadingDemands}
                  onClick={() => setDemandPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={demandPage >= demandMeta.last_page || loadingDemands}
                  onClick={() => setDemandPage((p) => Math.min(demandMeta.last_page, p + 1))}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Shared Reject / Hide Modal */}
      <Modal
        isOpen={reasonModal !== null}
        onClose={() => !isBusy && setReasonModal(null)}
        title={
          reasonModal
            ? `${reasonModal.action === 'reject' ? 'Từ chối' : 'Tạm ẩn'} ${
                reasonModal.targetType === 'listing' ? 'tin nguồn cung' : 'nhu cầu thu mua'
              } ${reasonModal.code}`
            : undefined
        }
        size="md"
      >
        {reasonModal && (
          <form onSubmit={handleReasonSubmit} className="space-y-4">
            {reasonModal.action === 'hide' && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-[var(--radius-md,8px)] p-3">
                Tạm ẩn sẽ ngừng hiển thị tin khỏi danh sách công bố nhưng vẫn giữ nguyên trạng thái
                nghiệp vụ và các thỏa thuận hiện có.
              </p>
            )}

            {reasonError && (
              <Alert variant="error">
                <span className="text-xs">{reasonError}</span>
              </Alert>
            )}

            <Input
              label={reasonModal.action === 'reject' ? 'Lý do từ chối' : 'Lý do tạm ẩn'}
              required
              placeholder={
                reasonModal.action === 'reject'
                  ? 'Nhập lý do rõ ràng để người đăng chỉnh sửa và gửi duyệt lại...'
                  : 'Nhập lý do tạm ẩn nội dung để lưu lịch sử kiểm duyệt...'
              }
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              disabled={isBusy}
            />

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => setReasonModal(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant={reasonModal.action === 'reject' ? 'destructive' : 'primary'}
                size="sm"
                loading={
                  actingKey === `${reasonModal.targetType}-${reasonModal.action}-${reasonModal.id}`
                }
                disabled={isBusy}
              >
                {reasonModal.action === 'reject' ? 'Xác nhận từ chối' : 'Xác nhận tạm ẩn'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

export default AdminModerationPage
