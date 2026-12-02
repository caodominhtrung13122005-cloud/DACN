import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  ClipboardList,
  Handshake,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Sprout,
  Trees,
  TrendingUp,
  UserCheck,
  Zap,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { useAuth } from '../../features/auth'
import {
  SEASON_STATUS_DISPLAY,
  formatViDate,
} from '../../features/farming/constants/farmerLabels'
import type { ApiCropSeason, SeasonStatus } from '../../features/farming/types/apiContract'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { farmerHarvestListingService } from '../../services/api/farmerHarvestListingService'
import { productionAreaService } from '../../services/api/productionAreaService'
import { formatKgValue } from '../../utils/apiError'

const MAX_SEASON_FETCH_PAGES = 5
const DISPLAY_SEASON_LIMIT = 4

const SEASON_PRIORITY_RANK: Record<SeasonStatus, number> = {
  ACTIVE: 1,
  HARVESTING: 2,
  PLANNING: 3,
  COMPLETED: 4,
  CANCELLED: 5,
}

const ACTIVE_TRACKED_STATUSES: ReadonlySet<SeasonStatus> = new Set([
  'ACTIVE',
  'HARVESTING',
  'PLANNING',
])

function formatHarvestWindow(
  start: string | null | undefined,
  end: string | null | undefined,
): string | null {
  const startStr = start ? formatViDate(start) : null
  const endStr = end ? formatViDate(end) : null
  if (startStr && endStr) return `${startStr} – ${endStr}`
  if (startStr) return startStr
  if (endStr) return endStr
  return null
}

function selectPrioritizedSeasons(allSeasons: ApiCropSeason[]): {
  items: ApiCropSeason[]
  hasEligibleSeasonForSupply: boolean
  hasLoggableSeason: boolean
} {
  const tracked = allSeasons.filter((season) => ACTIVE_TRACKED_STATUSES.has(season.status))
  const pool = tracked.length > 0 ? [...tracked] : [...allSeasons]

  pool.sort((a, b) => {
    const rankDiff = (SEASON_PRIORITY_RANK[a.status] ?? 99) - (SEASON_PRIORITY_RANK[b.status] ?? 99)
    if (rankDiff !== 0) return rankDiff

    const dateA = a.expected_harvest_start || a.start_date || ''
    const dateB = b.expected_harvest_start || b.start_date || ''
    if (dateA && dateB && dateA !== dateB) {
      return dateA.localeCompare(dateB)
    }

    return b.id - a.id
  })

  return {
    items: pool.slice(0, DISPLAY_SEASON_LIMIT),
    hasEligibleSeasonForSupply: allSeasons.some(
      (s) =>
        ACTIVE_TRACKED_STATUSES.has(s.status) && s.production_area?.status !== 'INACTIVE',
    ),
    hasLoggableSeason: allSeasons.some((s) => s.status !== 'CANCELLED'),
  }
}

async function fetchOverviewSeasons(): Promise<{
  total: number
  items: ApiCropSeason[]
  hasEligibleSeasonForSupply: boolean
  hasLoggableSeason: boolean
}> {
  const firstPage = await cropSeasonService.getSeasons({ page: 1, per_page: 100 })
  const collected: ApiCropSeason[] = [...firstPage.data]
  const total = firstPage.meta?.total ?? firstPage.data.length
  const lastPage = Math.max(1, firstPage.meta?.last_page ?? 1)
  const cappedLastPage = Math.min(lastPage, MAX_SEASON_FETCH_PAGES)

  if (cappedLastPage > 1) {
    const pageNumbers: number[] = []
    for (let page = 2; page <= cappedLastPage; page += 1) {
      pageNumbers.push(page)
    }

    const settled = await Promise.allSettled(
      pageNumbers.map((page) => cropSeasonService.getSeasons({ page, per_page: 100 })),
    )

    const seenIds = new Set(collected.map((item) => item.id))
    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        for (const item of outcome.value.data) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id)
            collected.push(item)
          }
        }
      }
    }
  }

  const prioritized = selectPrioritizedSeasons(collected)
  return {
    total,
    ...prioritized,
  }
}

interface QuickActionItem {
  key: string
  to: string
  title: string
  description: string
  icon: ReactNode
}

export function FarmerPlaceholderPage() {
  const { user } = useAuth()
  const isProfileIncomplete = user?.is_profile_completed === false

  const [areasLoading, setAreasLoading] = useState(true)
  const [areasError, setAreasError] = useState(false)
  const [areasTotal, setAreasTotal] = useState<number | null>(null)

  const [seasonsLoading, setSeasonsLoading] = useState(true)
  const [seasonsError, setSeasonsError] = useState(false)
  const [seasonsTotal, setSeasonsTotal] = useState<number | null>(null)
  const [trackedSeasons, setTrackedSeasons] = useState<ApiCropSeason[]>([])
  const [hasEligibleSupplySeason, setHasEligibleSupplySeason] = useState(false)
  const [hasLoggableSeason, setHasLoggableSeason] = useState(false)

  const [listingsLoading, setListingsLoading] = useState(true)
  const [listingsError, setListingsError] = useState(false)
  const [listingsTotal, setListingsTotal] = useState<number | null>(null)

  const [demandsLoading, setDemandsLoading] = useState(true)
  const [demandsError, setDemandsError] = useState(false)
  const [demandsTotal, setDemandsTotal] = useState<number | null>(null)

  const [pendingProposalsLoading, setPendingProposalsLoading] = useState(true)
  const [pendingProposalsError, setPendingProposalsError] = useState(false)
  const [pendingProposalsTotal, setPendingProposalsTotal] = useState<number | null>(null)

  const reqSeqRef = useRef(0)

  const applyOutcomes = useCallback(
    (
      areasOutcome: PromiseSettledResult<Awaited<ReturnType<typeof productionAreaService.getProductionAreas>>>,
      seasonsOutcome: PromiseSettledResult<Awaited<ReturnType<typeof fetchOverviewSeasons>>>,
      listingsOutcome: PromiseSettledResult<Awaited<ReturnType<typeof farmerHarvestListingService.getMyListings>>>,
      demandsOutcome: PromiseSettledResult<Awaited<ReturnType<typeof buyerDemandService.getApprovedDemandsForFarmer>>>,
      proposalsOutcome: PromiseSettledResult<Awaited<ReturnType<typeof connectionCoreService.getFarmerProposals>>>,
    ) => {
      if (areasOutcome.status === 'fulfilled') {
        setAreasTotal(areasOutcome.value.meta?.total ?? areasOutcome.value.data.length)
        setAreasError(false)
      } else {
        setAreasTotal(null)
        setAreasError(true)
      }
      setAreasLoading(false)

      if (seasonsOutcome.status === 'fulfilled') {
        setTrackedSeasons(seasonsOutcome.value.items)
        setSeasonsTotal(seasonsOutcome.value.total)
        setHasEligibleSupplySeason(seasonsOutcome.value.hasEligibleSeasonForSupply)
        setHasLoggableSeason(seasonsOutcome.value.hasLoggableSeason)
        setSeasonsError(false)
      } else {
        setTrackedSeasons([])
        setSeasonsTotal(null)
        setHasEligibleSupplySeason(false)
        setHasLoggableSeason(false)
        setSeasonsError(true)
      }
      setSeasonsLoading(false)

      if (listingsOutcome.status === 'fulfilled') {
        // Strictly use backend pagination meta.total (never single-page length when paginated)
        const totalFromMeta = listingsOutcome.value.meta?.total
        setListingsTotal(
          typeof totalFromMeta === 'number'
            ? totalFromMeta
            : listingsOutcome.value.data.length,
        )
        setListingsError(false)
      } else {
        setListingsTotal(null)
        setListingsError(true)
      }
      setListingsLoading(false)

      if (demandsOutcome.status === 'fulfilled') {
        setDemandsTotal(demandsOutcome.value.meta?.total ?? demandsOutcome.value.data.length)
        setDemandsError(false)
      } else {
        setDemandsTotal(null)
        setDemandsError(true)
      }
      setDemandsLoading(false)

      if (proposalsOutcome.status === 'fulfilled') {
        const totalFromMeta = proposalsOutcome.value.meta?.total
        setPendingProposalsTotal(
          typeof totalFromMeta === 'number'
            ? totalFromMeta
            : proposalsOutcome.value.data.length,
        )
        setPendingProposalsError(false)
      } else {
        setPendingProposalsTotal(null)
        setPendingProposalsError(true)
      }
      setPendingProposalsLoading(false)
    },
    [],
  )

  const executeLoadOverview = useCallback(async () => {
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId

    const [areasOutcome, seasonsOutcome, listingsOutcome, demandsOutcome, proposalsOutcome] =
      await Promise.allSettled([
        productionAreaService.getProductionAreas(1, 5),
        fetchOverviewSeasons(),
        farmerHarvestListingService.getMyListings({ per_page: 1 }),
        buyerDemandService.getApprovedDemandsForFarmer({ per_page: 1 }),
        connectionCoreService.getFarmerProposals({ status: 'PENDING', per_page: 1 }),
      ])

    if (reqSeqRef.current !== reqId) return
    applyOutcomes(areasOutcome, seasonsOutcome, listingsOutcome, demandsOutcome, proposalsOutcome)
  }, [applyOutcomes])

  useEffect(() => {
    let cancelled = false
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId

    void Promise.allSettled([
      productionAreaService.getProductionAreas(1, 5),
      fetchOverviewSeasons(),
      farmerHarvestListingService.getMyListings({ per_page: 1 }),
      buyerDemandService.getApprovedDemandsForFarmer({ per_page: 1 }),
      connectionCoreService.getFarmerProposals({ status: 'PENDING', per_page: 1 }),
    ]).then(([areasOutcome, seasonsOutcome, listingsOutcome, demandsOutcome, proposalsOutcome]) => {
      if (cancelled || reqSeqRef.current !== reqId) return
      applyOutcomes(areasOutcome, seasonsOutcome, listingsOutcome, demandsOutcome, proposalsOutcome)
    })

    return () => {
      cancelled = true
    }
  }, [applyOutcomes])

  const handleRetryOverview = () => {
    setAreasLoading(true)
    setAreasError(false)
    setSeasonsLoading(true)
    setSeasonsError(false)
    setListingsLoading(true)
    setListingsError(false)
    setDemandsLoading(true)
    setDemandsError(false)
    setPendingProposalsLoading(true)
    setPendingProposalsError(false)
    void executeLoadOverview()
  }

  const hasAnySummaryError =
    areasError || seasonsError || listingsError || demandsError || pendingProposalsError
  const isSummaryReady = !areasLoading && !seasonsLoading
  const hasZeroAreas = !areasLoading && !areasError && areasTotal === 0
  const hasAreas = !areasLoading && !areasError && (areasTotal ?? 0) > 0
  const hasZeroSeasons = !seasonsLoading && !seasonsError && seasonsTotal === 0

  // Single contextual primary CTA in Header based on real farmer progress
  const primaryHeaderCta =
    isProfileIncomplete || !isSummaryReady
      ? null
      : hasZeroAreas
        ? { to: '/farmer/production-areas/new', label: 'Thêm vùng trồng', icon: <Plus className="w-4 h-4 shrink-0" aria-hidden="true" /> }
        : hasZeroSeasons
          ? { to: '/farmer/seasons?tab=create', label: 'Tạo mùa vụ', icon: <Plus className="w-4 h-4 shrink-0" aria-hidden="true" /> }
          : hasLoggableSeason
            ? { to: '/farmer/logs', label: 'Ghi nhật ký', icon: <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" /> }
            : { to: '/farmer/seasons?tab=create', label: 'Tạo mùa vụ', icon: <Plus className="w-4 h-4 shrink-0" aria-hidden="true" /> }

  const quickActions: QuickActionItem[] = isProfileIncomplete
    ? [
        {
          key: 'complete-profile',
          to: '/farmer/profile',
          title: 'Hoàn thiện hồ sơ nông hộ',
          description: 'Cập nhật tên nhà vườn, số điện thoại và địa phương để bắt đầu quản lý canh tác',
          icon: <UserCheck className="w-4 h-4" aria-hidden="true" />,
        },
        {
          key: 'view-demands',
          to: '/farmer/output-support?tab=matches',
          title: 'Xem nhu cầu thu mua',
          description: 'Tham khảo các nhu cầu thu mua đã duyệt từ thương nhân',
          icon: <Handshake className="w-4 h-4" aria-hidden="true" />,
        },
      ]
    : hasZeroAreas
      ? [
          {
            key: 'add-first-area',
            to: '/farmer/production-areas/new',
            title: 'Thêm vùng trồng đầu tiên',
            description: 'Khai báo tên vườn, địa phương và diện tích để mở lập mùa vụ',
            icon: <Trees className="w-4 h-4" aria-hidden="true" />,
          },
          {
            key: 'view-demands',
            to: '/farmer/output-support?tab=matches',
            title: 'Xem nhu cầu thu mua',
            description: 'Tham khảo nhu cầu thị trường đang mở để định hướng cây trồng',
            icon: <Handshake className="w-4 h-4" aria-hidden="true" />,
          },
        ]
      : hasZeroSeasons
        ? [
            {
              key: 'create-first-season',
              to: '/farmer/seasons?tab=create',
              title: 'Tạo mùa vụ đầu tiên',
              description: 'Chọn vùng trồng, giống cây và lịch thu hoạch dự kiến',
              icon: <Calendar className="w-4 h-4" aria-hidden="true" />,
            },
            {
              key: 'manage-areas',
              to: '/farmer/production-areas',
              title: 'Quản lý vùng trồng',
              description: 'Cập nhật diện tích, tiêu chuẩn hoặc thêm khu vườn mới',
              icon: <Trees className="w-4 h-4" aria-hidden="true" />,
            },
            {
              key: 'view-demands',
              to: '/farmer/output-support?tab=matches',
              title: 'Xem nhu cầu thu mua',
              description: 'Tham khảo nhu cầu thu mua đã duyệt từ thương nhân',
              icon: <Handshake className="w-4 h-4" aria-hidden="true" />,
            },
          ]
        : [
            ...((pendingProposalsTotal ?? 0) > 0
              ? [
                  {
                    key: 'pending-proposals',
                    to: '/farmer/proposals',
                    title: `Phản hồi ${pendingProposalsTotal} đề nghị thu mua`,
                    description: 'Xem chi tiết, chấp nhận hoặc từ chối đề nghị từ thương nhân',
                    icon: <Handshake className="w-4 h-4" aria-hidden="true" />,
                  },
                ]
              : []),
            ...(hasLoggableSeason
              ? [
                  {
                    key: 'farming-logs',
                    to: '/farmer/logs',
                    title: 'Ghi nhật ký canh tác',
                    description: 'Lưu công việc tưới tiêu, bón phân, chăm sóc theo mùa vụ',
                    icon: <ClipboardList className="w-4 h-4" aria-hidden="true" />,
                  },
                ]
              : []),
            ...(hasEligibleSupplySeason
              ? [
                  {
                    key: 'publish-supply',
                    to: '/farmer/output-support?tab=create',
                    title: 'Đăng nguồn cung',
                    description: 'Đăng tin sản lượng dự kiến từ mùa vụ để gửi duyệt kết nối đầu ra',
                    icon: <TrendingUp className="w-4 h-4" aria-hidden="true" />,
                  },
                ]
              : []),
            ...((pendingProposalsTotal ?? 0) === 0
              ? [
                  {
                    key: 'proposals-and-agreements',
                    to: '/farmer/proposals',
                    title: 'Đề nghị & Cam kết',
                    description: 'Theo dõi đề nghị từ thương nhân và xác nhận thỏa thuận thu mua',
                    icon: <Handshake className="w-4 h-4" aria-hidden="true" />,
                  },
                ]
              : []),
            {
              key: 'view-demands',
              to: '/farmer/output-support?tab=matches',
              title: 'Nhu cầu thu mua & đối chiếu',
              description: 'Xem các nhu cầu thu mua phù hợp với mùa vụ của bạn',
              icon: <Calendar className="w-4 h-4" aria-hidden="true" />,
            },
          ]

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header gọn */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            {user?.full_name ? `Xin chào, ${user.full_name}` : 'Tổng quan canh tác'}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            Theo dõi vùng trồng, mùa vụ, nhật ký chăm sóc và nguồn cung đầu ra của bạn.
          </p>
        </div>

        {primaryHeaderCta && (
          <Link
            to={primaryHeaderCta.to}
            data-testid="overview-header-primary-cta"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-[var(--radius-md,8px)] bg-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary-hover)] text-white text-sm font-medium transition-colors shadow-[var(--shadow-subtle)] shrink-0"
          >
            {primaryHeaderCta.icon}
            <span>{primaryHeaderCta.label}</span>
          </Link>
        )}
      </div>

      {/* Nhắc hoàn thiện hồ sơ */}
      {isProfileIncomplete && (
        <Alert variant="warning" title="Hồ sơ nông hộ chưa hoàn thiện">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>
              Vui lòng cập nhật tên nhà vườn, số điện thoại liên hệ và địa phương để bắt đầu thêm
              vùng trồng và tạo mùa vụ.
            </span>
            <Link
              to="/farmer/profile"
              className="inline-flex items-center justify-center px-3.5 py-2 min-h-[40px] rounded-[var(--radius-md,8px)] bg-amber-800 hover:bg-amber-900 text-white text-xs sm:text-sm font-medium transition-colors shrink-0"
            >
              Hoàn thiện hồ sơ
            </Link>
          </div>
        </Alert>
      )}

      {/* 5 thẻ tổng hợp gọn từ API thật */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
          <Link
            to="/farmer/production-areas"
            data-testid="overview-summary-areas"
            className="group flex items-center justify-between gap-2 p-3.5 rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                <Trees className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--color-text-muted)] leading-snug">
                  Vùng trồng
                </div>
                <div className="mt-0.5 min-h-[24px] flex items-center">
                  {areasLoading ? (
                    <Skeleton variant="text" className="h-5 w-20" />
                  ) : areasError || areasTotal === null ? (
                    <span className="text-xs font-medium text-amber-800">Chưa tải được</span>
                  ) : (
                    <span className="font-heading text-base font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                      {areasTotal} khu vườn
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight
              className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            to="/farmer/seasons"
            data-testid="overview-summary-seasons"
            className="group flex items-center justify-between gap-2 p-3.5 rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--color-text-muted)] leading-snug">
                  Mùa vụ canh tác
                </div>
                <div className="mt-0.5 min-h-[24px] flex items-center">
                  {seasonsLoading ? (
                    <Skeleton variant="text" className="h-5 w-20" />
                  ) : seasonsError || seasonsTotal === null ? (
                    <span className="text-xs font-medium text-amber-800">Chưa tải được</span>
                  ) : (
                    <span className="font-heading text-base font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                      {seasonsTotal} mùa vụ
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight
              className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            to="/farmer/output-support"
            data-testid="overview-summary-listings"
            className="group flex items-center justify-between gap-2 p-3.5 rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--color-text-muted)] leading-snug">
                  Tin nguồn cung
                </div>
                <div className="mt-0.5 min-h-[24px] flex items-center">
                  {listingsLoading ? (
                    <Skeleton variant="text" className="h-5 w-20" />
                  ) : listingsError || listingsTotal === null ? (
                    <span className="text-xs font-medium text-amber-800">Chưa tải được</span>
                  ) : (
                    <span className="font-heading text-base font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                      {listingsTotal} tin
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight
              className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            to="/farmer/proposals"
            data-testid="overview-summary-proposals"
            className={`group flex items-center justify-between gap-2 p-3.5 rounded-[var(--radius-lg,12px)] bg-white border shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150 ${
              (pendingProposalsTotal ?? 0) > 0
                ? 'border-amber-200/90 hover:border-amber-300'
                : 'border-slate-200/90 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-[var(--radius-md,8px)] flex items-center justify-center shrink-0 border ${
                  (pendingProposalsTotal ?? 0) > 0
                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                    : 'bg-emerald-50 border-emerald-100 text-[var(--color-brand-primary)]'
                }`}
              >
                <Handshake className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--color-text-muted)] leading-snug">
                  Đề nghị chờ phản hồi
                </div>
                <div className="mt-0.5 min-h-[24px] flex items-center">
                  {pendingProposalsLoading ? (
                    <Skeleton variant="text" className="h-5 w-20" />
                  ) : pendingProposalsError || pendingProposalsTotal === null ? (
                    <span className="text-xs font-medium text-amber-800">Chưa tải được</span>
                  ) : (
                    <span className="font-heading text-base font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                      {pendingProposalsTotal} đề nghị
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight
              className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            to="/farmer/output-support?tab=matches"
            data-testid="overview-summary-demands"
            className="group flex items-center justify-between gap-2 p-3.5 rounded-[var(--radius-lg,12px)] bg-white border border-slate-200/90 hover:border-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.025)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-150"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--color-text-muted)] leading-snug">
                  Nhu cầu thu mua
                </div>
                <div className="mt-0.5 min-h-[24px] flex items-center">
                  {demandsLoading ? (
                    <Skeleton variant="text" className="h-5 w-20" />
                  ) : demandsError || demandsTotal === null ? (
                    <span className="text-xs font-medium text-amber-800">Chưa tải được</span>
                  ) : (
                    <span className="font-heading text-base font-bold text-[var(--color-text-primary)] leading-tight tabular-nums">
                      {demandsTotal} nhu cầu
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight
              className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>
        </div>

        {hasAnySummaryError &&
          !areasLoading &&
          !seasonsLoading &&
          !listingsLoading &&
          !demandsLoading &&
          !pendingProposalsLoading && (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleRetryOverview}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Tải lại dữ liệu tổng quan
              </Button>
            </div>
          )}
      </div>

      {/* 2 khối nội dung chính */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Khối trái: Mùa vụ đang hoạt động */}
        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-3 py-4 px-5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar
                className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Mùa vụ đang theo dõi</span>
            </CardTitle>
            {trackedSeasons.length > 0 && (
              <Link
                to="/farmer/seasons"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-primary)] hover:text-[var(--color-brand-dark)]"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
          </CardHeader>

          {seasonsLoading && (
            <CardContent className="p-5 space-y-3" aria-label="Đang tải mùa vụ">
              <Skeleton variant="rectangular" className="h-14 w-full" />
              <Skeleton variant="rectangular" className="h-14 w-full" />
              <Skeleton variant="rectangular" className="h-14 w-full" />
            </CardContent>
          )}

          {!seasonsLoading && seasonsError && (
            <CardContent className="p-5">
              <Alert variant="error" title="Không tải được danh sách mùa vụ">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <span>Vui lòng kiểm tra kết nối và thử tải lại.</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleRetryOverview}
                    icon={<RefreshCw className="w-3.5 h-3.5" />}
                  >
                    Thử lại
                  </Button>
                </div>
              </Alert>
            </CardContent>
          )}

          {!seasonsLoading && !seasonsError && trackedSeasons.length === 0 && (
            <CardContent className="p-5">
              <div className="p-6 rounded-[var(--radius-md,8px)] border border-dashed border-[var(--color-border-default)] bg-slate-50/60 text-center space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {hasZeroAreas
                      ? 'Bạn chưa có vùng trồng nào'
                      : 'Bạn chưa có mùa vụ nào đang theo dõi'}
                  </p>
                  <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
                    {hasZeroAreas
                      ? 'Thêm khu vườn đầu tiên để bắt đầu lập mùa vụ và ghi nhật ký chăm sóc.'
                      : 'Tạo mùa vụ đầu tiên trên vùng trồng để theo dõi lịch thu hoạch và đăng nguồn cung.'}
                  </p>
                </div>
                {hasZeroAreas ? (
                  <Link to="/farmer/production-areas/new">
                    <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                      Thêm vùng trồng đầu tiên
                    </Button>
                  </Link>
                ) : hasAreas ? (
                  <Link to="/farmer/seasons?tab=create">
                    <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                      Tạo mùa vụ
                    </Button>
                  </Link>
                ) : null}
              </div>
            </CardContent>
          )}

          {!seasonsLoading && !seasonsError && trackedSeasons.length > 0 && (
            <div
              data-testid="overview-seasons-list"
              className="divide-y divide-[var(--color-border-subtle)]"
            >
              {trackedSeasons.map((season) => {
                const statusMeta = SEASON_STATUS_DISPLAY[season.status] ?? {
                  label: season.status,
                  variant: 'neutral' as BadgeVariant,
                }
                const harvestWindow = formatHarvestWindow(
                  season.expected_harvest_start,
                  season.expected_harvest_end,
                )
                const hasExpectedYield =
                  season.expected_yield_kg !== null &&
                  season.expected_yield_kg !== undefined &&
                  String(season.expected_yield_kg).trim() !== ''
                const areaName = season.production_area?.name?.trim() || null
                const cropName = (season.crop?.common_name || season.crop_name || '').trim()
                const showCropSeparately =
                  cropName.length > 0 &&
                  !season.season_name.toLowerCase().includes(cropName.toLowerCase())

                return (
                  <div
                    key={season.id}
                    data-testid={`overview-season-item-${season.id}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70 transition-colors"
                  >
                    <Link
                      to={
                        season.production_area_id
                          ? `/farmer/seasons?areaId=${season.production_area_id}`
                          : '/farmer/seasons'
                      }
                      className="flex items-start gap-3 min-w-0 flex-1 group"
                    >
                      <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0 mt-0.5">
                        <Sprout className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold text-sm text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-dark)] transition-colors">
                            {season.season_name}
                          </span>
                          {showCropSeparately && (
                            <span className="text-xs text-[var(--color-text-muted)]">
                              ({cropName})
                            </span>
                          )}
                          <Badge variant={statusMeta.variant} size="sm">
                            {statusMeta.label}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--color-text-muted)]">
                          {areaName && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                              <span>{areaName}</span>
                            </span>
                          )}
                          {harvestWindow && <span>Thu hoạch dự kiến: {harvestWindow}</span>}
                          {hasExpectedYield && (
                            <span>Dự kiến: {formatKgValue(season.expected_yield_kg)}</span>
                          )}
                        </div>
                      </div>
                    </Link>

                    {season.status !== 'CANCELLED' && (
                      <Link
                        to={`/farmer/logs?season_id=${season.id}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md,8px)] border border-[var(--color-border-default)] bg-white hover:bg-emerald-50 hover:border-emerald-200 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-brand-dark)] transition-colors shrink-0 self-start sm:self-center"
                      >
                        <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ghi nhật ký</span>
                      </Link>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        {/* Khối phải: Việc nên làm tiếp theo */}
        <Card className="lg:col-span-5 overflow-hidden">
          <CardHeader className="py-4 px-5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap
                className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Việc nên làm tiếp theo</span>
            </CardTitle>
          </CardHeader>

          <div
            data-testid="overview-quick-actions"
            className="divide-y divide-[var(--color-border-subtle)]"
          >
            {quickActions.map((item) => (
              <Link
                key={item.key}
                to={item.to}
                className="group flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-emerald-50 border border-emerald-100 text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-dark)] transition-colors">
                      {item.title}
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-slate-400 group-hover:text-[var(--color-brand-primary)] shrink-0 transition-colors"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

export default FarmerPlaceholderPage
