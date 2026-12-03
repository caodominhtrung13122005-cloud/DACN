import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  Calendar,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  Handshake,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Sparkles,
  Sprout,
  Trees,
  TrendingUp,
  UserCheck,
  Zap,
} from 'lucide-react'
import mekongHeroImg from '../../assets/marketplace-hero-orchard.webp'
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
import { SOUTHERN_CROP_CATALOG } from '../../data/farming/cropCatalog'
import { useAuth } from '../../features/auth'
import { CropCatalogIcon } from '../../features/farming/components/CropCatalogIcon'
import {
  SEASON_STATUS_DISPLAY,
  formatViDate,
} from '../../features/farming/constants/farmerLabels'
import type { ApiCropSeason, SeasonStatus } from '../../features/farming/types/apiContract'
import { normalizeVietnameseSearch } from '../../features/farming/utils/searchUtils'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { connectionCoreService } from '../../services/api/connectionCoreService'
import { cropSeasonService } from '../../services/api/cropSeasonService'
import { farmerHarvestListingService } from '../../services/api/farmerHarvestListingService'
import { farmingLogService } from '../../services/api/farmingLogService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { FarmingLog } from '../../types/farmingLog'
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

function formatAreaShort(value?: string | null, unit?: string | null): string | null {
  if (!value) return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  const formatted = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(parsed)
  return `${formatted} ${unit === 'm2' ? 'm²' : unit || 'ha'}`
}

function resolveSeasonCropSlug(season: ApiCropSeason): string | null {
  if (season.crop?.slug) return season.crop.slug
  const rawName = (season.crop?.common_name || season.crop_name || season.season_name || '').trim()
  if (!rawName) return null
  const normalized = normalizeVietnameseSearch(rawName)
  const exact = SOUTHERN_CROP_CATALOG.find(
    (entry) => normalizeVietnameseSearch(entry.name) === normalized,
  )
  if (exact) return exact.slug
  const partial = SOUTHERN_CROP_CATALOG.find((entry) =>
    normalized.includes(normalizeVietnameseSearch(entry.name)),
  )
  return partial?.slug ?? null
}

function parsePositiveNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

function selectPrioritizedSeasons(allSeasons: ApiCropSeason[]): {
  items: ApiCropSeason[]
  upcomingHarvestSeason: ApiCropSeason | null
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

  // Nearest active/tracked season that has an expected harvest date
  const withHarvestDate = tracked
    .filter((s) => Boolean(s.expected_harvest_start))
    .sort((a, b) => (a.expected_harvest_start || '').localeCompare(b.expected_harvest_start || ''))

  return {
    items: pool.slice(0, DISPLAY_SEASON_LIMIT),
    upcomingHarvestSeason: withHarvestDate[0] ?? null,
    hasEligibleSeasonForSupply: allSeasons.some(
      (s) => ACTIVE_TRACKED_STATUSES.has(s.status) && s.production_area?.status !== 'INACTIVE',
    ),
    hasLoggableSeason: allSeasons.some((s) => s.status !== 'CANCELLED'),
  }
}

async function fetchOverviewSeasons(): Promise<{
  total: number
  items: ApiCropSeason[]
  upcomingHarvestSeason: ApiCropSeason | null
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
  const [upcomingHarvestSeason, setUpcomingHarvestSeason] = useState<ApiCropSeason | null>(null)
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

  const [logsLoading, setLogsLoading] = useState(true)
  const [logsError, setLogsError] = useState(false)
  const [logsTotal, setLogsTotal] = useState<number | null>(null)
  const [latestLog, setLatestLog] = useState<FarmingLog | null>(null)

  const reqSeqRef = useRef(0)

  const applyOutcomes = useCallback(
    (
      areasOutcome: PromiseSettledResult<
        Awaited<ReturnType<typeof productionAreaService.getProductionAreas>>
      >,
      seasonsOutcome: PromiseSettledResult<Awaited<ReturnType<typeof fetchOverviewSeasons>>>,
      listingsOutcome: PromiseSettledResult<
        Awaited<ReturnType<typeof farmerHarvestListingService.getMyListings>>
      >,
      demandsOutcome: PromiseSettledResult<
        Awaited<ReturnType<typeof buyerDemandService.getApprovedDemandsForFarmer>>
      >,
      proposalsOutcome: PromiseSettledResult<
        Awaited<ReturnType<typeof connectionCoreService.getFarmerProposals>>
      >,
      logsOutcome: PromiseSettledResult<Awaited<ReturnType<typeof farmingLogService.getLogs>>>,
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
        setUpcomingHarvestSeason(seasonsOutcome.value.upcomingHarvestSeason)
        setHasEligibleSupplySeason(seasonsOutcome.value.hasEligibleSeasonForSupply)
        setHasLoggableSeason(seasonsOutcome.value.hasLoggableSeason)
        setSeasonsError(false)
      } else {
        setTrackedSeasons([])
        setSeasonsTotal(null)
        setUpcomingHarvestSeason(null)
        setHasEligibleSupplySeason(false)
        setHasLoggableSeason(false)
        setSeasonsError(true)
      }
      setSeasonsLoading(false)

      if (listingsOutcome.status === 'fulfilled') {
        const totalFromMeta = listingsOutcome.value.meta?.total
        setListingsTotal(
          typeof totalFromMeta === 'number' ? totalFromMeta : listingsOutcome.value.data.length,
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
          typeof totalFromMeta === 'number' ? totalFromMeta : proposalsOutcome.value.data.length,
        )
        setPendingProposalsError(false)
      } else {
        setPendingProposalsTotal(null)
        setPendingProposalsError(true)
      }
      setPendingProposalsLoading(false)

      if (logsOutcome.status === 'fulfilled') {
        const totalFromMeta = logsOutcome.value.meta?.total
        setLogsTotal(
          typeof totalFromMeta === 'number' ? totalFromMeta : logsOutcome.value.data.length,
        )
        setLatestLog(logsOutcome.value.data[0] ?? null)
        setLogsError(false)
      } else {
        setLogsTotal(null)
        setLatestLog(null)
        setLogsError(true)
      }
      setLogsLoading(false)
    },
    [],
  )

  const executeLoadOverview = useCallback(async () => {
    const reqId = reqSeqRef.current + 1
    reqSeqRef.current = reqId

    const [
      areasOutcome,
      seasonsOutcome,
      listingsOutcome,
      demandsOutcome,
      proposalsOutcome,
      logsOutcome,
    ] = await Promise.allSettled([
      productionAreaService.getProductionAreas(1, 5),
      fetchOverviewSeasons(),
      farmerHarvestListingService.getMyListings({ per_page: 1 }),
      buyerDemandService.getApprovedDemandsForFarmer({ per_page: 1 }),
      connectionCoreService.getFarmerProposals({ status: 'PENDING', per_page: 1 }),
      farmingLogService.getLogs({ per_page: 1 }),
    ])

    if (reqSeqRef.current !== reqId) return
    applyOutcomes(
      areasOutcome,
      seasonsOutcome,
      listingsOutcome,
      demandsOutcome,
      proposalsOutcome,
      logsOutcome,
    )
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
      farmingLogService.getLogs({ per_page: 1 }),
    ]).then(
      ([
        areasOutcome,
        seasonsOutcome,
        listingsOutcome,
        demandsOutcome,
        proposalsOutcome,
        logsOutcome,
      ]) => {
        if (cancelled || reqSeqRef.current !== reqId) return
        applyOutcomes(
          areasOutcome,
          seasonsOutcome,
          listingsOutcome,
          demandsOutcome,
          proposalsOutcome,
          logsOutcome,
        )
      },
    )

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
    setLogsLoading(true)
    setLogsError(false)
    void executeLoadOverview()
  }

  const hasAnySummaryError =
    areasError ||
    seasonsError ||
    listingsError ||
    demandsError ||
    pendingProposalsError ||
    logsError
  const isSummaryReady = !areasLoading && !seasonsLoading
  const hasZeroAreas = !areasLoading && !areasError && areasTotal === 0
  const hasAreas = !areasLoading && !areasError && (areasTotal ?? 0) > 0
  const hasZeroSeasons = !seasonsLoading && !seasonsError && seasonsTotal === 0

  // Contextual Primary & Secondary CTAs in Hero Banner
  const primaryHeaderCta = isProfileIncomplete
    ? {
        to: '/farmer/profile',
        label: 'Hoàn thiện hồ sơ',
        icon: <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />,
      }
    : !isSummaryReady
      ? null
      : hasZeroAreas
        ? {
            to: '/farmer/production-areas/new',
            label: 'Thêm vùng trồng',
            icon: <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />,
          }
        : hasZeroSeasons
          ? {
              to: '/farmer/seasons?tab=create',
              label: 'Tạo mùa vụ',
              icon: <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />,
            }
          : hasLoggableSeason
            ? {
                to: '/farmer/logs',
                label: 'Ghi nhật ký',
                icon: <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />,
              }
            : {
                to: '/farmer/seasons?tab=create',
                label: 'Tạo mùa vụ',
                icon: <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />,
              }

  const secondaryHeaderCta = hasZeroAreas
    ? { to: '/farmer/production-areas', label: 'Vùng trồng của tôi' }
    : { to: '/farmer/seasons', label: 'Quản lý mùa vụ' }

  const workflowSteps = [
    {
      step: 1,
      label: 'Vùng trồng',
      to: '/farmer/production-areas',
      done: (areasTotal ?? 0) > 0,
      countText: areasTotal !== null ? `${areasTotal} vườn` : null,
    },
    {
      step: 2,
      label: 'Mùa vụ',
      to: '/farmer/seasons',
      done: (seasonsTotal ?? 0) > 0,
      countText: seasonsTotal !== null ? `${seasonsTotal} vụ` : null,
    },
    {
      step: 3,
      label: 'Nhật ký',
      to: '/farmer/logs',
      done: (logsTotal ?? 0) > 0,
      countText: logsTotal !== null ? `${logsTotal} ghi chép` : null,
    },
    {
      step: 4,
      label: 'Đầu ra',
      to: '/farmer/output-support',
      done: (listingsTotal ?? 0) > 0,
      countText: listingsTotal !== null ? `${listingsTotal} tin` : null,
    },
  ]

  const quickActionTiles = [
    {
      key: 'add-area',
      to: '/farmer/production-areas/new',
      label: 'Thêm vùng trồng',
      icon: <Trees className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />,
    },
    {
      key: 'add-season',
      to: '/farmer/seasons?tab=create',
      label: 'Thêm mùa vụ',
      icon: <Calendar className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />,
    },
    {
      key: 'add-log',
      to: '/farmer/logs',
      label: 'Ghi nhật ký',
      icon: <ClipboardList className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />,
    },
    {
      key: 'ask-ai',
      to: '/farming-solutions/ai',
      label: 'Hỏi Meka AI',
      icon: <Sparkles className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />,
    },
  ]

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* 1. Welcome Hero Banner with Mekong Delta landscape */}
      <section className="relative overflow-hidden rounded-2xl border border-[#CFE7D7] bg-[#ECF8F0] shadow-[0_2px_12px_rgba(6,61,44,0.05)]">
        <div
          className="pointer-events-none select-none absolute inset-y-0 right-0 w-full md:w-[52%] lg:w-[48%] overflow-hidden"
          aria-hidden="true"
        >
          <img
            src={mekongHeroImg}
            alt=""
            className="h-full w-full object-cover object-[60%_50%] opacity-20 md:opacity-90 saturate-[1.06]"
            loading="eager"
          />
          <div
            className="hidden md:block absolute inset-y-0 left-0 w-44 lg:w-56"
            style={{
              background:
                'linear-gradient(90deg, #ECF8F0 0%, rgba(236,248,240,0.92) 34%, rgba(236,248,240,0.45) 70%, rgba(236,248,240,0) 100%)',
            }}
          />
          <div className="md:hidden absolute inset-0 bg-gradient-to-r from-[#ECF8F0] via-[#ECF8F0]/90 to-[#ECF8F0]/55" />
        </div>

        <div className="relative z-10 px-5 py-6 sm:px-7 sm:py-7 lg:px-8 max-w-[640px] space-y-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#087F5B]">
              Không gian canh tác của bạn
            </p>
            <h1 className="font-heading text-2xl sm:text-[30px] font-extrabold text-[#063D2C] tracking-[-0.02em] leading-tight">
              {user?.full_name ? `Chào mừng trở lại, ${user.full_name}!` : 'Chào mừng trở lại!'}
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed">
              Quản lý mùa vụ và chuẩn bị đầu ra cho vườn cây.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {primaryHeaderCta && (
              <Link
                to={primaryHeaderCta.to}
                data-testid="overview-header-primary-cta"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-sm font-semibold shadow-[0_4px_12px_rgba(8,127,91,0.20)] transition-colors duration-150"
              >
                {primaryHeaderCta.icon}
                <span>{primaryHeaderCta.label}</span>
              </Link>
            )}

            <Link
              to={secondaryHeaderCta.to}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/95 hover:bg-white text-[#063D2C] border border-emerald-900/15 text-sm font-semibold shadow-2xs transition-colors duration-150"
            >
              <span>{secondaryHeaderCta.label}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Profile incomplete alert */}
      {isProfileIncomplete && (
        <Alert variant="warning" title="Hồ sơ nông hộ chưa hoàn thiện">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
            <span>
              Vui lòng cập nhật tên nhà vườn, số điện thoại liên hệ và địa phương để bắt đầu thêm
              vùng trồng và tạo mùa vụ.
            </span>
            <Link
              to="/farmer/profile"
              className="min-h-[40px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs sm:text-sm font-semibold transition-colors shrink-0"
            >
              Hoàn thiện hồ sơ
            </Link>
          </div>
        </Alert>
      )}

      {/* 2. Five Live KPI Stat Cards */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5 sm:gap-4">
          <Link
            to="/farmer/production-areas"
            data-testid="overview-summary-areas"
            className="group rounded-2xl bg-white border border-slate-200/90 hover:border-[#087F5B]/60 p-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(6,61,44,0.07)] transition-all duration-150 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
                <Trees className="w-5 h-5" aria-hidden="true" />
              </span>
              <ChevronRight
                className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="min-h-[34px] flex items-center">
                {areasLoading ? (
                  <Skeleton variant="text" className="h-7 w-14" />
                ) : areasError || areasTotal === null ? (
                  <span className="text-xs font-semibold text-amber-800">Chưa tải được</span>
                ) : (
                  <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] leading-none tabular-nums">
                    {areasTotal}
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-600 mt-1">
                Vùng trồng
              </div>
            </div>
          </Link>

          <Link
            to="/farmer/seasons"
            data-testid="overview-summary-seasons"
            className="group rounded-2xl bg-white border border-slate-200/90 hover:border-[#087F5B]/60 p-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(6,61,44,0.07)] transition-all duration-150 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" aria-hidden="true" />
              </span>
              <ChevronRight
                className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="min-h-[34px] flex items-center">
                {seasonsLoading ? (
                  <Skeleton variant="text" className="h-7 w-14" />
                ) : seasonsError || seasonsTotal === null ? (
                  <span className="text-xs font-semibold text-amber-800">Chưa tải được</span>
                ) : (
                  <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] leading-none tabular-nums">
                    {seasonsTotal}
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-600 mt-1">Mùa vụ</div>
            </div>
          </Link>

          <Link
            to="/farmer/output-support"
            data-testid="overview-summary-listings"
            className="group rounded-2xl bg-white border border-slate-200/90 hover:border-[#087F5B]/60 p-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(6,61,44,0.07)] transition-all duration-150 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" aria-hidden="true" />
              </span>
              <ChevronRight
                className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="min-h-[34px] flex items-center">
                {listingsLoading ? (
                  <Skeleton variant="text" className="h-7 w-14" />
                ) : listingsError || listingsTotal === null ? (
                  <span className="text-xs font-semibold text-amber-800">Chưa tải được</span>
                ) : (
                  <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] leading-none tabular-nums">
                    {listingsTotal}
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-600 mt-1">
                Nguồn cung
              </div>
            </div>
          </Link>

          <Link
            to="/farmer/proposals"
            data-testid="overview-summary-proposals"
            className={`group rounded-2xl bg-white border p-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(6,61,44,0.07)] transition-all duration-150 flex flex-col justify-between gap-3 ${
              (pendingProposalsTotal ?? 0) > 0
                ? 'border-amber-300 bg-amber-50/30 hover:border-amber-400'
                : 'border-slate-200/90 hover:border-[#087F5B]/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  (pendingProposalsTotal ?? 0) > 0
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-[#E8F5EC] text-[#087F5B]'
                }`}
              >
                <Handshake className="w-5 h-5" aria-hidden="true" />
              </span>
              <ChevronRight
                className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="min-h-[34px] flex items-center">
                {pendingProposalsLoading ? (
                  <Skeleton variant="text" className="h-7 w-14" />
                ) : pendingProposalsError || pendingProposalsTotal === null ? (
                  <span className="text-xs font-semibold text-amber-800">Chưa tải được</span>
                ) : (
                  <span
                    className={`font-heading text-2xl sm:text-[28px] font-extrabold leading-none tabular-nums ${
                      pendingProposalsTotal > 0 ? 'text-amber-700' : 'text-[#063D2C]'
                    }`}
                  >
                    {pendingProposalsTotal}
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-600 mt-1">
                Chờ phản hồi
              </div>
            </div>
          </Link>

          <Link
            to="/farmer/output-support?tab=matches"
            data-testid="overview-summary-demands"
            className="col-span-2 sm:col-span-1 group rounded-2xl bg-white border border-slate-200/90 hover:border-[#087F5B]/60 p-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(6,61,44,0.07)] transition-all duration-150 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" aria-hidden="true" />
              </span>
              <ChevronRight
                className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="min-h-[34px] flex items-center">
                {demandsLoading ? (
                  <Skeleton variant="text" className="h-7 w-14" />
                ) : demandsError || demandsTotal === null ? (
                  <span className="text-xs font-semibold text-amber-800">Chưa tải được</span>
                ) : (
                  <span className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#063D2C] leading-none tabular-nums">
                    {demandsTotal}
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-[13px] font-medium text-slate-600 mt-1">
                Nhu cầu thu mua
              </div>
            </div>
          </Link>
        </div>

        {hasAnySummaryError &&
          !areasLoading &&
          !seasonsLoading &&
          !listingsLoading &&
          !demandsLoading &&
          !pendingProposalsLoading &&
          !logsLoading && (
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

      {/* 3. Cultivation Management Process Strip (4 clickable stages grounded in real counts) */}
      <section
        aria-label="Quy trình quản lý canh tác"
        className="rounded-2xl bg-white border border-slate-200/90 px-5 py-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="shrink-0">
            <h2 className="font-heading text-sm font-bold text-[#063D2C]">
              Quy trình quản lý canh tác
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Theo dõi từng bước từ vườn trồng đến kết nối đầu ra.
            </p>
          </div>

          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1 lg:max-w-3xl">
            {workflowSteps.map((item) => (
              <li key={item.step}>
                <Link
                  to={item.to}
                  className={`min-h-[48px] flex items-center gap-2.5 px-3 py-2 rounded-xl border transition-colors duration-150 ${
                    item.done
                      ? 'bg-[#E8F5EC]/70 border-[#B7DFC4] hover:border-[#087F5B]'
                      : 'bg-slate-50/80 border-slate-200/80 hover:border-[#087F5B]/50 hover:bg-[#F5FBF7]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 ${
                      item.done
                        ? 'bg-[#087F5B] text-white'
                        : 'bg-white text-slate-500 border border-slate-300'
                    }`}
                  >
                    {item.done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : item.step}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-[13px] font-semibold text-[#063D2C] truncate">
                      {item.label}
                    </div>
                    {item.countText && (
                      <div className="text-[11px] text-slate-500 truncate">{item.countText}</div>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Main Content Grid: Left (Tracked Seasons) | Right (Attention Items + Quick Actions) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Mùa vụ đang theo dõi */}
        <Card className="lg:col-span-7 overflow-hidden rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <CardHeader className="flex flex-row items-center justify-between gap-3 py-4 px-5 sm:px-6">
            <CardTitle className="flex items-center gap-2 text-base sm:text-[17px] font-bold text-[#063D2C]">
              <Calendar className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
              <span>Mùa vụ đang theo dõi</span>
            </CardTitle>
            {trackedSeasons.length > 0 && (
              <Link
                to="/farmer/seasons"
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
          </CardHeader>

          {seasonsLoading && (
            <CardContent className="p-5 sm:p-6 space-y-3" aria-label="Đang tải mùa vụ">
              <Skeleton variant="rectangular" className="h-32 w-full rounded-xl" />
              <Skeleton variant="rectangular" className="h-24 w-full rounded-xl" />
            </CardContent>
          )}

          {!seasonsLoading && seasonsError && (
            <CardContent className="p-5 sm:p-6">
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
            <CardContent className="p-5 sm:p-6">
              <div className="p-6 rounded-2xl border border-dashed border-slate-300 bg-[#FAFAF7] text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center mx-auto">
                  <Sprout className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-bold text-[#063D2C]">
                    {hasZeroAreas
                      ? 'Bạn chưa có vùng trồng nào'
                      : 'Bạn chưa có mùa vụ nào đang theo dõi'}
                  </p>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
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
            <div data-testid="overview-seasons-list" className="p-5 sm:p-6 pt-3 space-y-4">
              {trackedSeasons.map((season) => {
                const statusMeta = SEASON_STATUS_DISPLAY[season.status] ?? {
                  label: season.status,
                  variant: 'neutral' as BadgeVariant,
                }
                const harvestWindow = formatHarvestWindow(
                  season.expected_harvest_start,
                  season.expected_harvest_end,
                )
                const expectedYieldNum = parsePositiveNumber(season.expected_yield_kg)
                const listedQtyNum =
                  parsePositiveNumber(
                    season.harvest_output_summary?.listings_expected_quantity_kg,
                  ) ?? 0
                const listedPercent =
                  expectedYieldNum !== null
                    ? Math.min(100, Math.round((listedQtyNum / expectedYieldNum) * 100))
                    : null
                const areaName = season.production_area?.name?.trim() || null
                const areaShort = formatAreaShort(
                  season.production_area?.area_value,
                  season.production_area?.area_unit,
                )
                const cropSlug = resolveSeasonCropSlug(season)

                return (
                  <article
                    key={season.id}
                    data-testid={`overview-season-item-${season.id}`}
                    className="rounded-2xl border border-slate-200/90 bg-[#FAFAF7]/70 hover:border-[#087F5B]/50 p-4 sm:p-5 space-y-4 transition-colors duration-150"
                  >
                    {/* Header Row: Icon + Season Name + Area + Status */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-white border border-emerald-900/10 flex items-center justify-center shrink-0 shadow-2xs">
                          {cropSlug ? (
                            <CropCatalogIcon slug={cropSlug} className="w-9 h-9" />
                          ) : (
                            <Sprout className="w-6 h-6 text-[#087F5B]" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={
                              season.production_area_id
                                ? `/farmer/seasons?areaId=${season.production_area_id}`
                                : '/farmer/seasons'
                            }
                            className="font-heading font-bold text-base sm:text-[17px] text-[#063D2C] hover:text-[#087F5B] transition-colors block truncate"
                          >
                            {season.season_name}
                          </Link>
                          {areaName && (
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-600 mt-0.5 truncate">
                              <MapPin
                                className="w-3.5 h-3.5 text-[#087F5B] shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                {areaName}
                                {areaShort ? ` · ${areaShort}` : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <Badge variant={statusMeta.variant} size="sm" className="shrink-0">
                        {statusMeta.label}
                      </Badge>
                    </div>

                    {/* Key Metrics Row: Yield & Expected Harvest Window */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-white border border-slate-200/80 p-3.5">
                      <div>
                        <div className="text-xs font-medium text-slate-500">Sản lượng dự kiến</div>
                        <div className="font-heading text-base sm:text-lg font-bold text-[#063D2C] mt-0.5 tabular-nums">
                          {expectedYieldNum !== null
                            ? formatKgValue(season.expected_yield_kg)
                            : 'Chưa nhập'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-medium text-slate-500">Thu hoạch dự kiến</div>
                        <div className="font-heading text-sm sm:text-[15px] font-bold text-[#063D2C] mt-1 tabular-nums">
                          {harvestWindow ?? 'Chưa xác định'}
                        </div>
                      </div>
                    </div>

                    {/* Listed Supply Ratio Bar (Only when expected_yield_kg > 0) */}
                    {expectedYieldNum !== null && listedPercent !== null && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-600">
                            Đã đăng nguồn cung
                          </span>
                          <span className="font-semibold text-[#063D2C] tabular-nums">
                            {listedPercent}%{' '}
                            <span className="font-normal text-slate-500">
                              ({formatKgValue(listedQtyNum)} / {formatKgValue(expectedYieldNum)} dự kiến)
                            </span>
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#087F5B] transition-all duration-200"
                            style={{ width: `${listedPercent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {season.status !== 'CANCELLED' && (
                          <Link
                            to={`/farmer/logs?season_id=${season.id}`}
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-white hover:bg-[#E8F5EC] border border-slate-200 hover:border-[#087F5B]/50 text-xs sm:text-sm font-semibold text-[#063D2C] transition-colors duration-150"
                          >
                            <ClipboardList
                              className="w-3.5 h-3.5 text-[#087F5B]"
                              aria-hidden="true"
                            />
                            <span>Ghi nhật ký</span>
                          </Link>
                        )}
                        {ACTIVE_TRACKED_STATUSES.has(season.status) &&
                          season.production_area?.status !== 'INACTIVE' && (
                            <Link
                              to="/farmer/output-support?tab=create"
                              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-[#E8F5EC] hover:bg-[#D7EEDF] border border-[#B7DFC4] text-xs sm:text-sm font-semibold text-[#063D2C] transition-colors duration-150"
                            >
                              <TrendingUp
                                className="w-3.5 h-3.5 text-[#087F5B]"
                                aria-hidden="true"
                              />
                              <span>Đăng nguồn cung</span>
                            </Link>
                          )}
                      </div>

                      <Link
                        to={
                          season.production_area_id
                            ? `/farmer/seasons?areaId=${season.production_area_id}`
                            : '/farmer/seasons'
                        }
                        className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors"
                      >
                        <span>Chi tiết</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </Card>

        {/* Right Column: Việc cần quan tâm + Thao tác nhanh */}
        <div className="lg:col-span-5 space-y-5">
          {/* Card A: Việc cần quan tâm */}
          <Card className="overflow-hidden rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <CardHeader className="py-4 px-5 sm:px-6">
              <CardTitle className="flex items-center gap-2 text-base sm:text-[17px] font-bold text-[#063D2C]">
                <Bell className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                <span>Việc cần quan tâm</span>
              </CardTitle>
            </CardHeader>

            <div className="divide-y divide-slate-100">
              {/* 1. Upcoming Harvest */}
              <Link
                to="/farmer/seasons"
                className="group flex items-center justify-between gap-3 px-5 sm:px-6 py-4 hover:bg-[#F5FBF7] transition-colors duration-150"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Thu hoạch sắp tới
                    </div>
                    {seasonsLoading ? (
                      <Skeleton variant="text" className="h-4 w-40 mt-1" />
                    ) : upcomingHarvestSeason ? (
                      <>
                        <div className="text-sm font-bold text-[#063D2C] mt-0.5 truncate">
                          {upcomingHarvestSeason.season_name}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Dự kiến bắt đầu{' '}
                          <span className="font-semibold text-[#063D2C]">
                            {formatViDate(upcomingHarvestSeason.expected_harvest_start)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="text-sm font-medium text-slate-500 mt-0.5">
                        Chưa có lịch thu hoạch sắp tới
                      </div>
                    )}
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] shrink-0 transition-colors"
                  aria-hidden="true"
                />
              </Link>

              {/* 2. Pending Proposals */}
              <Link
                to="/farmer/proposals"
                className="group flex items-center justify-between gap-3 px-5 sm:px-6 py-4 hover:bg-[#F5FBF7] transition-colors duration-150"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      (pendingProposalsTotal ?? 0) > 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-[#E8F5EC] text-[#087F5B]'
                    }`}
                  >
                    <Handshake className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Đề nghị chờ phản hồi
                    </div>
                    {pendingProposalsLoading ? (
                      <Skeleton variant="text" className="h-4 w-28 mt-1" />
                    ) : pendingProposalsError || pendingProposalsTotal === null ? (
                      <div className="text-xs font-semibold text-amber-800 mt-0.5">
                        Chưa tải được
                      </div>
                    ) : (
                      <div
                        className={`text-sm font-bold mt-0.5 ${
                          pendingProposalsTotal > 0 ? 'text-amber-700' : 'text-[#063D2C]'
                        }`}
                      >
                        {pendingProposalsTotal} đề nghị
                        {pendingProposalsTotal > 0 ? ' cần xem xét' : ''}
                      </div>
                    )}
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] shrink-0 transition-colors"
                  aria-hidden="true"
                />
              </Link>

              {/* 3. Latest Cultivation Log */}
              <Link
                to="/farmer/logs"
                className="group flex items-center justify-between gap-3 px-5 sm:px-6 py-4 hover:bg-[#F5FBF7] transition-colors duration-150"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#E8F5EC] text-[#087F5B] flex items-center justify-center shrink-0 mt-0.5">
                    <ClipboardList className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Nhật ký gần nhất
                    </div>
                    {logsLoading ? (
                      <Skeleton variant="text" className="h-4 w-32 mt-1" />
                    ) : logsError ? (
                      <div className="text-xs font-semibold text-amber-800 mt-0.5">
                        Chưa tải được
                      </div>
                    ) : latestLog ? (
                      <>
                        <div className="text-sm font-bold text-[#063D2C] mt-0.5 tabular-nums">
                          {formatViDate(latestLog.log_date)}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5 truncate">
                          {latestLog.title}
                        </div>
                      </>
                    ) : (
                      <div className="text-sm font-medium text-slate-500 mt-0.5">
                        Chưa có ghi chép nhật ký
                      </div>
                    )}
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[#087F5B] shrink-0 transition-colors"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </Card>

          {/* Card B: Thao tác nhanh */}
          <Card className="overflow-hidden rounded-2xl border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <CardHeader className="py-4 px-5 sm:px-6">
              <CardTitle className="flex items-center gap-2 text-base sm:text-[17px] font-bold text-[#063D2C]">
                <Zap className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                <span>Thao tác nhanh</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 pt-2">
              <div data-testid="overview-quick-actions" className="grid grid-cols-2 gap-3">
                {quickActionTiles.map((tile) => (
                  <Link
                    key={tile.key}
                    to={tile.to}
                    className="group min-h-[76px] flex flex-col justify-between gap-2.5 p-3.5 rounded-xl border border-slate-200/90 bg-[#FAFAF7] hover:bg-[#E8F5EC]/60 hover:border-[#087F5B]/60 transition-all duration-150"
                  >
                    <span className="w-9 h-9 rounded-xl bg-white border border-emerald-900/10 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-150">
                      {tile.icon}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-[#063D2C] leading-snug">
                      {tile.label}
                    </span>
                  </Link>
                ))}
              </div>

              {hasEligibleSupplySeason && (
                <Link
                  to="/farmer/output-support?tab=create"
                  className="mt-3 min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E8F5EC] hover:bg-[#D7EEDF] border border-[#B7DFC4] text-sm font-semibold text-[#063D2C] transition-colors duration-150"
                >
                  <TrendingUp className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                  <span>Đăng nguồn cung từ mùa vụ</span>
                  <ArrowRight className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                </Link>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

export default FarmerPlaceholderPage
