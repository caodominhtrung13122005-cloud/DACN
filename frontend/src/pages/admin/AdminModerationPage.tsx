import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  MapPin,
  RotateCcw,
  RotateCw,
  Search,
  XCircle,
} from 'lucide-react'
import { Alert, Button, Modal, Skeleton, Textarea } from '../../components/ui'
import { adminPortalService } from '../../services/api/adminPortalService'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { farmerHarvestListingService } from '../../services/api/farmerHarvestListingService'
import { clearPublicMapCache } from '../../services/api/publicMapService'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'
import { formatViDate } from '../../features/farming/constants/farmerLabels'
import {
  parseDemandModerationFilter,
  parseListingModerationFilter,
} from '../../features/admin/moderationFilterHelpers'
import {
  BUYER_TYPE_LABELS,
  formatAdminDateTime,
  formatAdminModerationAction,
  type AdminDashboardData,
} from '../../types/adminPortal'
import type {
  ApiBuyerDemand,
  BuyerDemandModerationStatus,
  BuyerDemandPickupMethod,
  BuyerDemandStatus,
} from '../../features/farming/types/apiContract'
import type {
  AdminHarvestListing,
  HarvestListingBusinessStatus,
  HarvestListingModerationStatus,
} from '../../types/farmerHarvestListing'

const LISTING_FILTER_OPTIONS: Array<{
  value: HarvestListingModerationStatus | 'ALL'
  label: string
}> = [
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'HIDDEN', label: 'Tạm ẩn' },
  { value: 'FLAGGED', label: 'Cần xem lại' },
  { value: 'ALL', label: 'Tất cả' },
]

const DEMAND_FILTER_OPTIONS: Array<{
  value: BuyerDemandModerationStatus | 'ALL'
  label: string
}> = [
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'HIDDEN', label: 'Tạm ẩn' },
  { value: 'ALL', label: 'Tất cả' },
]

const LISTING_MOD_LABEL: Record<HarvestListingModerationStatus, { label: string; color: string }> =
  {
    PENDING: { label: 'Chờ duyệt', color: 'text-[#A36509]' },
    APPROVED: { label: 'Đã duyệt', color: 'text-[#087F5B]' },
    REJECTED: { label: 'Đã từ chối', color: 'text-[#A52D30]' },
    FLAGGED: { label: 'Cần xem lại', color: 'text-[#A36509]' },
    HIDDEN: { label: 'Tạm ẩn', color: 'text-[#52645C]' },
  }

const DEMAND_MOD_LABEL: Record<BuyerDemandModerationStatus, { label: string; color: string }> = {
  PENDING: { label: 'Chờ duyệt', color: 'text-[#A36509]' },
  APPROVED: { label: 'Đã duyệt', color: 'text-[#087F5B]' },
  REJECTED: { label: 'Đã từ chối', color: 'text-[#A52D30]' },
  HIDDEN: { label: 'Tạm ẩn', color: 'text-[#52645C]' },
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

const PICKUP_METHOD_LABEL: Record<BuyerDemandPickupMethod, string> = {
  AT_FARM: 'Thu mua tại vườn',
  AT_COLLECTION_POINT: 'Giao tại điểm tập kết',
  NEGOTIABLE: 'Thỏa thuận địa điểm',
}

const FILTER_DISPLAY_LABEL: Record<string, string> = {
  PENDING: 'chờ duyệt',
  APPROVED: 'đã duyệt',
  REJECTED: 'đã từ chối',
  HIDDEN: 'tạm ẩn',
  FLAGGED: 'cần xem lại',
  ALL: 'tất cả trạng thái',
}

function isPureNumericPrice(value: string | null | undefined): boolean {
  if (!value) return false
  return /^\d+([.,]\d+)?$/.test(value.trim())
}

function renderReferencePrice(price: string | null | undefined, emptyLabel = 'Thỏa thuận') {
  if (!price || !price.trim()) {
    return <span className="text-[#52645C]">{emptyLabel}</span>
  }
  return (
    <>
      <span>{price}</span>
      {isPureNumericPrice(price) && (
        <span className="text-[#A36509] font-medium ml-1 text-[12px]">(chưa ghi đơn vị)</span>
      )}
    </>
  )
}

export function AdminModerationPage() {
  const [searchParams] = useSearchParams()
  // Always derived directly from URL so Sidebar & Notification deep-links switch queues immediately
  const activeTab = searchParams.get('tab') === 'demands' ? 'demands' : 'listings'
  const urlStatusParam = searchParams.get('status')

  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)
  const [actingKey, setActingKey] = useState<string | null>(null)
  const [modSummary, setModSummary] = useState<AdminDashboardData['moderation'] | null>(null)

  // ---- Listings Queue ----
  const [listingFilter, setListingFilter] = useState<HarvestListingModerationStatus | 'ALL'>(() =>
    activeTab === 'listings' ? parseListingModerationFilter(urlStatusParam) : 'PENDING',
  )
  const [listingPage, setListingPage] = useState(1)
  const [listingMeta, setListingMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [listings, setListings] = useState<AdminHarvestListing[]>([])
  const [loadingListings, setLoadingListings] = useState<boolean>(true)
  const [listingsError, setListingsError] = useState<string | null>(null)
  const [expandedListingHistory, setExpandedListingHistory] = useState<Record<number, boolean>>({})
  const [expandedListingSpec, setExpandedListingSpec] = useState<Record<number, boolean>>({})
  const listingSeqRef = useRef(0)

  // ---- Demands Queue ----
  const [demandFilter, setDemandFilter] = useState<BuyerDemandModerationStatus | 'ALL'>(() =>
    activeTab === 'demands' ? parseDemandModerationFilter(urlStatusParam) : 'PENDING',
  )
  const [demandPage, setDemandPage] = useState(1)
  const [demandMeta, setDemandMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [demands, setDemands] = useState<ApiBuyerDemand[]>([])
  const [loadingDemands, setLoadingDemands] = useState<boolean>(false)
  const [demandsError, setDemandsError] = useState<string | null>(null)
  const [expandedDemandHistory, setExpandedDemandHistory] = useState<Record<number, boolean>>({})
  const demandSeqRef = useRef(0)

  // ---- Full-DB Server-Side Search (combined with moderation_status & pagination) ----
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const prevTabRef = useRef(activeTab)
  const prevUrlFilterKeyRef = useRef(`${activeTab}:${urlStatusParam ?? ''}`)

  // ---- Modal 5: Listing & Demand Detail Modals ----
  const [detailListing, setDetailListing] = useState<AdminHarvestListing | null>(null)
  const [detailDemand, setDetailDemand] = useState<ApiBuyerDemand | null>(null)

  // ---- Lightweight confirmation modal before publishing/restoring publicly ----
  const [publishConfirm, setPublishConfirm] = useState<
    | { targetType: 'listing'; action: 'approve' | 'restore'; item: AdminHarvestListing; title: string }
    | { targetType: 'demand'; action: 'approve' | 'restore'; item: ApiBuyerDemand; title: string }
    | null
  >(null)

  // ---- Modal 4: Shared Reject / Hide Modal (Figma 11:490) ----
  const [reasonModal, setReasonModal] = useState<{
    targetType: 'listing' | 'demand'
    action: 'reject' | 'hide'
    id: number
    code: string
    title: string
    isCancelled?: boolean
  } | null>(null)
  const [reasonInput, setReasonInput] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)

  const fetchSummary = useCallback(async () => {
    try {
      const dash = await adminPortalService.getDashboard()
      setModSummary(dash.moderation)
    } catch {
      // Non-blocking KPI fetch
    }
  }, [])

  const fetchListings = useCallback(async () => {
    const seq = ++listingSeqRef.current
    try {
      setLoadingListings(true)
      setListingsError(null)
      const res = await farmerHarvestListingService.adminGetHarvestListings(
        listingFilter,
        listingPage,
        appliedSearch,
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
  }, [listingFilter, listingPage, appliedSearch])

  const fetchDemands = useCallback(async () => {
    const seq = ++demandSeqRef.current
    try {
      setLoadingDemands(true)
      setDemandsError(null)
      const res = await buyerDemandService.adminGetBuyerDemands(
        demandFilter,
        demandPage,
        appliedSearch,
      )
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
  }, [demandFilter, demandPage, appliedSearch])

  useEffect(() => {
    const nextUrlFilterKey = `${activeTab}:${urlStatusParam ?? ''}`
    if (prevUrlFilterKeyRef.current !== nextUrlFilterKey) {
      prevUrlFilterKeyRef.current = nextUrlFilterKey
      if (urlStatusParam) {
        void Promise.resolve().then(() => {
          if (activeTab === 'listings') {
            setListingFilter(parseListingModerationFilter(urlStatusParam))
            setListingPage(1)
          } else {
            setDemandFilter(parseDemandModerationFilter(urlStatusParam))
            setDemandPage(1)
          }
        })
      }
    }
  }, [activeTab, urlStatusParam])

  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab
      void Promise.resolve().then(() => {
        setSearchInput('')
        setAppliedSearch('')
        setListingPage(1)
        setDemandPage(1)
      })
    }
  }, [activeTab])

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    const next = searchInput.trim()
    setAppliedSearch(next)
    if (activeTab === 'listings') setListingPage(1)
    else setDemandPage(1)
  }

  const handleClearSearch = () => {
    setSearchInput('')
    setAppliedSearch('')
    if (activeTab === 'listings') setListingPage(1)
    else setDemandPage(1)
  }

  useEffect(() => {
    void Promise.resolve().then(() => fetchSummary())
  }, [fetchSummary])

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

  const handleRefresh = () => {
    void fetchSummary()
    if (activeTab === 'listings') void fetchListings()
    else void fetchDemands()
  }

  // ---- Harvest Listing Direct Actions ----
  const handleApproveListing = async (listing: AdminHarvestListing) => {
    const key = `listing-approve-${listing.id}`
    try {
      setActingKey(key)
      const res = await farmerHarvestListingService.adminApproveHarvestListing(listing.id)
      clearPublicMapCache()
      setBanner({ variant: 'success', text: `${res.message} (${listing.code})` })
      await Promise.all([fetchListings(), fetchSummary()])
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
      clearPublicMapCache()
      setBanner({ variant: 'success', text: `${res.message} (${listing.code})` })
      await Promise.all([fetchListings(), fetchSummary()])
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
      setDetailDemand(null)
      await Promise.all([fetchDemands(), fetchSummary()])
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
      setDetailDemand(null)
      await Promise.all([fetchDemands(), fetchSummary()])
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
    title: string,
    isCancelled?: boolean,
  ) => {
    setReasonModal({ targetType, action, id, code, title, isCancelled })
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
        clearPublicMapCache()
        setReasonModal(null)
        setReasonInput('')
        setBanner({ variant: 'success', text: `${message} (${reasonModal.code})` })
        await Promise.all([fetchListings(), fetchSummary()])
      } else {
        const res =
          reasonModal.action === 'reject'
            ? await buyerDemandService.adminRejectBuyerDemand(reasonModal.id, trimmed)
            : await adminPortalService.hideBuyerDemand(reasonModal.id, trimmed)
        message = res.message
        clearPublicMapCache()
        setReasonModal(null)
        setDetailDemand(null)
        setReasonInput('')
        setBanner({ variant: 'success', text: `${message} (${reasonModal.code})` })
        await Promise.all([fetchDemands(), fetchSummary()])
      }
    } catch (err) {
      setReasonError(parseApiValidationError(err).message)
    } finally {
      setActingKey(null)
    }
  }

  const isBusy = actingKey !== null
  const activeLoading = activeTab === 'listings' ? loadingListings : loadingDemands

  const filteredListings = listings
  const filteredDemands = demands

  const currentTabFilter = activeTab === 'listings' ? listingFilter : demandFilter

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-[28px] sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
          {activeTab === 'listings' ? 'Tin nguồn cung' : 'Nhu cầu thu mua'}
        </h1>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={activeLoading}
          className="self-start sm:self-auto h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] hover:border-[#087F5B]/40 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RotateCw
            className={`w-4 h-4 ${activeLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Làm mới</span>
        </button>
      </div>

      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex items-center justify-between text-[13.5px] gap-2">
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

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[920px]">
        <button
          type="button"
          onClick={() => {
            if (activeTab === 'listings') {
              setListingFilter('PENDING')
              setListingPage(1)
            } else {
              setDemandFilter('PENDING')
              setDemandPage(1)
            }
          }}
          className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
            currentTabFilter === 'PENDING'
              ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
              : 'border-[#E1E7E3] hover:border-[#087F5B]/50'
          }`}
        >
          <span className="text-[15px] font-medium text-[#52645C]">Chờ duyệt</span>
          <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
            {modSummary
              ? activeTab === 'listings'
                ? modSummary.pending_listings
                : modSummary.pending_demands
              : '—'}
          </div>
          <span className="text-[13px] text-[#52645C]">Cần kiểm tra trạng thái</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (activeTab === 'listings') {
              setListingFilter('APPROVED')
              setListingPage(1)
            } else {
              setDemandFilter('APPROVED')
              setDemandPage(1)
            }
          }}
          className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
            currentTabFilter === 'APPROVED'
              ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
              : 'border-[#E1E7E3] hover:border-[#087F5B]/50'
          }`}
        >
          <span className="text-[15px] font-medium text-[#52645C]">Đã công bố</span>
          <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
            {modSummary
              ? activeTab === 'listings'
                ? modSummary.approved_listings
                : modSummary.approved_demands
              : '—'}
          </div>
          <span className="text-[13px] text-[#52645C]">Đang hiển thị công khai</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (activeTab === 'listings') {
              setListingFilter('HIDDEN')
              setListingPage(1)
            } else {
              setDemandFilter('HIDDEN')
              setDemandPage(1)
            }
          }}
          className={`text-left flex flex-col justify-between rounded-[12px] bg-white border p-5 min-h-[136px] transition-colors cursor-pointer ${
            currentTabFilter === 'HIDDEN'
              ? 'border-[#087F5B] ring-1 ring-[#087F5B]/15'
              : 'border-[#E1E7E3] hover:border-[#087F5B]/50'
          }`}
        >
          <span className="text-[15px] font-medium text-[#52645C]">Tạm ẩn</span>
          <div className="font-heading text-[38px] font-bold text-[#063D2C] tabular-nums leading-none my-2">
            {modSummary
              ? activeTab === 'listings'
                ? modSummary.hidden_listings
                : modSummary.hidden_demands
              : '—'}
          </div>
          <span className="text-[13px] text-[#52645C]">Đang tạm ẩn khỏi danh sách</span>
        </button>
      </div>

      {/* Full-DB Server-Side Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col sm:flex-row sm:items-center gap-2.5"
      >
        <div className="relative flex-1 max-w-[520px]">
          <Search
            className="w-4 h-4 text-[#52645C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={
              activeTab === 'listings'
                ? 'Tìm toàn hệ thống theo mã tin, cây trồng, nhà vườn, địa bàn...'
                : 'Tìm toàn hệ thống theo mã nhu cầu, tiêu đề, cây trồng, thương nhân...'
            }
            aria-label="Tìm kiếm kiểm duyệt toàn hệ thống"
            data-testid="admin-moderation-search-input"
            className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-white border border-[#DFE7E2] text-[13.5px] text-[#172B24] placeholder:text-[#52645C] focus:outline-none focus:border-[#087F5B]"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="submit"
            data-testid="admin-moderation-search-btn"
            className="h-10 px-4 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            Tìm kiếm
          </button>
          {(appliedSearch || searchInput.trim()) && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="h-10 px-3.5 rounded-xl bg-white border border-[#DFE7E2] text-[13px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] cursor-pointer"
            >
              Xóa tìm kiếm
            </button>
          )}
        </div>
      </form>

      {/* ================================================================== */}
      {/* VIEW 1: HARVEST LISTINGS MODERATION (Figma 04 · 7:167)             */}
      {/* ================================================================== */}
      {activeTab === 'listings' && (
        <div className="space-y-4">
          {/* Underline Status Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFE7E2]">
            <div
              role="tablist"
              aria-label="Lọc trạng thái kiểm duyệt tin nguồn cung"
              className="flex items-center gap-6 overflow-x-auto"
            >
              {LISTING_FILTER_OPTIONS.map((opt) => {
                const active = listingFilter === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setListingFilter(opt.value)
                      setListingPage(1)
                    }}
                    className={`relative pb-3 text-[14px] whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'font-semibold text-[#063D2C]'
                        : 'font-normal text-[#52645C] hover:text-[#063D2C]'
                    }`}
                  >
                    {opt.label}
                    {active && (
                      <span className="absolute left-0 right-0 bottom-0 h-[3px] rounded-[2px] bg-[#087F5B]" />
                    )}
                  </button>
                )
              })}
            </div>

            {!loadingListings && !listingsError && (
              <span className="text-[13px] text-[#52645C] pb-3 tabular-nums">
                {listingMeta.total} tin phù hợp
              </span>
            )}
          </div>

          {listingsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-[13.5px]">
                <span>{listingsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchListings}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingListings ? (
            <div className="space-y-4">
              <Skeleton variant="rectangular" height={150} />
              <Skeleton variant="rectangular" height={150} />
            </div>
          ) : filteredListings.length === 0 && !listingsError ? (
            <div className="rounded-[12px] border border-[#DFE7E2] bg-white py-12 px-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-[12px] bg-[#E6F3EB] text-[#087F5B] font-bold text-[22px] inline-flex items-center justify-center">
                0
              </div>
              <h2 className="text-[20px] font-semibold text-[#172B24]">
                {appliedSearch
                  ? 'Không tìm thấy tin nguồn cung phù hợp'
                  : `Không có tin nguồn cung ${FILTER_DISPLAY_LABEL[listingFilter] ?? ''}`}
              </h2>
              <p className="text-[14px] text-[#52645C]">
                {appliedSearch
                  ? 'Thử xóa từ khóa tìm kiếm hoặc chuyển sang tab trạng thái khác.'
                  : 'Các tin nguồn cung mới sẽ xuất hiện tại đây khi nông dân gửi duyệt.'}
              </p>
              <div className="pt-1 flex justify-center gap-2">
                {appliedSearch ? (
                  <Button size="sm" variant="secondary" onClick={handleClearSearch}>
                    Xóa tìm kiếm
                  </Button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="h-[42px] px-5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] cursor-pointer"
                  >
                    Làm mới
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredListings.map((item) => {
                const modMeta = LISTING_MOD_LABEL[item.moderation_status]
                const historyOpen = Boolean(expandedListingHistory[item.id])
                const specOpen = Boolean(expandedListingSpec[item.id])
                const isLongSpec = (item.packaging_spec?.length ?? 0) > 100
                const committedKg = Number(item.committed_quantity_kg || 0)
                const reservedKg = Number(item.reserved_quantity_kg || 0)
                const hasHeldQty = committedKg > 0 || reservedKg > 0

                const listingTitle = item.crop_season
                  ? `${item.crop_season.crop_name}${item.crop_season.variety ? ` (${item.crop_season.variety})` : ''} — ${item.crop_season.season_name}`
                  : `Mùa vụ #${item.crop_season_id}`

                const canHide =
                  item.moderation_status === 'APPROVED' || item.moderation_status === 'FLAGGED'
                const canRestore =
                  item.moderation_status === 'HIDDEN' && item.status !== 'CANCELLED'
                const canApprove =
                  item.status !== 'CANCELLED' &&
                  item.moderation_status !== 'APPROVED' &&
                  item.moderation_status !== 'HIDDEN'
                const canReject =
                  item.moderation_status === 'PENDING' || item.moderation_status === 'FLAGGED'

                return (
                  <article
                    key={item.id}
                    className="rounded-[12px] border border-[#DFE7E2] bg-white p-5 space-y-4"
                  >
                    {/* Header Row: Title, Status, Actions */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
                          <span className="font-mono font-medium text-[#52645C]">{item.code}</span>
                          <span className="text-[#DFE7E2]">·</span>
                          <span className={`font-semibold ${modMeta.color}`}>{modMeta.label}</span>
                          <span className="text-[#DFE7E2]">·</span>
                          <span
                            className={`font-medium ${
                              item.status === 'CANCELLED' ? 'text-[#A52D30]' : 'text-[#52645C]'
                            }`}
                          >
                            {LISTING_STATUS_LABEL[item.status] ?? item.status}
                          </span>
                          {(item.is_public_map_consented ?? item.public_stats_consent) && (
                            <>
                              <span className="text-[#DFE7E2]">·</span>
                              <span className="font-medium text-[#087F5B]">Đồng ý lên bản đồ</span>
                            </>
                          )}
                          {item.created_at && (
                            <>
                              <span className="text-[#DFE7E2]">·</span>
                              <span className="text-[#52645C] tabular-nums">
                                {formatAdminDateTime(item.created_at)}
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className="font-heading font-semibold text-[20px] text-[#063D2C] leading-snug">
                          {listingTitle}
                        </h2>

                        {item.status === 'CANCELLED' && (
                          <p className="text-[14px] font-medium text-[#A52D30]">
                            Đã hủy · Không thể duyệt công bố
                          </p>
                        )}

                        <div className="text-[13.5px] text-[#52645C] flex flex-wrap items-center gap-x-4 gap-y-1">
                          {item.farmer_summary && (
                            <span>
                              Nông hộ:{' '}
                              <strong className="font-medium text-[#172B24]">
                                {item.farmer_summary.farm_name || item.farmer_summary.full_name}
                              </strong>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <MapPin
                              className="w-3.5 h-3.5 text-[#087F5B] shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {[
                                item.location.production_area_name,
                                item.location.commune_name,
                                item.location.province_name,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Chưa cập nhật địa bàn'}
                            </span>
                          </span>
                          {item.location.farming_standard && (
                            <span>Tiêu chuẩn: {item.location.farming_standard}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Eye className="w-4 h-4" />}
                          onClick={() => setDetailListing(item)}
                        >
                          Chi tiết
                        </Button>
                        {item.moderation_status === 'APPROVED' && (
                          <Link
                            to={
                              item.is_public_map_consented ?? item.public_stats_consent
                                ? '/map'
                                : '/output-support'
                            }
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-xs font-semibold text-[#087F5B]"
                          >
                            <span>Xem công khai</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </Link>
                        )}
                        {canApprove && (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<CheckCircle2 className="w-4 h-4" />}
                            loading={actingKey === `listing-approve-${item.id}`}
                            disabled={isBusy}
                            onClick={() =>
                              setPublishConfirm({
                                targetType: 'listing',
                                action: 'approve',
                                item,
                                title: listingTitle,
                              })
                            }
                          >
                            Duyệt công bố
                          </Button>
                        )}
                        {canHide && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<EyeOff className="w-4 h-4" />}
                            disabled={isBusy}
                            onClick={() =>
                              openReasonModal(
                                'listing',
                                'hide',
                                item.id,
                                item.code,
                                listingTitle,
                                item.status === 'CANCELLED',
                              )
                            }
                          >
                            Tạm ẩn
                          </Button>
                        )}
                        {canRestore && (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<RotateCcw className="w-4 h-4" />}
                            loading={actingKey === `listing-restore-${item.id}`}
                            disabled={isBusy}
                            onClick={() =>
                              setPublishConfirm({
                                targetType: 'listing',
                                action: 'restore',
                                item,
                                title: listingTitle,
                              })
                            }
                          >
                            Khôi phục
                          </Button>
                        )}
                        {canReject && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<XCircle className="w-4 h-4 text-[#A52D30]" />}
                            disabled={isBusy}
                            onClick={() =>
                              openReasonModal(
                                'listing',
                                'reject',
                                item.id,
                                item.code,
                                listingTitle,
                                item.status === 'CANCELLED',
                              )
                            }
                          >
                            Từ chối
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* 3-Column Metrics Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#DFE7E2]/80">
                      <div>
                        <span className="text-[13px] text-[#52645C] block">Sản lượng đăng ký</span>
                        <strong className="text-[18px] font-semibold text-[#172B24] tabular-nums mt-0.5 block">
                          {formatKgValue(item.expected_quantity_kg)}
                        </strong>
                        {item.crop_season?.expected_yield_kg && (
                          <span className="block text-[12.5px] text-[#52645C] mt-0.5 tabular-nums">
                            Cả vụ ước tính: {formatKgValue(item.crop_season.expected_yield_kg)}
                          </span>
                        )}
                        {hasHeldQty && (
                          <span className="block text-[12.5px] text-[#087F5B] font-medium mt-0.5 tabular-nums">
                            Khả dụng: {formatKgValue(item.available_quantity_kg)} · Giữ/cam kết:{' '}
                            {formatKgValue(committedKg + reservedKg)}
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="text-[13px] text-[#52645C] block">Dự kiến thu hoạch</span>
                        <strong className="text-[18px] font-semibold text-[#172B24] tabular-nums mt-0.5 block">
                          {item.expected_harvest_date
                            ? formatViDate(item.expected_harvest_date)
                            : '—'}
                        </strong>
                        <span className="block text-[12.5px] text-[#52645C] mt-0.5">
                          Dao động ± {item.harvest_window_days} ngày
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="text-[13px] text-[#52645C] block">
                          Giá tham khảo &amp; quy cách
                        </span>
                        <div className="text-[16px] font-semibold text-[#172B24] mt-0.5">
                          {renderReferencePrice(item.reference_price, 'Thỏa thuận')}
                        </div>
                        <p
                          className={`text-[13px] text-[#52645C] mt-0.5 break-words ${
                            isLongSpec && !specOpen ? 'line-clamp-2' : ''
                          }`}
                        >
                          {item.packaging_spec}
                        </p>
                        {isLongSpec && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedListingSpec((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                            className="text-[12.5px] font-semibold text-[#087F5B] hover:underline mt-0.5 cursor-pointer"
                          >
                            {specOpen ? 'Thu gọn' : 'Xem thêm'}
                          </button>
                        )}
                      </div>
                    </div>

                    {item.moderation_note && (
                      <div className="text-[13px] text-[#52645C] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[10px] px-3.5 py-2.5">
                        <strong className="text-[#172B24]">Ghi chú kiểm duyệt:</strong>{' '}
                        {item.moderation_note}
                      </div>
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
                          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#52645C] hover:text-[#087F5B] cursor-pointer"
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
                          <ul className="mt-2 pl-4 border-l-2 border-[#A7D5B9] space-y-1.5 text-[13px] text-[#52645C]">
                            {item.moderation_history.map((log) => (
                              <li key={log.id}>
                                <strong className="text-[#172B24]">
                                  {formatAdminModerationAction(log.action, 'HARVEST_LISTING')}
                                </strong>
                                {log.admin_name ? ` (${log.admin_name})` : ''}
                                {log.created_at ? ` · ${formatAdminDateTime(log.created_at)}` : ''}:{' '}
                                {log.reason}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}

              {listingMeta.last_page > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-[12px] border border-[#DFE7E2] bg-white text-[13px] text-[#52645C]">
                  <span className="tabular-nums">
                    Trang {listingMeta.current_page} / {listingMeta.last_page} ({listingMeta.total}{' '}
                    tin)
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
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: BUYER DEMANDS MODERATION (Figma 05 · 7:253)                */}
      {/* ================================================================== */}
      {activeTab === 'demands' && (
        <div className="space-y-4">
          {/* Underline Status Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFE7E2]">
            <div
              role="tablist"
              aria-label="Lọc trạng thái kiểm duyệt nhu cầu thu mua"
              className="flex items-center gap-6 overflow-x-auto"
            >
              {DEMAND_FILTER_OPTIONS.map((opt) => {
                const active = demandFilter === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setDemandFilter(opt.value)
                      setDemandPage(1)
                    }}
                    className={`relative pb-3 text-[14px] whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'font-semibold text-[#063D2C]'
                        : 'font-normal text-[#52645C] hover:text-[#063D2C]'
                    }`}
                  >
                    {opt.label}
                    {active && (
                      <span className="absolute left-0 right-0 bottom-0 h-[3px] rounded-[2px] bg-[#087F5B]" />
                    )}
                  </button>
                )
              })}
            </div>

            {!loadingDemands && !demandsError && (
              <span className="text-[13px] text-[#52645C] pb-3 tabular-nums">
                {demandMeta.total} nhu cầu phù hợp
              </span>
            )}
          </div>

          {demandsError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-[13.5px]">
                <span>{demandsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchDemands}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingDemands ? (
            <div className="space-y-4">
              <Skeleton variant="rectangular" height={150} />
              <Skeleton variant="rectangular" height={150} />
            </div>
          ) : filteredDemands.length === 0 && !demandsError ? (
            <div className="rounded-[12px] border border-[#DFE7E2] bg-white py-12 px-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-[12px] bg-[#E6F3EB] text-[#087F5B] font-bold text-[22px] inline-flex items-center justify-center">
                0
              </div>
              <h2 className="text-[20px] font-semibold text-[#172B24]">
                {appliedSearch
                  ? 'Không tìm thấy nhu cầu thu mua phù hợp'
                  : `Không có nhu cầu ${FILTER_DISPLAY_LABEL[demandFilter] ?? ''}`}
              </h2>
              <p className="text-[14px] text-[#52645C]">
                {appliedSearch
                  ? 'Thử xóa từ khóa tìm kiếm hoặc chuyển sang tab trạng thái khác.'
                  : 'Các nhu cầu thu mua mới sẽ xuất hiện tại đây.'}
              </p>
              <div className="pt-1 flex justify-center gap-2">
                {appliedSearch ? (
                  <Button size="sm" variant="secondary" onClick={handleClearSearch}>
                    Xóa tìm kiếm
                  </Button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="h-[42px] px-5 rounded-[12px] bg-white border border-[#DFE7E2] text-[14px] font-semibold text-[#063D2C] hover:bg-[#F5F7F6] cursor-pointer"
                  >
                    Làm mới
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredDemands.map((d) => {
                const modMeta = DEMAND_MOD_LABEL[d.moderation_status]
                const history = d.moderation_history ?? []
                const historyOpen = Boolean(expandedDemandHistory[d.id])
                const locationText = [d.commune?.name, d.province?.name].filter(Boolean).join(' · ')
                const buyerTypeLabel = d.buyer_organization.buyer_type
                  ? (BUYER_TYPE_LABELS[d.buyer_organization.buyer_type] ??
                    d.buyer_organization.buyer_type)
                  : null

                const canApprove =
                  d.status !== 'CANCELLED' &&
                  d.moderation_status !== 'APPROVED' &&
                  d.moderation_status !== 'HIDDEN'
                const canHide = d.moderation_status === 'APPROVED'
                const canRestore = d.moderation_status === 'HIDDEN' && d.status !== 'CANCELLED'
                const canReject =
                  d.status !== 'CANCELLED' && d.moderation_status === 'PENDING'

                return (
                  <article
                    key={d.id}
                    className="rounded-[12px] border border-[#DFE7E2] bg-white p-5 space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
                          <span className="font-mono font-medium text-[#52645C]">{d.code}</span>
                          <span className="text-[#DFE7E2]">·</span>
                          <span className={`font-semibold ${modMeta.color}`}>{modMeta.label}</span>
                          <span className="text-[#DFE7E2]">·</span>
                          <span
                            className={`font-medium ${
                              d.status === 'CANCELLED' ? 'text-[#A52D30]' : 'text-[#52645C]'
                            }`}
                          >
                            {DEMAND_STATUS_LABEL[d.status] ?? d.status}
                          </span>
                          {d.created_at && (
                            <>
                              <span className="text-[#DFE7E2]">·</span>
                              <span className="text-[#52645C] tabular-nums">
                                {formatAdminDateTime(d.created_at)}
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className="font-heading font-semibold text-[20px] text-[#063D2C] leading-snug">
                          {d.title}
                        </h2>

                        {d.status === 'CANCELLED' && (
                          <p className="text-[14px] font-medium text-[#A52D30]">
                            Đã hủy · Không thể duyệt công bố
                          </p>
                        )}

                        <div className="text-[13.5px] text-[#52645C] flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span>
                            Đơn vị thu mua:{' '}
                            <strong className="font-medium text-[#172B24]">
                              {d.buyer_organization.display_name}
                            </strong>
                            {buyerTypeLabel ? ` (${buyerTypeLabel})` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin
                              className="w-3.5 h-3.5 text-[#087F5B] shrink-0"
                              aria-hidden="true"
                            />
                            <span>{locationText || 'Không giới hạn địa bàn'}</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Eye className="w-4 h-4" />}
                          onClick={() => setDetailDemand(d)}
                        >
                          Chi tiết
                        </Button>
                        {d.moderation_status === 'APPROVED' && (
                          <Link
                            to="/output-support"
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-xs font-semibold text-[#087F5B]"
                          >
                            <span>Xem công khai</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </Link>
                        )}
                        {canApprove && (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<CheckCircle2 className="w-4 h-4" />}
                            loading={actingKey === `demand-approve-${d.id}`}
                            disabled={isBusy}
                            onClick={() =>
                              setPublishConfirm({
                                targetType: 'demand',
                                action: 'approve',
                                item: d,
                                title: d.title,
                              })
                            }
                          >
                            Duyệt công bố
                          </Button>
                        )}
                        {canHide && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<EyeOff className="w-4 h-4" />}
                            disabled={isBusy}
                            onClick={() =>
                              openReasonModal(
                                'demand',
                                'hide',
                                d.id,
                                d.code,
                                d.title,
                                d.status === 'CANCELLED',
                              )
                            }
                          >
                            Tạm ẩn
                          </Button>
                        )}
                        {canRestore && (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<RotateCcw className="w-4 h-4" />}
                            loading={actingKey === `demand-restore-${d.id}`}
                            disabled={isBusy}
                            onClick={() => handleRestoreDemand(d)}
                          >
                            Khôi phục
                          </Button>
                        )}
                        {canReject && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<XCircle className="w-4 h-4 text-[#A52D30]" />}
                            disabled={isBusy}
                            onClick={() =>
                              openReasonModal(
                                'demand',
                                'reject',
                                d.id,
                                d.code,
                                d.title,
                                d.status === 'CANCELLED',
                              )
                            }
                          >
                            Từ chối
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#DFE7E2]/80">
                      <div>
                        <span className="text-[13px] text-[#52645C] block">
                          Nông sản &amp; khối lượng
                        </span>
                        <strong className="text-[18px] font-semibold text-[#172B24] tabular-nums mt-0.5 block">
                          {formatKgValue(d.required_quantity_kg)}
                        </strong>
                        <span className="block text-[13px] text-[#52645C] mt-0.5">
                          {d.crop_name}
                          {d.variety ? ` (${d.variety})` : ''}
                        </span>
                      </div>

                      <div>
                        <span className="text-[13px] text-[#52645C] block">Ngày dự kiến</span>
                        <strong className="text-[16px] font-semibold text-[#172B24] tabular-nums mt-0.5 block">
                          {formatViDate(d.needed_from_date)} – {formatViDate(d.needed_to_date)}
                        </strong>
                        <span className="block text-[13px] text-[#52645C] mt-0.5">
                          {PICKUP_METHOD_LABEL[d.pickup_method] ?? d.pickup_method}
                        </span>
                      </div>

                      <div>
                        <span className="text-[13px] text-[#52645C] block">Giá tham khảo</span>
                        <div className="text-[16px] font-semibold text-[#172B24] mt-0.5">
                          {renderReferencePrice(d.reference_price, 'Thỏa thuận')}
                        </div>
                        {d.category && (
                          <span className="block text-[13px] text-[#52645C] mt-0.5">
                            Nhóm: {d.category}
                          </span>
                        )}
                      </div>
                    </div>

                    {d.moderation_note && (
                      <div className="text-[13px] text-[#52645C] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[10px] px-3.5 py-2.5">
                        <strong className="text-[#172B24]">Ghi chú kiểm duyệt:</strong>{' '}
                        {d.moderation_note}
                      </div>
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
                          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#52645C] hover:text-[#087F5B] cursor-pointer"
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
                          <ul className="mt-2 pl-4 border-l-2 border-[#A7D5B9] space-y-1.5 text-[13px] text-[#52645C]">
                            {history.map((log) => (
                              <li key={log.id}>
                                <strong className="text-[#172B24]">
                                  {formatAdminModerationAction(log.action, 'BUYER_DEMAND')}
                                </strong>
                                {log.admin_name ? ` (${log.admin_name})` : ''}
                                {log.created_at ? ` · ${formatAdminDateTime(log.created_at)}` : ''}:{' '}
                                {log.reason}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}

              {demandMeta.last_page > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-[12px] border border-[#DFE7E2] bg-white text-[13px] text-[#52645C]">
                  <span className="tabular-nums">
                    Trang {demandMeta.current_page} / {demandMeta.last_page} ({demandMeta.total} nhu
                    cầu)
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
        </div>
      )}

      {/* Modal 5: Chi tiết nhu cầu thu mua (Figma 11:505) */}
      <Modal
        isOpen={detailDemand !== null}
        onClose={() => setDetailDemand(null)}
        title="Chi tiết nhu cầu thu mua"
        size="md"
      >
        {detailDemand && (
          <div className="space-y-4 text-[14px]">
            <div>
              <div className="text-[12.5px] font-mono text-[#52645C]">{detailDemand.code}</div>
              <h3 className="text-[18px] font-semibold text-[#063D2C] mt-0.5">
                {detailDemand.title}
              </h3>
            </div>

            <div className="divide-y divide-[#DFE7E2] border-y border-[#DFE7E2]">
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Nông sản</span>
                <span className="font-semibold text-[#172B24] text-right">
                  {detailDemand.crop_name}
                  {detailDemand.variety ? ` (${detailDemand.variety})` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Khối lượng</span>
                <span className="font-semibold text-[#063D2C] tabular-nums">
                  {formatKgValue(detailDemand.required_quantity_kg)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Ngày dự kiến</span>
                <span className="font-medium text-[#172B24] tabular-nums">
                  {formatViDate(detailDemand.needed_from_date)} –{' '}
                  {formatViDate(detailDemand.needed_to_date)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Trạng thái</span>
                <span className="font-medium text-[#172B24]">
                  {DEMAND_MOD_LABEL[detailDemand.moderation_status]?.label} ·{' '}
                  {DEMAND_STATUS_LABEL[detailDemand.status] ?? detailDemand.status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Đơn vị thu mua</span>
                <span className="font-medium text-[#172B24] text-right">
                  {detailDemand.buyer_organization.display_name}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Địa bàn &amp; giao nhận</span>
                <span className="font-medium text-[#172B24] text-right">
                  {[detailDemand.commune?.name, detailDemand.province?.name]
                    .filter(Boolean)
                    .join(', ') || 'Không giới hạn'}
                  {' · '}
                  {PICKUP_METHOD_LABEL[detailDemand.pickup_method] ?? detailDemand.pickup_method}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[#52645C]">Giá tham khảo</span>
                <span className="font-medium text-[#172B24]">
                  {renderReferencePrice(detailDemand.reference_price, 'Thỏa thuận')}
                </span>
              </div>
            </div>

            {detailDemand.quality_requirements?.trim() && (
              <div className="text-[13.5px] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[10px] p-3.5">
                <div className="font-semibold text-[#172B24] mb-1">Yêu cầu chất lượng</div>
                <p className="text-[#52645C] break-words">{detailDemand.quality_requirements}</p>
              </div>
            )}

            {detailDemand.notes?.trim() && (
              <div className="text-[13.5px] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[10px] p-3.5">
                <div className="font-semibold text-[#172B24] mb-1">Ghi chú bổ sung</div>
                <p className="text-[#52645C] break-words">{detailDemand.notes}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#DFE7E2]">
              <Button variant="secondary" size="sm" onClick={() => setDetailDemand(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Chi tiết tin nguồn cung */}
      <Modal
        isOpen={detailListing !== null}
        onClose={() => setDetailListing(null)}
        title="Chi tiết tin nguồn cung"
        size="md"
      >
        {detailListing && (
          <div className="space-y-4 text-[14px]">
            <div>
              <div className="text-[12.5px] font-mono text-[#52645C]">{detailListing.code}</div>
              <h3 className="text-[19px] font-semibold text-[#063D2C] mt-0.5">
                {detailListing.crop_season
                  ? `${detailListing.crop_season.crop_name}${
                      detailListing.crop_season.variety
                        ? ` (${detailListing.crop_season.variety})`
                        : ''
                    } — ${detailListing.crop_season.season_name}`
                  : `Mùa vụ #${detailListing.crop_season_id}`}
              </h3>
              {detailListing.farmer_summary && (
                <p className="text-[13px] text-[#52645C] mt-0.5">
                  Nông hộ:{' '}
                  <strong className="text-[#172B24]">
                    {detailListing.farmer_summary.farm_name || detailListing.farmer_summary.full_name}
                  </strong>
                </p>
              )}
            </div>

            <div className="divide-y divide-[#DFE7E2] border-y border-[#DFE7E2]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[#52645C]">Trạng thái duyệt</span>
                <span
                  className={`font-semibold ${LISTING_MOD_LABEL[detailListing.moderation_status].color}`}
                >
                  {LISTING_MOD_LABEL[detailListing.moderation_status].label}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[#52645C]">Sản lượng đăng ký</span>
                <span className="font-semibold text-[#063D2C] tabular-nums">
                  {formatKgValue(detailListing.expected_quantity_kg)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[#52645C]">Khả dụng / Cam kết</span>
                <span className="font-medium text-[#172B24] tabular-nums">
                  {formatKgValue(detailListing.available_quantity_kg)} /{' '}
                  {formatKgValue(detailListing.committed_quantity_kg)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[#52645C]">Dự kiến thu hoạch</span>
                <span className="font-medium text-[#172B24] tabular-nums">
                  {formatViDate(detailListing.expected_harvest_date)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[#52645C]">Giá tham khảo</span>
                <span className="font-medium text-[#172B24]">
                  {detailListing.reference_price || 'Thương lượng'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[#52645C]">Công khai bản đồ</span>
                <span className="font-medium text-[#063D2C]">
                  {detailListing.is_public_map_consented ?? detailListing.public_stats_consent
                    ? 'Đồng ý thống kê cấp tỉnh'
                    : 'Không công khai bản đồ'}
                </span>
              </div>
            </div>

            {detailListing.packaging_spec && (
              <div className="text-[13.5px] bg-[#F5F7F6] border border-[#DFE7E2] rounded-[10px] p-3.5">
                <div className="font-semibold text-[#172B24] mb-1">Quy cách đóng gói</div>
                <p className="text-[#52645C] break-words">{detailListing.packaging_spec}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#DFE7E2]">
              <Button variant="secondary" size="sm" onClick={() => setDetailListing(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Lightweight Confirmation Modal before Publishing / Restoring */}
      <Modal
        isOpen={publishConfirm !== null}
        onClose={() => !isBusy && setPublishConfirm(null)}
        title={
          publishConfirm?.action === 'restore'
            ? 'Xác nhận khôi phục công bố'
            : 'Xác nhận duyệt công bố'
        }
        size="sm"
      >
        {publishConfirm && (
          <div className="space-y-4 text-[14px]">
            <p className="text-[#52645C] leading-relaxed">
              {publishConfirm.action === 'restore' ? 'Khôi phục' : 'Duyệt công bố'}{' '}
              {publishConfirm.targetType === 'listing' ? 'tin nguồn cung' : 'nhu cầu thu mua'}{' '}
              <strong className="text-[#063D2C]">{publishConfirm.title}</strong>? Nội dung sẽ được
              hiển thị công khai cho đối tác phù hợp trên hệ thống.
            </p>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#DFE7E2]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => setPublishConfirm(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isBusy}
                onClick={() => {
                  const target = publishConfirm
                  setPublishConfirm(null)
                  if (target.targetType === 'listing') {
                    if (target.action === 'restore') void handleRestoreListing(target.item)
                    else void handleApproveListing(target.item)
                  } else {
                    if (target.action === 'restore') void handleRestoreDemand(target.item)
                    else void handleApproveDemand(target.item)
                  }
                }}
              >
                {publishConfirm.action === 'restore' ? 'Xác nhận khôi phục' : 'Xác nhận duyệt'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 4: Từ chối / Tạm ẩn (Figma 11:490) */}
      <Modal
        isOpen={reasonModal !== null}
        onClose={() => !isBusy && setReasonModal(null)}
        title={
          reasonModal
            ? `${reasonModal.action === 'reject' ? 'Từ chối' : 'Tạm ẩn'} ${
                reasonModal.targetType === 'listing' ? 'tin nguồn cung' : 'nhu cầu thu mua'
              }`
            : undefined
        }
        size="md"
      >
        {reasonModal && (
          <form onSubmit={handleReasonSubmit} className="space-y-4">
            <div className="rounded-[12px] bg-[#F5F7F6] border border-[#DFE7E2] p-3.5 space-y-1">
              <div className="text-[14px] font-semibold text-[#063D2C]">{reasonModal.title}</div>
              <div className="text-[12.5px] font-mono text-[#52645C]">{reasonModal.code}</div>
              {reasonModal.isCancelled && (
                <div className="text-[13px] font-medium text-[#A52D30] pt-0.5">
                  Tin này đã ở trạng thái đã hủy · Không thể duyệt công bố.
                </div>
              )}
              {reasonModal.action === 'hide' && (
                <p className="text-[13px] text-[#52645C] pt-1">
                  Tạm ẩn sẽ ngừng hiển thị khỏi danh sách công bố nhưng vẫn giữ nguyên thỏa thuận
                  hiện có.
                </p>
              )}
            </div>

            {reasonError && (
              <Alert variant="error">
                <span className="text-[13px]">{reasonError}</span>
              </Alert>
            )}

            <Textarea
              label={reasonModal.action === 'reject' ? 'Lý do từ chối' : 'Lý do tạm ẩn'}
              rows={3}
              required
              placeholder={
                reasonModal.action === 'reject'
                  ? 'Nhập lý do từ chối rõ ràng để người đăng chỉnh sửa...'
                  : 'Nhập lý do tạm ẩn để lưu nhật ký kiểm duyệt...'
              }
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              disabled={isBusy}
            />

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#DFE7E2]">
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
                {reasonModal.action === 'reject' ? 'Từ chối' : 'Xác nhận tạm ẩn'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

export default AdminModerationPage
