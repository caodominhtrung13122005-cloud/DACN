import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Eye,
  History,
  Lock,
  MapPin,
  MoreHorizontal,
  Package,
  Plus,
  RotateCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trees,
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
  Textarea,
} from '../../components/ui'
import { SOUTHERN_CROP_CATALOG } from '../../data/farming/cropCatalog'
import { CropCatalogIcon } from '../../features/farming/components/CropCatalogIcon'
import { normalizeVietnameseSearch } from '../../features/farming/utils/searchUtils'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import { farmerHarvestListingService } from '../../services/api/farmerHarvestListingService'
import type { ProposalPickupMethod } from '../../types/connectionCore'
import type {
  ApiBuyerDemand,
  ApiCropSeason,
  ApiOutputMatchItem,
  ApiPaginationMeta,
} from '../../features/farming/types/apiContract'
import type {
  FarmerHarvestListing,
  HarvestListingBusinessStatus,
  HarvestListingModerationStatus,
} from '../../types/farmerHarvestListing'
import {
  formatKgValue,
  formatNumericDraft,
  parseApiValidationError,
  validatePositiveQuantityKg,
} from '../../utils/apiError'
import { formatViDate } from '../../features/farming/constants/farmerLabels'

type OutputSupportTab = 'listings' | 'matches'

interface ListingFormState {
  crop_season_id: string
  expected_quantity_kg: string
  expected_harvest_date: string
  harvest_window_days: string
  packaging_spec: string
  reference_price: string
  public_stats_consent: boolean
}

const EMPTY_FORM: ListingFormState = {
  crop_season_id: '',
  expected_quantity_kg: '',
  expected_harvest_date: '',
  harvest_window_days: '5',
  packaging_spec: '',
  reference_price: '',
  public_stats_consent: false,
}

const MODERATION_BADGE: Record<
  HarvestListingModerationStatus,
  { label: string; variant: 'warning' | 'success' | 'error' | 'neutral' }
> = {
  PENDING: { label: 'Chờ duyệt', variant: 'warning' },
  APPROVED: { label: 'Đã duyệt', variant: 'success' },
  REJECTED: { label: 'Bị từ chối', variant: 'error' },
  FLAGGED: { label: 'Bị gắn cờ', variant: 'warning' },
  HIDDEN: { label: 'Tạm ẩn', variant: 'neutral' },
}

const BUSINESS_STATUS_BADGE: Record<
  HarvestListingBusinessStatus,
  { label: string; variant: 'info' | 'warning' | 'success' | 'neutral' | 'error' }
> = {
  AVAILABLE: { label: 'Đang mở kết nối', variant: 'info' },
  PARTIALLY_COMMITTED: { label: 'Cam kết một phần', variant: 'warning' },
  FULLY_COMMITTED: { label: 'Đã cam kết đủ', variant: 'success' },
  CLOSED: { label: 'Đã đóng', variant: 'neutral' },
  CANCELLED: { label: 'Đã hủy', variant: 'error' },
}

const HISTORY_ACTION_LABELS: Record<string, string> = {
  APPROVE_LISTING: 'Quản trị viên duyệt công bố',
  REJECT_LISTING: 'Quản trị viên từ chối',
  HIDE: 'Tạm ẩn tin',
  RESTORE: 'Khôi phục tin',
  FLAG: 'Gắn cờ kiểm tra',
}

function formatDateTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function resolveListingCropSlug(cropName?: string | null): string | null {
  const raw = (cropName || '').trim()
  if (!raw) return null
  const normalized = normalizeVietnameseSearch(raw)
  const exact = SOUTHERN_CROP_CATALOG.find(
    (entry) => normalizeVietnameseSearch(entry.name) === normalized,
  )
  if (exact) return exact.slug
  const partial = SOUTHERN_CROP_CATALOG.find((entry) =>
    normalized.includes(normalizeVietnameseSearch(entry.name)),
  )
  return partial?.slug ?? null
}

function isPureNumericPriceWithoutUnit(raw: string): boolean {
  return /^\d+([.,]\d+)?$/.test(raw.trim())
}

function doesListingMatchDemandCrop(
  listing: FarmerHarvestListing,
  demand: ApiBuyerDemand,
): boolean {
  const listingCropName = (listing.crop_season?.crop_name || '').trim().toLowerCase()
  const demandCropName = (demand.crop_name || '').trim().toLowerCase()
  return listingCropName !== '' && demandCropName !== '' && listingCropName === demandCropName
}

export function FarmerOutputSupportPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const urlSeasonId = searchParams.get('season_id')

  const [activeTab, setActiveTab] = useState<OutputSupportTab>(
    urlTab === 'matches' || urlTab === 'demands' ? 'matches' : 'listings',
  )

  // Farmer's seasons (eligible for creating listings & filtering matches)
  const [seasons, setSeasons] = useState<ApiCropSeason[]>([])
  const [loadingSeasons, setLoadingSeasons] = useState<boolean>(true)

  // Tab 1: Farmer Harvest Listings
  const [listings, setListings] = useState<FarmerHarvestListing[]>([])
  const [listingsPage, setListingsPage] = useState<number>(1)
  const [listingsMeta, setListingsMeta] = useState<ApiPaginationMeta | null>(null)
  const [listingCounts, setListingCounts] = useState<{
    total: number | null
    approved: number | null
    pending: number | null
    closed: number | null
    cancelled: number | null
  }>({ total: null, approved: null, pending: null, closed: null, cancelled: null })
  const [loadingListings, setLoadingListings] = useState<boolean>(true)
  const [listingsError, setListingsError] = useState<string | null>(null)
  const [moderationFilter, setModerationFilter] = useState<HarvestListingModerationStatus | 'ALL'>('ALL')
  const [statusFilter, setStatusFilter] = useState<HarvestListingBusinessStatus | 'ALL'>('ALL')
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<number, boolean>>({})
  const [openMenuListingId, setOpenMenuListingId] = useState<number | null>(null)
  const listingMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (openMenuListingId === null) return
    const handleOutside = (e: MouseEvent) => {
      if (listingMenuRef.current && !listingMenuRef.current.contains(e.target as Node)) {
        setOpenMenuListingId(null)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuListingId(null)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [openMenuListingId])

  // Feedback banner + advisory warnings from Backend
  const [pageBanner, setPageBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)
  const [advisoryWarnings, setAdvisoryWarnings] = useState<string[]>([])

  // Create / Edit Modal
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false)
  const [editingListing, setEditingListing] = useState<FarmerHarvestListing | null>(null)
  const [formState, setFormState] = useState<ListingFormState>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null)
  const [submittingForm, setSubmittingForm] = useState<boolean>(false)

  // Close / Cancel Status Confirmation Modal
  const [statusActionTarget, setStatusActionTarget] = useState<{
    listing: FarmerHarvestListing
    targetStatus: 'CLOSED' | 'CANCELLED'
  } | null>(null)
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false)

  // Tab 2: Matches & Approved Buyer Demands (preserved + interactive detail modal)
  const [selectedMatchSeasonId, setSelectedMatchSeasonId] = useState<string>(() =>
    (urlTab === 'matches' || urlTab === 'demands') && urlSeasonId ? urlSeasonId : '',
  )
  const [matches, setMatches] = useState<ApiOutputMatchItem[]>([])
  const [matchDisclaimer, setMatchDisclaimer] = useState<string>('')
  const [approvedDemands, setApprovedDemands] = useState<ApiBuyerDemand[]>([])
  const [loadingMatches, setLoadingMatches] = useState<boolean>(false)
  const [matchesError, setMatchesError] = useState<string | null>(null)
  const [detailDemandModal, setDetailDemandModal] = useState<{
    demand: ApiBuyerDemand
    matchedSeasonId?: string
    matchedSeasonName?: string
  } | null>(null)

  // Bidirectional Farmer Quote Modal (Farmer -> Buyer Demand using owned APPROVED listing)
  const [approvedOpenListings, setApprovedOpenListings] = useState<FarmerHarvestListing[]>([])
  const [quoteDemandModal, setQuoteDemandModal] = useState<ApiBuyerDemand | null>(null)
  const [quoteListingId, setQuoteListingId] = useState<string>('')
  const [quoteQuantityKg, setQuoteQuantityKg] = useState<string>('')
  const [quotePrice, setQuotePrice] = useState<string>('')
  const [quotePickupDate, setQuotePickupDate] = useState<string>('')
  const [quotePickupMethod, setQuotePickupMethod] = useState<ProposalPickupMethod>('AT_FARM')
  const [quoteNote, setQuoteNote] = useState<string>('')
  const [quoteErrors, setQuoteErrors] = useState<Record<string, string>>({})
  const [quoteSubmitError, setQuoteSubmitError] = useState<string | null>(null)
  const [submittingQuote, setSubmittingQuote] = useState<boolean>(false)

  const eligibleSeasons = useMemo(
    () =>
      seasons.filter(
        (s) =>
          s.status !== 'CANCELLED' &&
          s.status !== 'COMPLETED' &&
          s.production_area?.status !== 'INACTIVE',
      ),
    [seasons],
  )

  const fetchSeasons = useCallback(async () => {
    try {
      setLoadingSeasons(true)
      const res = await cropSeasonService.getSeasons({ per_page: 100 })
      setSeasons(res.data || [])
    } catch {
      // Keep empty; user can retry via listings reload
    } finally {
      setLoadingSeasons(false)
    }
  }, [])

  const fetchListings = useCallback(async () => {
    try {
      setLoadingListings(true)
      setListingsError(null)
      const res = await farmerHarvestListingService.getMyListings({
        moderation_status: moderationFilter,
        status: statusFilter,
        page: listingsPage,
        per_page: 20,
      })
      setListings(res.data || [])
      setListingsMeta(res.meta ?? null)
      if (res.summary) {
        setListingCounts({
          total: res.summary.total,
          approved: res.summary.approved,
          pending: res.summary.pending,
          closed: res.summary.closed,
          cancelled: res.summary.cancelled,
        })
      } else {
        setListingCounts((prev) => ({
          ...prev,
          total: res.meta?.total ?? res.data.length,
        }))
      }
    } catch (err) {
      setListingsError(parseApiValidationError(err, 'Không thể tải danh sách tin nguồn cung.').message)
    } finally {
      setLoadingListings(false)
    }
  }, [moderationFilter, statusFilter, listingsPage])

  const loadMatchingAndDemands = useCallback(async () => {
    try {
      setLoadingMatches(true)
      setMatchesError(null)
      const [matchesRes, demandsRes, approvedListingsRes] = await Promise.all([
        buyerDemandService.getFarmerOutputMatches(selectedMatchSeasonId || undefined),
        buyerDemandService.getApprovedDemandsForFarmer({ per_page: 20 }),
        farmerHarvestListingService
          .getMyListings({ moderation_status: 'APPROVED', per_page: 50 })
          .catch(() => null),
      ])
      setMatches(matchesRes.data || [])
      setMatchDisclaimer(matchesRes.meta?.advisory_disclaimer || '')
      setApprovedDemands(demandsRes.data || [])
      if (approvedListingsRes) {
        const openOnes = (approvedListingsRes.data || []).filter(
          (l) =>
            l.moderation_status === 'APPROVED' &&
            (l.status === 'AVAILABLE' || l.status === 'PARTIALLY_COMMITTED') &&
            Number(l.available_quantity_kg || 0) > 0,
        )
        setApprovedOpenListings(openOnes)
      }
    } catch {
      setMatchesError('Không thể tải gợi ý đối chiếu nhu cầu thu mua từ máy chủ.')
    } finally {
      setLoadingMatches(false)
    }
  }, [selectedMatchSeasonId])

  const matchingQuoteListings = useMemo(() => {
    if (!quoteDemandModal) return []
    return approvedOpenListings.filter((l) => doesListingMatchDemandCrop(l, quoteDemandModal))
  }, [approvedOpenListings, quoteDemandModal])

  const selectedQuoteListing = useMemo(
    () => matchingQuoteListings.find((l) => String(l.id) === quoteListingId) ?? null,
    [matchingQuoteListings, quoteListingId],
  )

  const openQuoteModal = (demand: ApiBuyerDemand) => {
    const eligible = approvedOpenListings.filter((l) => doesListingMatchDemandCrop(l, demand))
    const first = eligible[0] ?? null
    const suggestedQty = first
      ? Math.min(Number(first.available_quantity_kg || 0), Number(demand.required_quantity_kg || 0))
      : 0
    setQuoteDemandModal(demand)
    setQuoteListingId(first ? String(first.id) : '')
    setQuoteQuantityKg(suggestedQty > 0 ? String(suggestedQty) : '')
    setQuotePrice(first?.reference_price || demand.reference_price || '')
    setQuotePickupDate(demand.needed_from_date || first?.expected_harvest_date || '')
    setQuotePickupMethod(
      demand.pickup_method === 'AT_COLLECTION_POINT' ? 'AT_COLLECTION_POINT' : 'AT_FARM',
    )
    setQuoteNote('')
    setQuoteErrors({})
    setQuoteSubmitError(null)
  }

  const handleSubmitFarmerQuote = async (e: FormEvent) => {
    e.preventDefault()
    if (!quoteDemandModal || submittingQuote) return

    const errs: Record<string, string> = {}
    if (!quoteListingId) {
      errs.listing_id = 'Vui lòng chọn tin nguồn cung đã duyệt khớp loại cây trồng.'
    }
    const maxAvail = selectedQuoteListing ? Number(selectedQuoteListing.available_quantity_kg || 0) : undefined
    const qtyCheck = validatePositiveQuantityKg(quoteQuantityKg, {
      required: true,
      fieldLabel: 'Khối lượng báo giá',
      requiredMessage: 'Vui lòng nhập khối lượng báo giá (kg).',
      max: maxAvail && maxAvail > 0 ? maxAvail : undefined,
      maxMessage: maxAvail
        ? `Khối lượng báo giá không được vượt quá sản lượng khả dụng (${formatKgValue(maxAvail)}).`
        : undefined,
    })
    if (!qtyCheck.valid && qtyCheck.error) {
      errs.proposed_quantity_kg = qtyCheck.error
    }
    if (quotePrice.trim().length < 2) {
      errs.proposed_price = 'Vui lòng nhập mức giá chào bán (ví dụ: 75.000 đ/kg).'
    }
    if (!quotePickupDate) {
      errs.pickup_date = 'Vui lòng chọn ngày giao nhận dự kiến.'
    }

    if (Object.keys(errs).length > 0 || qtyCheck.numericValue === null) {
      setQuoteErrors(errs)
      return
    }

    setSubmittingQuote(true)
    setQuoteErrors({})
    setQuoteSubmitError(null)
    try {
      const res = await connectionCoreService.createFarmerProposal({
        buyer_demand_id: quoteDemandModal.id,
        listing_id: Number(quoteListingId),
        proposed_quantity_kg: qtyCheck.numericValue,
        proposed_price: quotePrice.trim(),
        pickup_date: quotePickupDate,
        pickup_method: quotePickupMethod,
        note: quoteNote.trim() || null,
      })
      setQuoteDemandModal(null)
      setPageBanner({
        variant: 'success',
        text: res.message || 'Đã gửi báo giá tới thương nhân thành công. Bạn có thể theo dõi tại mục Đề nghị thu mua.',
      })
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể gửi báo giá lúc này. Vui lòng thử lại.')
      setQuoteSubmitError(parsed.message)
      if (parsed.fieldErrors && Object.keys(parsed.fieldErrors).length > 0) {
        setQuoteErrors(parsed.fieldErrors)
      }
    } finally {
      setSubmittingQuote(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => fetchSeasons())
  }, [fetchSeasons])

  useEffect(() => {
    void Promise.resolve().then(() => fetchListings())
  }, [fetchListings])

  useEffect(() => {
    if (activeTab === 'matches') {
      void Promise.resolve().then(() => loadMatchingAndDemands())
    }
  }, [activeTab, loadMatchingAndDemands])

  const openCreateModal = useCallback(
    (preselectedSeasonId?: string) => {
      const targetSeason =
        eligibleSeasons.find((s) => String(s.id) === preselectedSeasonId) ?? eligibleSeasons[0]
      setEditingListing(null)
      setFormState({
        crop_season_id: targetSeason ? String(targetSeason.id) : preselectedSeasonId || '',
        expected_quantity_kg: '',
        expected_harvest_date: targetSeason?.expected_harvest_start || '',
        harvest_window_days: '5',
        packaging_spec: '',
        reference_price: '',
        public_stats_consent: false,
      })
      setFormErrors({})
      setFormSubmitError(null)
      setIsFormModalOpen(true)
    },
    [eligibleSeasons],
  )

  // Sync URL query params with Sidebar navigation (?tab=listings | ?tab=matches | ?tab=create)
  useEffect(() => {
    if (urlTab === 'matches' || urlTab === 'demands') {
      void Promise.resolve().then(() => {
        setActiveTab('matches')
        if (urlSeasonId) {
          setSelectedMatchSeasonId(urlSeasonId)
        }
      })
      return
    }
    if (urlTab === 'listings' || !urlTab) {
      void Promise.resolve().then(() => {
        setActiveTab('listings')
      })
      return
    }
    if (urlTab !== 'create' || loadingSeasons) return
    void Promise.resolve().then(() => {
      setActiveTab('listings')
      openCreateModal(urlSeasonId || undefined)
      const next = new URLSearchParams(searchParams)
      next.set('tab', 'listings')
      next.delete('season_id')
      setSearchParams(next, { replace: true })
    })
  }, [urlTab, urlSeasonId, loadingSeasons, openCreateModal, searchParams, setSearchParams])

  const openEditModal = (listing: FarmerHarvestListing) => {
    setEditingListing(listing)
    setFormState({
      crop_season_id: String(listing.crop_season_id),
      expected_quantity_kg: formatNumericDraft(listing.expected_quantity_kg),
      expected_harvest_date: listing.expected_harvest_date || '',
      harvest_window_days: String(listing.harvest_window_days || 5),
      packaging_spec: listing.packaging_spec,
      reference_price: listing.reference_price || '',
      public_stats_consent: Boolean(listing.public_stats_consent),
    })
    setFormErrors({})
    setFormSubmitError(null)
    setIsFormModalOpen(true)
  }

  const handleTabChange = (tab: OutputSupportTab) => {
    setActiveTab(tab)
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

  const editingCommittedFloor = useMemo(() => {
    if (!editingListing) return 0
    return (
      Number(editingListing.committed_quantity_kg || 0) +
      Number(editingListing.reserved_quantity_kg || 0)
    )
  }, [editingListing])

  const selectedFormSeason = useMemo(
    () => seasons.find((s) => String(s.id) === formState.crop_season_id) ?? null,
    [seasons, formState.crop_season_id],
  )

  const handleSeasonSelectChange = (seasonId: string) => {
    const matched = seasons.find((s) => String(s.id) === seasonId)
    setFormState((prev) => ({
      ...prev,
      crop_season_id: seasonId,
      expected_harvest_date:
        prev.expected_harvest_date || matched?.expected_harvest_start || '',
    }))
    setFormErrors((prev) => ({ ...prev, crop_season_id: '' }))
  }

  const validateForm = (): Record<string, string> => {
    const errors: Record<string, string> = {}
    if (!formState.crop_season_id) {
      errors.crop_season_id = 'Vui lòng chọn mùa vụ canh tác.'
    }
    const qtyCheck = validatePositiveQuantityKg(formState.expected_quantity_kg, {
      required: true,
      fieldLabel: 'Khối lượng dự kiến cung ứng',
      requiredMessage: 'Vui lòng nhập khối lượng dự kiến cung ứng (kg).',
      min: editingCommittedFloor > 0 ? editingCommittedFloor : undefined,
      minMessage: `Khối lượng không được nhỏ hơn mức đã cam kết và giữ chỗ (${formatKgValue(editingCommittedFloor)}).`,
    })
    if (!qtyCheck.valid && qtyCheck.error) {
      errors.expected_quantity_kg = qtyCheck.error
    }

    if (!formState.expected_harvest_date) {
      errors.expected_harvest_date = 'Vui lòng chọn ngày thu hoạch dự kiến.'
    }

    const windowTrimmed = formState.harvest_window_days.trim() || '5'
    const windowDays = /^\d+$/.test(windowTrimmed) ? Number(windowTrimmed) : Number.NaN
    if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 60) {
      errors.harvest_window_days = 'Khoảng dao động phải là số nguyên từ 1 đến 60 ngày.'
    }

    if (formState.packaging_spec.trim().length < 2) {
      errors.packaging_spec = 'Vui lòng nhập quy cách đóng gói / thu hoạch (tối thiểu 2 ký tự).'
    }

    if (formState.reference_price.trim().length > 100) {
      errors.reference_price = 'Giá tham khảo không được vượt quá 100 ký tự.'
    }
    return errors
  }

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const clientErrors = validateForm()
    if (Object.keys(clientErrors).length > 0) {
      setFormErrors(clientErrors)
      return
    }

    const qtyCheck = validatePositiveQuantityKg(formState.expected_quantity_kg, {
      required: true,
      fieldLabel: 'Khối lượng dự kiến cung ứng',
    })
    if (!qtyCheck.valid || qtyCheck.numericValue === null) {
      setFormErrors({ expected_quantity_kg: qtyCheck.error || 'Khối lượng dự kiến không hợp lệ.' })
      return
    }

    setSubmittingForm(true)
    setFormSubmitError(null)
    setFormErrors({})

    const commonPayload = {
      expected_quantity_kg: qtyCheck.numericValue,
      expected_harvest_date: formState.expected_harvest_date,
      harvest_window_days: Number(formState.harvest_window_days.trim() || '5'),
      packaging_spec: formState.packaging_spec.trim(),
      reference_price: formState.reference_price.trim() || null,
      public_stats_consent: formState.public_stats_consent,
    }

    try {
      const res = editingListing
        ? await farmerHarvestListingService.updateListing(editingListing.id, {
            ...(editingCommittedFloor === 0
              ? { crop_season_id: Number(formState.crop_season_id) }
              : {}),
            ...commonPayload,
          })
        : await farmerHarvestListingService.createListing({
            crop_season_id: Number(formState.crop_season_id),
            ...commonPayload,
          })

      setIsFormModalOpen(false)
      setEditingListing(null)
      setPageBanner({ variant: 'success', text: res.message })
      setAdvisoryWarnings(res.advisory_warnings ?? [])
      setActiveTab('listings')
      await fetchListings()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể lưu tin nguồn cung.')
      setFormSubmitError(parsed.message)
      if (parsed.fieldErrors && Object.keys(parsed.fieldErrors).length > 0) {
        setFormErrors(parsed.fieldErrors)
      }
    } finally {
      setSubmittingForm(false)
    }
  }

  const handleConfirmStatusChange = async () => {
    if (!statusActionTarget) return
    setUpdatingStatus(true)
    try {
      const res = await farmerHarvestListingService.updateListingStatus(
        statusActionTarget.listing.id,
        statusActionTarget.targetStatus,
      )
      setStatusActionTarget(null)
      setPageBanner({ variant: 'success', text: res.message })
      await fetchListings()
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể cập nhật trạng thái tin nguồn cung.')
      setStatusActionTarget(null)
      setPageBanner({ variant: 'error', text: parsed.message })
    } finally {
      setUpdatingStatus(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#DFE7E2]">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-bold font-heading text-[#063D2C] tracking-[-0.02em]">
            {activeTab === 'matches' ? 'Nhu cầu thu mua' : 'Tin nguồn cung'}
          </h1>
          <p className="text-sm text-[#52645C] mt-1">
            {activeTab === 'matches'
              ? 'Đối chiếu nhu cầu thu mua đã duyệt với các mùa vụ đang có của bạn.'
              : 'Đăng sản lượng dự kiến từ mùa vụ, theo dõi kiểm duyệt và tình trạng kết nối đầu ra.'}
          </p>
        </div>

        {!loadingSeasons && eligibleSeasons.length > 0 && (
          <Button
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => openCreateModal()}
            className="min-h-[44px] rounded-xl shrink-0 self-start sm:self-auto"
          >
            Đăng nguồn cung
          </Button>
        )}
      </div>

      {/* 3 Live Summary KPI Cards (only for Listings tab) */}
      {activeTab === 'listings' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div>
            <div className="text-xs sm:text-[13px] font-medium text-slate-500">
              Tổng tin nguồn cung
            </div>
            <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] mt-1 tabular-nums leading-none">
              {loadingListings && listingCounts.total === null ? '…' : (listingCounts.total ?? '—')}
            </div>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div>
            <div className="text-xs sm:text-[13px] font-medium text-slate-500">Đã duyệt</div>
            <div className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#087F5B] mt-1 tabular-nums leading-none">
              {loadingListings && listingCounts.approved === null
                ? '…'
                : (listingCounts.approved ?? '—')}
            </div>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div
          className={`rounded-2xl border bg-white p-4 sm:p-5 flex items-center justify-between gap-3 shadow-[0_1px_4px_rgba(15,23,42,0.03)] ${
            (listingCounts.pending ?? 0) > 0
              ? 'border-amber-300 bg-amber-50/30'
              : 'border-slate-200/90'
          }`}
        >
          <div>
            <div className="text-xs sm:text-[13px] font-medium text-slate-500">Chờ duyệt</div>
            <div
              className={`font-heading text-2xl sm:text-[28px] font-extrabold mt-1 tabular-nums leading-none ${
                (listingCounts.pending ?? 0) > 0 ? 'text-amber-700' : 'text-[#063D2C]'
              }`}
            >
              {loadingListings && listingCounts.pending === null
                ? '…'
                : (listingCounts.pending ?? '—')}
            </div>
          </div>
          <span
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              (listingCounts.pending ?? 0) > 0
                ? 'bg-amber-100 text-amber-700'
                : 'bg-[#E8F5EC] text-[#087F5B]'
            }`}
          >
            <Clock className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
        </div>
      )}

      {/* Feedback Banner */}
      {pageBanner && (
        <Alert variant={pageBanner.variant}>
          <div className="flex items-center justify-between gap-3 text-xs">
            <span>{pageBanner.text}</span>
            <button
              type="button"
              onClick={() => setPageBanner(null)}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}

      {/* Backend Advisory Warnings (over-yield / overlapping harvest windows) */}
      {advisoryWarnings.length > 0 && (
        <Alert variant="warning" title="Lưu ý đối soát khối lượng nguồn cung">
          <div className="space-y-1.5 text-xs">
            <ul className="list-disc pl-4 space-y-1">
              {advisoryWarnings.map((warn, idx) => (
                <li key={idx}>{warn}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setAdvisoryWarnings([])}
              className="font-semibold underline cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </Alert>
      )}

      {/* Two Main Tabs ONLY */}
      <div
        role="tablist"
        aria-label="Phân mục hỗ trợ đầu ra"
        className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto whitespace-nowrap"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'listings'}
          onClick={() => handleTabChange('listings')}
          className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'listings'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Tin nguồn cung của tôi</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'matches'}
          onClick={() => handleTabChange('matches')}
          className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'matches'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Nhu cầu thu mua &amp; đối chiếu</span>
        </button>
      </div>

      {/* TAB 1: FARMER HARVEST LISTINGS */}
      {activeTab === 'listings' && (
        <div className="space-y-4">
          {/* Quick status pills (hidden when farmer has 0 listings to avoid clutter) */}
          {(listingCounts.total ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                key: 'all',
                label: `Tất cả (${listingCounts.total ?? 0})`,
                active: moderationFilter === 'ALL' && statusFilter === 'ALL',
                onClick: () => {
                  setModerationFilter('ALL')
                  setStatusFilter('ALL')
                  setListingsPage(1)
                },
              },
              {
                key: 'pending',
                label: `Chờ duyệt (${listingCounts.pending ?? 0})`,
                active: moderationFilter === 'PENDING' && statusFilter === 'ALL',
                onClick: () => {
                  setModerationFilter('PENDING')
                  setStatusFilter('ALL')
                  setListingsPage(1)
                },
              },
              {
                key: 'approved',
                label: `Đã duyệt (${listingCounts.approved ?? 0})`,
                active: moderationFilter === 'APPROVED' && statusFilter === 'ALL',
                onClick: () => {
                  setModerationFilter('APPROVED')
                  setStatusFilter('ALL')
                  setListingsPage(1)
                },
              },
              {
                key: 'closed',
                label: `Đã đóng (${listingCounts.closed ?? 0})`,
                active: moderationFilter === 'ALL' && statusFilter === 'CLOSED',
                onClick: () => {
                  setModerationFilter('ALL')
                  setStatusFilter('CLOSED')
                  setListingsPage(1)
                },
              },
              {
                key: 'cancelled',
                label: `Đã hủy (${listingCounts.cancelled ?? 0})`,
                active: moderationFilter === 'ALL' && statusFilter === 'CANCELLED',
                onClick: () => {
                  setModerationFilter('ALL')
                  setStatusFilter('CANCELLED')
                  setListingsPage(1)
                },
              },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={pill.onClick}
                className={`px-3.5 h-9 rounded-lg text-[13px] transition-colors cursor-pointer ${
                  pill.active
                    ? 'bg-[#E6F3EB] text-[#063D2C] font-semibold border border-[#087F5B]/30'
                    : 'bg-white text-[#52645C] font-medium border border-[#DFE7E2] hover:bg-[#F5F7F6]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
          )}

          {/* Compact Filter Row (shown only when farmer has listings or active filters) */}
          {(listings.length > 0 || moderationFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-white border border-slate-200/90 rounded-[var(--radius-lg,12px)] px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Select
                  aria-label="Lọc theo trạng thái kiểm duyệt"
                  value={moderationFilter}
                  onChange={(e) => {
                    setModerationFilter(e.target.value as HarvestListingModerationStatus | 'ALL')
                    setListingsPage(1)
                  }}
                >
                  <option value="ALL">Tất cả trạng thái duyệt</option>
                  <option value="PENDING">Chờ duyệt</option>
                  <option value="APPROVED">Đã duyệt</option>
                  <option value="REJECTED">Bị từ chối</option>
                  <option value="HIDDEN">Tạm ẩn</option>
                  <option value="FLAGGED">Bị gắn cờ</option>
                </Select>

                <Select
                  aria-label="Lọc theo trạng thái tin"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as HarvestListingBusinessStatus | 'ALL')
                    setListingsPage(1)
                  }}
                >
                  <option value="ALL">Tất cả trạng thái tin</option>
                  <option value="AVAILABLE">Đang mở kết nối</option>
                  <option value="PARTIALLY_COMMITTED">Cam kết một phần</option>
                  <option value="FULLY_COMMITTED">Đã cam kết đủ</option>
                  <option value="CLOSED">Đã đóng</option>
                  <option value="CANCELLED">Đã hủy</option>
                </Select>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {(moderationFilter !== 'ALL' || statusFilter !== 'ALL') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setModerationFilter('ALL')
                      setStatusFilter('ALL')
                      setListingsPage(1)
                    }}
                  >
                    Xóa lọc
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={fetchListings}
                  disabled={loadingListings}
                  icon={<RotateCw className={`w-3.5 h-3.5 ${loadingListings ? 'animate-spin' : ''}`} />}
                >
                  Tải lại
                </Button>
              </div>
            </div>
          )}

          {listingsError && (
            <Alert variant="error" title="Không thể tải danh sách tin nguồn cung">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span>{listingsError}</span>
                <Button size="sm" variant="secondary" onClick={fetchListings}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingListings ? (
            <div className="space-y-3" aria-label="Đang tải tin nguồn cung">
              <Skeleton variant="rectangular" height={124} />
              <Skeleton variant="rectangular" height={124} />
            </div>
          ) : listings.length === 0 && !listingsError ? (
            <div className="rounded-[var(--radius-lg,12px)] border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-emerald-50 text-[var(--color-brand-primary)] flex items-center justify-center mx-auto">
                <Package className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-base font-bold text-slate-900">
                  {moderationFilter !== 'ALL' || statusFilter !== 'ALL'
                    ? 'Không có tin nguồn cung phù hợp bộ lọc'
                    : 'Bạn chưa đăng tin nguồn cung nào'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {eligibleSeasons.length === 0
                    ? 'Bạn cần có ít nhất một mùa vụ đang hoạt động trước khi đăng nguồn cung.'
                    : 'Đăng tin nguồn cung dự kiến từ mùa vụ để Quản trị viên kiểm duyệt và kết nối đầu ra với thương nhân.'}
                </p>
              </div>
              <div className="pt-1 flex justify-center gap-2">
                {moderationFilter !== 'ALL' || statusFilter !== 'ALL' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setModerationFilter('ALL')
                      setStatusFilter('ALL')
                    }}
                  >
                    Xóa bộ lọc
                  </Button>
                ) : eligibleSeasons.length === 0 ? (
                  <Link to="/farmer/seasons?tab=create">
                    <Button variant="primary" size="sm" icon={<Calendar className="w-4 h-4" />}>
                      Tạo mùa vụ
                    </Button>
                  </Link>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Plus className="w-4 h-4" />}
                    onClick={() => openCreateModal()}
                  >
                    Đăng nguồn cung đầu tiên
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {listings.map((item) => {
                const modMeta = MODERATION_BADGE[item.moderation_status]
                const statusMeta = BUSINESS_STATUS_BADGE[item.status]
                const committed = Number(item.committed_quantity_kg || 0)
                const reserved = Number(item.reserved_quantity_kg || 0)
                const hasCommitments = committed > 0 || reserved > 0
                const isTerminal = item.status === 'CLOSED' || item.status === 'CANCELLED'
                const isAdminLocked =
                  item.moderation_status === 'HIDDEN' || item.moderation_status === 'FLAGGED'
                const canEdit = !isTerminal && !isAdminLocked
                const canClose = !isTerminal
                const canCancel = !isTerminal && !hasCommitments
                const historyOpen = Boolean(expandedHistoryIds[item.id])
                const cropSlug = resolveListingCropSlug(item.crop_season?.crop_name)
                const isMenuOpen = openMenuListingId === item.id

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200/90 bg-white hover:border-[#087F5B]/50 shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-4 sm:p-5 space-y-3.5 transition-colors duration-150"
                  >
                    {/* Main Horizontal Band: Left (Supply Identity) | Middle (3 Key Metrics) | Right (Actions) */}
                    <div className="flex flex-col xl:flex-row xl:items-center gap-4">
                      {/* 1. Left: Icon + Status Badges + Title + Production Area (flexes naturally) */}
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-2xl bg-[#FAFAF7] border border-emerald-900/10 flex items-center justify-center shrink-0 mt-0.5">
                          {cropSlug ? (
                            <CropCatalogIcon slug={cropSlug} className="w-8 h-8" />
                          ) : (
                            <Package className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
                          )}
                        </div>

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={modMeta.variant} size="sm">
                              {modMeta.label}
                            </Badge>
                            <Badge variant={statusMeta.variant} size="sm">
                              {statusMeta.label}
                            </Badge>
                            {item.public_stats_consent && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#063D2C] bg-[#E8F5EC] border border-[#B7DFC4] px-2 py-0.5 rounded-full">
                                <ShieldCheck className="w-3 h-3 text-[#087F5B] shrink-0" aria-hidden="true" />
                                <span>Lên bản đồ</span>
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-slate-400">{item.code}</span>
                          </div>

                          <h2 className="font-heading text-base sm:text-[17px] font-bold text-[#063D2C] leading-snug">
                            {item.crop_season
                              ? `${item.crop_season.crop_name} (${item.crop_season.variety}) — ${item.crop_season.season_name}`
                              : `Mùa vụ #${item.crop_season_id}`}
                          </h2>

                          {item.production_area && (
                            <p className="text-xs text-slate-600 inline-flex items-center gap-1.5 flex-wrap">
                              <Trees className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                              <span className="font-medium text-slate-700">
                                {item.production_area.name}
                              </span>
                              {item.production_area.province_name && (
                                <span>· {item.production_area.province_name}</span>
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 2. Middle: 3 Compact Key Metrics (proportional, no forced equal stretch) */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 xl:flex xl:items-center gap-3 xl:gap-0 rounded-xl bg-[#FAFAF7] border border-slate-200/80 px-3.5 py-2.5 xl:divide-x xl:divide-slate-200/80 shrink-0">
                        <div className="xl:pr-4 min-w-[116px]">
                          <span className="text-[11px] font-medium text-slate-500 block">
                            Lượng cung ứng
                          </span>
                          <strong className="font-heading text-base sm:text-[17px] font-extrabold text-[#063D2C] tabular-nums block leading-tight mt-0.5">
                            {formatKgValue(item.expected_quantity_kg)}
                          </strong>
                          {item.crop_season?.expected_yield_kg && (
                            <span className="block text-[11px] text-slate-500 mt-0.5 tabular-nums">
                              Cả vụ: {formatKgValue(item.crop_season.expected_yield_kg)}
                            </span>
                          )}
                        </div>

                        <div className="xl:px-4 min-w-[118px]">
                          <span className="text-[11px] font-medium text-slate-500 block">
                            Thu hoạch dự kiến
                          </span>
                          <strong className="font-heading text-sm sm:text-[15px] font-bold text-[#063D2C] tabular-nums block leading-tight mt-0.5">
                            {item.expected_harvest_date ? formatViDate(item.expected_harvest_date) : '—'}
                          </strong>
                          <span className="block text-[11px] text-slate-500 mt-0.5">
                            Dao động ± {item.harvest_window_days} ngày
                          </span>
                        </div>

                        <div className="xl:pl-4 min-w-[128px] xl:max-w-[200px]">
                          <span className="text-[11px] font-medium text-slate-500 block">
                            Giá tham khảo
                          </span>
                          {item.reference_price ? (
                            <div className="mt-0.5 leading-tight">
                              <strong
                                className="font-heading text-sm sm:text-[15px] font-bold text-[#063D2C] block truncate"
                                title={item.reference_price}
                              >
                                {item.reference_price}
                              </strong>
                              {isPureNumericPriceWithoutUnit(item.reference_price) && (
                                <span className="block text-[11px] text-amber-700 mt-0.5">
                                  (chưa ghi đơn vị)
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="block text-sm font-medium text-slate-500 mt-0.5">
                              Thỏa thuận
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 3. Right: Compact Actions (Chỉnh sửa + Overflow Menu) */}
                      <div className="flex items-center justify-end gap-2 shrink-0">
                        {canEdit && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<Edit3 className="w-3.5 h-3.5" />}
                            onClick={() => openEditModal(item)}
                            className="min-h-[38px] px-3 rounded-xl text-xs sm:text-sm"
                          >
                            {item.moderation_status === 'REJECTED' ? 'Sửa & gửi lại' : 'Chỉnh sửa'}
                          </Button>
                        )}

                        {(canClose || canCancel) && (
                          <div
                            ref={isMenuOpen ? listingMenuRef : undefined}
                            className="relative"
                          >
                            <button
                              type="button"
                              aria-label={`Thao tác đóng hoặc hủy tin ${item.code}`}
                              aria-expanded={isMenuOpen}
                              onClick={() =>
                                setOpenMenuListingId((prev) => (prev === item.id ? null : item.id))
                              }
                              className="w-[38px] h-[38px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-[#063D2C] inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                            </button>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-20"
                              >
                                {canClose && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuListingId(null)
                                      setStatusActionTarget({
                                        listing: item,
                                        targetStatus: 'CLOSED',
                                      })
                                    }}
                                    className="w-full min-h-[38px] flex items-center gap-2 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer text-left"
                                  >
                                    <Lock className="w-4 h-4 text-slate-400" aria-hidden="true" />
                                    <span>Đóng tin</span>
                                  </button>
                                )}
                                {canCancel && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuListingId(null)
                                      setStatusActionTarget({
                                        listing: item,
                                        targetStatus: 'CANCELLED',
                                      })
                                    }}
                                    className="w-full min-h-[38px] flex items-center gap-2 px-3.5 py-2 text-sm text-red-600 hover:bg-red-50 cursor-pointer text-left"
                                  >
                                    <XCircle className="w-4 h-4" aria-hidden="true" />
                                    <span>Hủy tin</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Rejection Reason Callout */}
                    {item.moderation_status === 'REJECTED' && item.moderation_note && (
                      <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-900 space-y-0.5">
                        <div className="font-semibold">Lý do từ chối:</div>
                        <p className="text-red-800">{item.moderation_note}</p>
                      </div>
                    )}

                    {/* Compact Secondary Footer Strip: Packaging Spec + Commitments + Collapsible Moderation History */}
                    <div className="pt-2.5 border-t border-slate-100 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 text-slate-600">
                          <span className="truncate max-w-full" title={item.packaging_spec}>
                            <span className="text-slate-500">Quy cách:</span>{' '}
                            <strong className="font-semibold text-[#063D2C]">
                              {item.packaging_spec}
                            </strong>
                          </span>

                          {hasCommitments && (
                            <span className="inline-flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 text-amber-900 font-medium tabular-nums">
                                Cam kết {formatKgValue(committed)} · Giữ chỗ {formatKgValue(reserved)} · Còn{' '}
                                {formatKgValue(item.available_quantity_kg)}
                              </span>
                              <Link
                                to="/farmer/proposals"
                                className="font-semibold text-[#087F5B] hover:underline whitespace-nowrap"
                              >
                                Xem đề nghị &amp; thỏa thuận →
                              </Link>
                            </span>
                          )}
                        </div>

                        {item.moderation_history.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistoryIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#087F5B] cursor-pointer shrink-0"
                          >
                            <History className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lịch sử kiểm duyệt ({item.moderation_history.length})</span>
                            {historyOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>

                      {historyOpen && item.moderation_history.length > 0 && (
                        <ul className="pl-4 border-l-2 border-emerald-200 space-y-1.5 text-xs text-slate-600 pt-1">
                          {item.moderation_history.map((log) => (
                            <li key={log.id}>
                              <span className="font-semibold text-[#063D2C]">
                                {HISTORY_ACTION_LABELS[log.action] ?? log.action}
                              </span>
                              {log.created_at && (
                                <span className="text-slate-400"> · {formatDateTime(log.created_at)}</span>
                              )}
                              <p className="text-slate-600">{log.reason}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {!loadingListings && !listingsError && listingsMeta && listingsMeta.last_page > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg,12px)] border border-[var(--color-border-default)] bg-white px-4 py-3 text-xs text-[var(--color-text-muted)] shadow-[var(--shadow-subtle)]">
              <span>
                Trang <strong>{listingsMeta.current_page}</strong> / {listingsMeta.last_page} (Tổng{' '}
                {listingsMeta.total} tin nguồn cung)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={listingsMeta.current_page <= 1}
                  onClick={() => setListingsPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={listingsMeta.current_page >= listingsMeta.last_page}
                  onClick={() => setListingsPage((p) => p + 1)}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BUYER DEMANDS & SEASON MATCHING (Preserved Stage 3 functionality) */}
      {activeTab === 'matches' && (
        <div className="space-y-5">
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
            {matchDisclaimer ||
              'Gợi ý đối chiếu tham khảo giữa mùa vụ của bạn và các nhu cầu thu mua đã được duyệt, không phải đơn đặt hàng tự động.'}
          </p>

          <Card className="border border-slate-200 bg-white">
            <CardContent className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-9">
                <Select
                  label="Lọc gợi ý theo mùa vụ của bạn"
                  value={selectedMatchSeasonId}
                  onChange={(e) => setSelectedMatchSeasonId(e.target.value)}
                >
                  <option value="">Tất cả mùa vụ đang hoạt động ({eligibleSeasons.length})</option>
                  {eligibleSeasons.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.season_name} ({s.crop_name} • {formatViDate(s.expected_harvest_start)} –{' '}
                      {formatViDate(s.expected_harvest_end)})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="md:col-span-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={loadMatchingAndDemands}
                  disabled={loadingMatches}
                  icon={<RotateCw className={`w-3.5 h-3.5 ${loadingMatches ? 'animate-spin' : ''}`} />}
                  className="w-full justify-center"
                >
                  Đối chiếu lại
                </Button>
              </div>
            </CardContent>
          </Card>

          {matchesError && (
            <Alert variant="error">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>{matchesError}</span>
                <Button size="sm" variant="secondary" onClick={loadMatchingAndDemands}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          )}

          {loadingMatches ? (
            <div className="space-y-3">
              <Skeleton variant="rectangular" height={110} />
              <Skeleton variant="rectangular" height={110} />
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Gợi ý phù hợp với mùa vụ của bạn ({matches.length})
                </h2>

                {matches.length === 0 ? (
                  <div className="rounded-[var(--radius-lg,12px)] border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-600 space-y-2">
                    <p className="font-semibold text-slate-800">
                      Chưa tìm thấy nhu cầu thu mua đã duyệt nào khớp với mùa vụ hiện tại của bạn.
                    </p>
                    <p>
                      Bạn có thể xem toàn bộ nhu cầu thu mua đã duyệt bên dưới hoặc cập nhật thông tin mùa vụ.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {matches.map((item) => (
                      <Card
                        key={`${item.crop_season.id}-${item.buyer_demand.id}`}
                        className="border border-emerald-200 bg-white"
                      >
                        <CardContent className="p-4 space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant={
                                item.match_level === 'HIGH'
                                  ? 'success'
                                  : item.match_level === 'MEDIUM'
                                    ? 'info'
                                    : 'neutral'
                              }
                              size="sm"
                            >
                              Độ phù hợp: {item.match_score}/100
                            </Badge>
                            <span className="font-mono text-slate-500">
                              {item.buyer_demand.code}
                            </span>
                            <h3 className="font-bold text-sm text-slate-900">
                              {item.buyer_demand.title}
                            </h3>
                          </div>
                          <div className="text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" />
                              {item.buyer_demand.buyer_organization.display_name}
                            </span>
                            <span>
                              <strong>Mùa vụ:</strong> {item.crop_season.season_name}
                            </span>
                            <span>
                              <strong>Cần thu mua:</strong>{' '}
                              {formatKgValue(item.buyer_demand.required_quantity_kg)}
                            </span>
                            <span>
                              <strong>Thời gian cần:</strong>{' '}
                              {formatViDate(item.buyer_demand.needed_from_date)} –{' '}
                              {formatViDate(item.buyer_demand.needed_to_date)}
                            </span>
                          </div>
                          {item.match_reasons.length > 0 && (
                            <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                              {item.match_reasons.map((reason, idx) => (
                                <li key={idx}>{reason}</li>
                              ))}
                            </ul>
                          )}
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              icon={<Send className="w-3.5 h-3.5" />}
                              onClick={() => openQuoteModal(item.buyer_demand)}
                              data-testid={`send-quote-match-btn-${item.buyer_demand.id}`}
                            >
                              Gửi báo giá
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              icon={<Eye className="w-3.5 h-3.5" />}
                              onClick={() =>
                                setDetailDemandModal({
                                  demand: item.buyer_demand,
                                  matchedSeasonId: String(item.crop_season.id),
                                  matchedSeasonName: item.crop_season.season_name,
                                })
                              }
                            >
                              Xem chi tiết nhu cầu
                            </Button>
                            {eligibleSeasons.length > 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                icon={<Plus className="w-3.5 h-3.5" />}
                                onClick={() => openCreateModal(String(item.crop_season.id))}
                              >
                                Đăng nguồn cung cho vụ này
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-4 border-t border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  Nhu cầu thu mua đã duyệt còn hiệu lực ({approvedDemands.length})
                </h2>
                {approvedDemands.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa có nhu cầu thu mua nào được Quản trị viên duyệt và còn hiệu lực.
                  </p>
                ) : (
                  <div className="rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white divide-y divide-slate-100">
                    {approvedDemands.map((d) => (
                      <div key={d.id} className="p-4 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[11px] text-slate-500">{d.code}</span>
                            <h3 className="font-bold text-sm text-slate-900">{d.title}</h3>
                          </div>
                          <Badge variant="success" size="sm">
                            Đang mở
                          </Badge>
                        </div>
                        <div className="text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                          <span>
                            <strong>Đơn vị:</strong> {d.buyer_organization.display_name}
                          </span>
                          <span>
                            <strong>Nông sản:</strong> {d.crop_name}
                            {d.variety ? ` (${d.variety})` : ''} • {formatKgValue(d.required_quantity_kg)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <MapPin className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" />
                            {d.commune?.name
                              ? `${d.commune.name}, ${d.province?.name || ''}`
                              : d.province?.name || 'Khu vực Nam Bộ'}
                          </span>
                          <span>
                            <strong>Thời gian:</strong> {formatViDate(d.needed_from_date)} –{' '}
                            {formatViDate(d.needed_to_date)}
                          </span>
                        </div>
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            icon={<Send className="w-3.5 h-3.5" />}
                            onClick={() => openQuoteModal(d)}
                            data-testid={`send-quote-demand-btn-${d.id}`}
                          >
                            Gửi báo giá
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            icon={<Eye className="w-3.5 h-3.5" />}
                            onClick={() => setDetailDemandModal({ demand: d })}
                          >
                            Xem chi tiết
                          </Button>
                          {eligibleSeasons.length > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              icon={<Plus className="w-3.5 h-3.5" />}
                              onClick={() => openCreateModal()}
                            >
                              Đăng nguồn cung
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Create / Edit Listing Modal */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={() => !submittingForm && setIsFormModalOpen(false)}
        title={
          editingListing
            ? `Chỉnh sửa tin nguồn cung (${editingListing.code})`
            : 'Đăng tin nguồn cung dự kiến'
        }
        size="lg"
      >
        <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
          {editingListing?.moderation_status === 'APPROVED' && (
            <Alert variant="warning" title="Lưu ý kiểm duyệt lại">
              <p className="text-xs">
                Thay đổi thông tin của tin đã duyệt sẽ chuyển tin về trạng thái{' '}
                <strong>Chờ duyệt</strong> và tạm ngừng hiển thị cho thương nhân đến khi Quản trị viên duyệt lại.
              </p>
            </Alert>
          )}

          {editingListing?.moderation_status === 'REJECTED' && editingListing.moderation_note && (
            <Alert variant="error" title="Lý do bị từ chối trước đó">
              <p className="text-xs">{editingListing.moderation_note}</p>
            </Alert>
          )}

          {formSubmitError && (
            <Alert variant="error">
              <p className="text-xs">{formSubmitError}</p>
            </Alert>
          )}

          {eligibleSeasons.length === 0 && !editingListing ? (
            <Alert variant="info" title="Chưa có mùa vụ khả dụng">
              <div className="space-y-2 text-xs">
                <p>
                  Bạn cần tạo ít nhất một mùa vụ ở trạng thái Lập kế hoạch, Đang canh tác hoặc Đang thu hoạch trước khi đăng tin nguồn cung.
                </p>
                <Link to="/farmer/seasons?tab=create">
                  <Button variant="primary" size="sm">
                    Đi tới Quản lý mùa vụ
                  </Button>
                </Link>
              </div>
            </Alert>
          ) : (
            <>
              <div>
                <Select
                  label="Mùa vụ canh tác"
                  required
                  value={formState.crop_season_id}
                  onChange={(e) => handleSeasonSelectChange(e.target.value)}
                  disabled={submittingForm || editingCommittedFloor > 0}
                  error={formErrors.crop_season_id}
                >
                  <option value="">-- Chọn mùa vụ thuộc quyền sở hữu --</option>
                  {(editingCommittedFloor > 0 && selectedFormSeason
                    ? [selectedFormSeason]
                    : eligibleSeasons
                  ).map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.season_name} — {s.crop_name} ({s.variety})
                    </option>
                  ))}
                </Select>
                {editingCommittedFloor > 0 && (
                  <p className="text-[11px] text-amber-800 mt-1">
                    Không thể đổi mùa vụ liên kết vì tin đã có khối lượng cam kết hoặc giữ chỗ.
                  </p>
                )}
              </div>

              {selectedFormSeason && (
                <div className="rounded-[var(--radius-md,8px)] bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    <strong>Vùng trồng:</strong>{' '}
                    {selectedFormSeason.production_area?.name || '—'}
                  </span>
                  <span>
                    <strong>Cây trồng:</strong> {selectedFormSeason.crop_name} (
                    {selectedFormSeason.variety})
                  </span>
                  <span>
                    <strong>Sản lượng ước tính cả vụ (tham chiếu):</strong>{' '}
                    {selectedFormSeason.expected_yield_kg
                      ? formatKgValue(selectedFormSeason.expected_yield_kg)
                      : 'Chưa ước tính'}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <Input
                    id="listing-expected-qty-input"
                    label="Khối lượng dự kiến cung ứng (kg)"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    required
                    placeholder="VD: 3000 hoặc 3000.5"
                    value={formState.expected_quantity_kg}
                    onChange={(e) => {
                      setFormState((p) => ({ ...p, expected_quantity_kg: e.target.value }))
                      setFormErrors((p) => ({ ...p, expected_quantity_kg: '' }))
                    }}
                    disabled={submittingForm}
                    error={formErrors.expected_quantity_kg}
                  />
                  {editingCommittedFloor > 0 && (
                    <p className="text-[11px] text-amber-800 mt-1">
                      Tối thiểu {formatKgValue(editingCommittedFloor)} (đã cam kết/giữ chỗ).
                    </p>
                  )}
                </div>

                <Input
                  label="Ngày thu hoạch dự kiến"
                  type="date"
                  required
                  value={formState.expected_harvest_date}
                  onChange={(e) => {
                    setFormState((p) => ({ ...p, expected_harvest_date: e.target.value }))
                    setFormErrors((p) => ({ ...p, expected_harvest_date: '' }))
                  }}
                  disabled={submittingForm}
                  error={formErrors.expected_harvest_date}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  id="listing-harvest-window-input"
                  label="Dao động thu hoạch (± ngày)"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={formState.harvest_window_days}
                  onChange={(e) => {
                    setFormState((p) => ({ ...p, harvest_window_days: e.target.value }))
                    setFormErrors((p) => ({ ...p, harvest_window_days: '' }))
                  }}
                  disabled={submittingForm}
                  error={formErrors.harvest_window_days}
                />

                <Input
                  label="Giá tham khảo (không bắt buộc)"
                  type="text"
                  maxLength={100}
                  placeholder="VD: 25.000 đ/kg hoặc 35.000 - 40.000 đ/kg"
                  helperText="Ghi rõ đơn vị (ví dụ: đ/kg) để thương nhân không hiểu nhầm."
                  value={formState.reference_price}
                  onChange={(e) => {
                    setFormState((p) => ({ ...p, reference_price: e.target.value }))
                    setFormErrors((p) => ({ ...p, reference_price: '' }))
                  }}
                  disabled={submittingForm}
                  error={formErrors.reference_price}
                />
              </div>

              <Input
                label="Quy cách đóng gói / thu hoạch"
                type="text"
                required
                maxLength={255}
                placeholder="VD: Thùng carton 18kg lót xốp, hoặc sọt nhựa tại vườn"
                value={formState.packaging_spec}
                onChange={(e) => {
                  setFormState((p) => ({ ...p, packaging_spec: e.target.value }))
                  setFormErrors((p) => ({ ...p, packaging_spec: '' }))
                }}
                disabled={submittingForm}
                error={formErrors.packaging_spec}
              />

              {/* Concise Disclosure Scope & Consent Box */}
              <div className="rounded-[var(--radius-md,8px)] border border-emerald-200/90 bg-emerald-50/50 p-3 space-y-2 text-xs">
                <p className="text-slate-700 leading-relaxed flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Sau khi duyệt, tin hiển thị cho Thương nhân đã đăng nhập. <strong>SĐT, Zalo và GPS vườn luôn được giữ kín</strong> cho đến khi hai bên xác nhận thỏa thuận.
                  </span>
                </p>
                <label
                  htmlFor="listing-public-stats-consent"
                  className="flex items-start gap-2.5 pt-2 border-t border-emerald-200/70 cursor-pointer select-none"
                >
                  <input
                    id="listing-public-stats-consent"
                    data-testid="listing-public-stats-consent"
                    type="checkbox"
                    checked={formState.public_stats_consent}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, public_stats_consent: e.target.checked }))
                    }
                    disabled={submittingForm}
                    className="mt-0.5 w-4 h-4 rounded border-emerald-400 text-[#087F5B] focus:ring-[#087F5B]"
                  />
                  <span className="text-slate-800 leading-relaxed">
                    Đồng ý gộp sản lượng tin này vào{' '}
                    <strong>Bản đồ nông nghiệp công khai cấp tỉnh</strong> sau khi duyệt (không lộ SĐT hay GPS).{' '}
                    <Link
                      to="/map"
                      className="font-semibold text-[#087F5B] hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Xem bản đồ →
                    </Link>
                  </span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={submittingForm}
                  onClick={() => setIsFormModalOpen(false)}
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={submittingForm}
                  disabled={submittingForm}
                >
                  {editingListing ? 'Lưu thay đổi' : 'Gửi chờ duyệt'}
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* Buyer Demand Detail Modal (Tab 2) */}
      <Modal
        isOpen={Boolean(detailDemandModal)}
        onClose={() => setDetailDemandModal(null)}
        title={
          detailDemandModal
            ? `Chi tiết nhu cầu thu mua (${detailDemandModal.demand.code})`
            : 'Chi tiết nhu cầu thu mua'
        }
        size="lg"
      >
        {detailDemandModal && (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="space-y-1 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  {detailDemandModal.demand.code}
                </span>
                <Badge variant="success" size="sm">
                  Đang mở
                </Badge>
              </div>
              <h3 className="font-heading font-bold text-base text-slate-900">
                {detailDemandModal.demand.title}
              </h3>
              <p className="text-xs text-slate-600">
                Đơn vị thu mua:{' '}
                <strong className="text-slate-900">
                  {detailDemandModal.demand.buyer_organization.display_name}
                </strong>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="text-slate-500">Nông sản cần thu mua</div>
                <div className="font-semibold text-slate-900">
                  {detailDemandModal.demand.crop_name}
                  {detailDemandModal.demand.variety ? ` (${detailDemandModal.demand.variety})` : ''}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-emerald-50/70 border border-emerald-200 space-y-1">
                <div className="text-emerald-900">Sản lượng dự kiến cần mua</div>
                <div className="font-bold text-emerald-800">
                  {formatKgValue(detailDemandModal.demand.required_quantity_kg)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-slate-200/80 space-y-1">
                <div className="text-slate-500">Thời gian cần hàng</div>
                <div className="font-medium text-slate-900">
                  {formatViDate(detailDemandModal.demand.needed_from_date)} –{' '}
                  {formatViDate(detailDemandModal.demand.needed_to_date)}
                </div>
              </div>
              <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-slate-200/80 space-y-1">
                <div className="text-slate-500">Khu vực ưu tiên</div>
                <div className="font-medium text-slate-900">
                  {detailDemandModal.demand.commune?.name
                    ? `${detailDemandModal.demand.commune.name}, ${detailDemandModal.demand.province?.name || ''}`
                    : detailDemandModal.demand.province?.name || 'Toàn khu vực Nam Bộ'}
                </div>
              </div>
              {detailDemandModal.demand.quality_requirements && (
                <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-slate-200/80 space-y-1 sm:col-span-2">
                  <div className="text-slate-500">Yêu cầu chất lượng / phân loại</div>
                  <div className="text-slate-800">{detailDemandModal.demand.quality_requirements}</div>
                </div>
              )}
              {detailDemandModal.demand.notes && (
                <div className="p-3 rounded-[var(--radius-md,8px)] bg-white border border-slate-200/80 space-y-1 sm:col-span-2">
                  <div className="text-slate-500">Ghi chú thêm</div>
                  <div className="text-slate-800">{detailDemandModal.demand.notes}</div>
                </div>
              )}
            </div>

            <div className="flex items-start gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-[var(--radius-md,8px)] px-3 py-2.5">
              <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Thông tin liên hệ trực tiếp của thương nhân chỉ được mở sau khi thương nhân gửi đề nghị thu mua cho nguồn cung của bạn và hai bên cùng xác nhận thỏa thuận.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDetailDemandModal(null)}
              >
                Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={<Send className="w-3.5 h-3.5" />}
                onClick={() => {
                  const targetDemand = detailDemandModal.demand
                  setDetailDemandModal(null)
                  openQuoteModal(targetDemand)
                }}
              >
                Gửi báo giá ngay
              </Button>
              {eligibleSeasons.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => {
                    const seasonId = detailDemandModal.matchedSeasonId
                    setDetailDemandModal(null)
                    openCreateModal(seasonId)
                  }}
                >
                  {detailDemandModal.matchedSeasonName
                    ? `Đăng nguồn cung (${detailDemandModal.matchedSeasonName})`
                    : 'Đăng nguồn cung phù hợp'}
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Farmer Proactive Quote Modal (Farmer -> Buyer Demand) */}
      <Modal
        isOpen={Boolean(quoteDemandModal)}
        onClose={() => !submittingQuote && setQuoteDemandModal(null)}
        title="Gửi báo giá tới thương nhân"
        size="lg"
      >
        {quoteDemandModal && (
          <form onSubmit={handleSubmitFarmerQuote} noValidate className="space-y-4 text-xs sm:text-sm">
            <div className="rounded-xl bg-[#FAFAF7] border border-slate-200/80 p-3.5 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-500">{quoteDemandModal.code}</span>
                <Badge variant="success" size="sm">
                  {quoteDemandModal.crop_name}
                </Badge>
              </div>
              <div className="font-bold text-sm text-[#063D2C]">{quoteDemandModal.title}</div>
              <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <strong>Thương nhân:</strong> {quoteDemandModal.buyer_organization.display_name}
                </span>
                <span>
                  <strong>Cần mua:</strong> {formatKgValue(quoteDemandModal.required_quantity_kg)}
                </span>
                {quoteDemandModal.reference_price && (
                  <span>
                    <strong>Giá tham khảo:</strong> {quoteDemandModal.reference_price}
                  </span>
                )}
              </div>
            </div>

            {quoteSubmitError && <Alert variant="error">{quoteSubmitError}</Alert>}

            {matchingQuoteListings.length === 0 ? (
              <div className="space-y-3">
                <Alert variant="warning" title="Chưa có tin nguồn cung khớp loại cây trồng">
                  Để gửi báo giá cho nhu cầu <strong>{quoteDemandModal.crop_name}</strong>, bạn cần có
                  ít nhất một tin nguồn cung <strong>{quoteDemandModal.crop_name}</strong> đã được
                  Quản trị viên duyệt công bố và còn khối lượng khả dụng.
                </Alert>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setQuoteDemandModal(null)}
                  >
                    Đóng
                  </Button>
                  {eligibleSeasons.length > 0 && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setQuoteDemandModal(null)
                        openCreateModal()
                      }}
                    >
                      Đăng tin nguồn cung mới
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <Select
                  id="farmer-quote-listing-id"
                  label={`Chọn tin nguồn cung ${quoteDemandModal.crop_name} đã duyệt`}
                  value={quoteListingId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    setQuoteListingId(nextId)
                    const picked = matchingQuoteListings.find((l) => String(l.id) === nextId)
                    if (picked) {
                      const sug = Math.min(
                        Number(picked.available_quantity_kg || 0),
                        Number(quoteDemandModal.required_quantity_kg || 0),
                      )
                      if (sug > 0) setQuoteQuantityKg(String(sug))
                    }
                    setQuoteErrors((prev) => ({ ...prev, listing_id: '' }))
                  }}
                  error={quoteErrors.listing_id}
                  required
                >
                  {matchingQuoteListings.map((l) => (
                    <option key={l.id} value={String(l.id)}>
                      {l.code} · {l.crop_season?.crop_name}
                      {l.crop_season?.variety ? ` (${l.crop_season.variety})` : ''} · Còn khả dụng{' '}
                      {formatKgValue(l.available_quantity_kg)}
                    </option>
                  ))}
                </Select>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Input
                    id="farmer-quote-quantity"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={selectedQuoteListing ? Number(selectedQuoteListing.available_quantity_kg) : undefined}
                    label="Khối lượng báo giá (kg)"
                    value={quoteQuantityKg}
                    onChange={(e) => {
                      setQuoteQuantityKg(e.target.value)
                      setQuoteErrors((prev) => ({ ...prev, proposed_quantity_kg: '' }))
                    }}
                    helperText={
                      selectedQuoteListing
                        ? `Tối đa khả dụng: ${formatKgValue(selectedQuoteListing.available_quantity_kg)}`
                        : undefined
                    }
                    error={quoteErrors.proposed_quantity_kg}
                    required
                  />

                  <Input
                    id="farmer-quote-price"
                    type="text"
                    label="Giá chào bán (kèm đơn vị)"
                    placeholder="Ví dụ: 75.000 đ/kg"
                    value={quotePrice}
                    onChange={(e) => {
                      setQuotePrice(e.target.value)
                      setQuoteErrors((prev) => ({ ...prev, proposed_price: '' }))
                    }}
                    error={quoteErrors.proposed_price}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Input
                    id="farmer-quote-pickup-date"
                    type="date"
                    label="Ngày giao nhận dự kiến"
                    value={quotePickupDate}
                    onChange={(e) => {
                      setQuotePickupDate(e.target.value)
                      setQuoteErrors((prev) => ({ ...prev, pickup_date: '' }))
                    }}
                    error={quoteErrors.pickup_date}
                    required
                  />

                  <Select
                    id="farmer-quote-pickup-method"
                    label="Phương thức giao nhận"
                    value={quotePickupMethod}
                    onChange={(e) => setQuotePickupMethod(e.target.value as ProposalPickupMethod)}
                  >
                    <option value="AT_FARM">Thu mua tại vườn</option>
                    <option value="AT_COLLECTION_POINT">Giao tại điểm tập kết</option>
                  </Select>
                </div>

                <Textarea
                  id="farmer-quote-note"
                  label="Ghi chú gửi thương nhân (không bắt buộc)"
                  rows={2}
                  value={quoteNote}
                  onChange={(e) => setQuoteNote(e.target.value)}
                  placeholder="Ví dụ: Hàng cắt chín cây, đóng thùng carton 10kg sẵn tại vườn..."
                />

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={submittingQuote}
                    onClick={() => setQuoteDemandModal(null)}
                  >
                    Hủy
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={submittingQuote}
                    disabled={submittingQuote}
                    icon={<Send className="w-3.5 h-3.5" />}
                    data-testid="submit-farmer-quote-btn"
                  >
                    Gửi báo giá
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </Modal>

      {/* Close / Cancel Status Confirmation Modal */}
      <Modal
        isOpen={Boolean(statusActionTarget)}
        onClose={() => !updatingStatus && setStatusActionTarget(null)}
        title={
          statusActionTarget?.targetStatus === 'CLOSED'
            ? `Đóng tin nguồn cung ${statusActionTarget.listing.code}`
            : `Hủy tin nguồn cung ${statusActionTarget?.listing.code ?? ''}`
        }
        size="sm"
      >
        {statusActionTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 text-xs text-slate-700">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                {statusActionTarget.targetStatus === 'CLOSED'
                  ? 'Khi đóng tin, tin nguồn cung sẽ ngừng hiển thị với thương nhân mới. Thao tác này không thể hoàn tác.'
                  : 'Khi hủy tin, tin nguồn cung sẽ bị hủy và không thể chỉnh sửa hay mở lại.'}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={updatingStatus}
                onClick={() => setStatusActionTarget(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant={statusActionTarget.targetStatus === 'CANCELLED' ? 'destructive' : 'primary'}
                size="sm"
                loading={updatingStatus}
                disabled={updatingStatus}
                onClick={handleConfirmStatusChange}
              >
                {statusActionTarget.targetStatus === 'CLOSED' ? 'Xác nhận đóng tin' : 'Xác nhận hủy tin'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default FarmerOutputSupportPage
