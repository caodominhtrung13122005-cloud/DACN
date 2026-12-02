import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Eye,
  Filter,
  Handshake,
  HelpCircle,
  Lock,
  Map as MapIcon,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sprout,
  Store,
  Users,
} from 'lucide-react'
import outputSupportBannerImg from '../../assets/output-support-banner.jpg'
import { Alert, Badge, Button, Skeleton } from '../../components/ui'
import type { BadgeVariant } from '../../components/ui'
import { SOUTHERN_CROP_CATALOG } from '../../data/farming/cropCatalog'
import { useAuth } from '../../features/auth'
import {
  BuyerProposalSubmitModal,
  BuyerSupplyDetailModal,
} from '../../features/farming/components/BuyerSupplyActionModals'
import { canSubmitProposalForSupply } from '../../features/farming/utils/buyerSupplyUtils'
import { CropCatalogIcon } from '../../features/farming/components/CropCatalogIcon'
import { OutputSupportGuestView } from '../../features/farming/components/OutputSupportGuestView'
import {
  formatHarvestMonthLabel,
  normalizeProvinceCatalog,
} from '../../features/farming/utils/publicMapUtils'
import {
  normalizeSouthernProvinceDisplayName,
  normalizeVietnameseSearchText,
  SOUTHERN_PROVINCE_CODES,
} from '../../features/farming/utils/southernVietnamGeo'
import { normalizeSouthernProvinceCode } from '../../features/marketplace/filterUtils'
import type {
  ApiApprovedHarvestSupply,
  ApiBuyerDemand,
  ApiOutputMatchItem,
  ApiOutputMatchResponse,
  ApiPaginatedResponse,
} from '../../features/farming/types/apiContract'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import { apiClient } from '../../services/api/client'
import {
  isAbortError,
  parsePublicMapError,
  publicMapService,
} from '../../services/api/publicMapService'
import type { AdminDashboardData } from '../../types/adminPortal'
import type { UserRole } from '../../types/auth'
import type {
  PublicMapCategoryOption,
  PublicMapCropOption,
  PublicMapOptionsResponse,
  PublicMapStatsResponse,
  PublicMapSupplyPresenceItem,
} from '../../types/publicMap'
import { formatKgValue, parseApiValidationError } from '../../utils/apiError'

type StatsStatus = 'loading' | 'ready' | 'presence' | 'insufficient' | 'error'
type QuickToolStatus = 'loading' | 'ready' | 'empty' | 'error'

interface PublicSupplyFiltersState {
  provinceCode: string
  category: string
  cropId: string
  harvestMonth: string
}

interface DisclosedProvinceSupplyItem {
  provinceCode: string
  provinceName: string
  contributingFarmersCount: number
  approvedListingsCount: number
  expectedQuantityKg: string
  availableQuantityKg: string
}

interface SafePublishedSupplyData {
  disclosedProvinces: DisclosedProvinceSupplyItem[]
  approvedListingsCount: number
  expectedQuantityKg: string
  availableQuantityKg: string
}

interface FarmerSummaryCounts {
  seasonsCount: number | null
  matchesCount: number | null
  proposalsCount: number | null
}

interface BuyerDashboardCounts {
  approvedOpenDemands: number | null
  proposalsTotal: number | null
  activeAgreements: number | null
}

const EMPTY_PUBLIC_FILTERS: PublicSupplyFiltersState = {
  provinceCode: '',
  category: '',
  cropId: '',
  harvestMonth: '',
}

const MATCH_LEVEL_BADGE: Record<
  ApiOutputMatchItem['match_level'],
  { label: string; variant: BadgeVariant }
> = {
  HIGH: { label: 'Phù hợp cao', variant: 'success' },
  MEDIUM: { label: 'Khá phù hợp', variant: 'info' },
  LOW: { label: 'Tham khảo', variant: 'neutral' },
}

const LISTING_STATUS_DISPLAY: Record<string, { label: string; variant: BadgeVariant }> = {
  AVAILABLE: { label: 'Đang mở kết nối', variant: 'info' },
  PARTIALLY_COMMITTED: { label: 'Cam kết một phần', variant: 'warning' },
  FULLY_COMMITTED: { label: 'Đã cam kết đủ', variant: 'success' },
}

const CONNECTION_STEPS = [
  {
    step: 1,
    title: 'Đăng nguồn cung / nhu cầu',
    description: 'Nhà vườn khai báo sản lượng dự kiến từ mùa vụ; đơn vị thu mua đăng nhu cầu.',
  },
  {
    step: 2,
    title: 'Quản trị kiểm duyệt',
    description: 'Mọi tin đăng được kiểm tra trước khi hiển thị cho đúng nhóm vai trò.',
  },
  {
    step: 3,
    title: 'Đề nghị & phản hồi',
    description: 'Đơn vị thu mua gửi đề nghị; nhà vườn chấp nhận mới giữ chỗ sản lượng.',
  },
  {
    step: 4,
    title: 'Xác nhận kết nối',
    description: 'Hai bên cùng xác nhận thỏa thuận để mở quyền xem thông tin liên hệ.',
  },
] as const

const PRIVACY_COMMITMENTS = [
  {
    icon: MapPin,
    text: 'Tọa độ vườn (GPS) tuân theo thiết lập riêng tư; xác nhận thỏa thuận không tự động công khai GPS.',
  },
  {
    icon: Lock,
    text: 'Số điện thoại liên hệ chỉ mở khi cả hai bên xác nhận thỏa thuận và có ghi nhận lịch sử truy cập.',
  },
  {
    icon: ShieldCheck,
    text: 'MEKAGREEN kết nối thông tin cung – cầu có kiểm soát; không có giỏ hàng hay thanh toán trung gian.',
  },
] as const

const FAQ_ITEMS = [
  {
    id: 'contact-unlock',
    question: 'Khi nào hai bên xem được số điện thoại của nhau?',
    answer:
      'Chỉ sau khi cả nhà vườn và đơn vị thu mua cùng xác nhận thỏa thuận hợp lệ trên hệ thống. Mỗi lượt mở liên hệ đều được ghi nhật ký truy cập.',
  },
  {
    id: 'gps-privacy',
    question: 'Tọa độ vườn riêng tư có bị hiển thị công khai không?',
    answer:
      'Không. Tọa độ GPS chính xác luôn tuân theo cài đặt riêng tư của chủ vườn. Trang công khai chỉ hiển thị thông tin tổng hợp ở cấp tỉnh/thành khi đủ điều kiện công bố.',
  },
  {
    id: 'proposal-reserve',
    question: 'Gửi đề nghị thu mua có giữ chỗ sản lượng ngay không?',
    answer:
      'Chưa. Đề nghị đang chờ không trừ khối lượng; sản lượng chỉ được giữ chỗ khi nhà vườn bấm chấp nhận đề nghị.',
  },
  {
    id: 'agreement-scope',
    question: 'Thỏa thuận trên MEKAGREEN có thay thế hợp đồng mua bán?',
    answer:
      'Không. Thỏa thuận chỉ ghi nhận kết nối thông tin. Việc ký hợp đồng pháp lý, giao nhận và thanh toán do hai bên tự thực hiện.',
  },
] as const

/**
 * Compact display labels for the 8 post-2025 Southern Vietnam provinces/cities.
 * Official GIS GeoJSON boundary polygons are not yet available in the system
 * (Backend returns boundary_geojson: null, geo_status: UNVERIFIED_CENTROIDS_OMITTED),
 * so we display an honest interactive 8-province status grid instead of drawing fake boundaries.
 */
const SOUTHERN_PROVINCE_SHORT_LABELS: Readonly<Record<string, string>> = {
  '75': 'TP. Đồng Nai',
  '79': 'TP.HCM',
  '80': 'Tây Ninh',
  '82': 'Đồng Tháp',
  '86': 'Vĩnh Long',
  '91': 'An Giang',
  '92': 'TP. Cần Thơ',
  '96': 'Cà Mau',
}

function sanitizeMonthInput(raw: string): string {
  const trimmed = raw.trim()
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(trimmed) ? trimmed : ''
}

function formatDateVi(raw: string | null | undefined): string {
  if (!raw) return 'Chưa xác định'
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`
  }
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleDateString('vi-VN')
}

function resolveCropIconSlug(cropName?: string | null): string | null {
  const norm = normalizeVietnameseSearchText(cropName || '')
  if (!norm) return null
  for (const entry of SOUTHERN_CROP_CATALOG) {
    const entryNorm = normalizeVietnameseSearchText(entry.name)
    if (entryNorm === norm) return entry.slug
  }
  for (const entry of SOUTHERN_CROP_CATALOG) {
    const entryNorm = normalizeVietnameseSearchText(entry.name)
    if (norm.includes(entryNorm) || entryNorm.includes(norm)) return entry.slug
  }
  return null
}

function buildMapLinkUrl(filters: PublicSupplyFiltersState, overrideProvinceCode?: string): string {
  const params = new URLSearchParams()
  const province = overrideProvinceCode ?? filters.provinceCode
  if (province) params.set('province', province)
  if (filters.category) params.set('category', filters.category)
  if (filters.cropId) params.set('crop_id', filters.cropId)
  if (filters.harvestMonth) params.set('harvest_month', filters.harvestMonth)
  const qs = params.toString()
  return qs ? `/map?${qs}` : '/map'
}

/**
 * Extract ONLY the disclosed public supply branch from GET /api/public/map/stats.
 * Defense-in-depth: strictly verifies disclosed === true from Backend and respects
 * meta.min_farmers_threshold (currently 1 for consented admin-approved supply listings).
 * Never falls back to 0 for suppressed/unconsented/unapproved data.
 */
function extractPublishedSupplyData(res: PublicMapStatsResponse): SafePublishedSupplyData | null {
  const minFarmers = Math.max(1, res.meta?.min_farmers_threshold ?? 1)
  const provincesRaw = res.data?.provinces ?? []

  const disclosedProvinces: DisclosedProvinceSupplyItem[] = []
  for (const province of provincesRaw) {
    const supply = province.published_supply_stats
    if (!supply?.disclosed) continue

    const farmersCount = supply.contributing_farmers_count
    const listingsCount = supply.approved_listings_count
    const expectedRaw = supply.published_expected_quantity_kg
    const availableRaw = supply.published_available_quantity_kg

    if (
      typeof farmersCount !== 'number' ||
      !Number.isFinite(farmersCount) ||
      farmersCount < minFarmers
    ) {
      continue
    }
    if (typeof listingsCount !== 'number' || !Number.isFinite(listingsCount) || listingsCount <= 0) {
      continue
    }
    if (expectedRaw === null || availableRaw === null) {
      continue
    }
    if (!Number.isFinite(Number(expectedRaw)) || !Number.isFinite(Number(availableRaw))) {
      continue
    }

    disclosedProvinces.push({
      provinceCode: province.province_code,
      provinceName: normalizeSouthernProvinceDisplayName(
        province.province_code,
        province.province_name,
      ),
      contributingFarmersCount: farmersCount,
      approvedListingsCount: listingsCount,
      expectedQuantityKg: expectedRaw,
      availableQuantityKg: availableRaw,
    })
  }

  if (disclosedProvinces.length === 0) {
    return null
  }

  const summary = res.data?.summary
  const summaryListings = summary?.total_approved_listings_count
  const summaryExpected = summary?.total_published_supply_expected_kg
  const summaryAvailable = summary?.total_published_supply_available_kg

  const useServerSummary =
    typeof summaryListings === 'number' &&
    Number.isFinite(summaryListings) &&
    summaryListings > 0 &&
    summaryExpected !== null &&
    summaryExpected !== undefined &&
    summaryAvailable !== null &&
    summaryAvailable !== undefined &&
    Number.isFinite(Number(summaryExpected)) &&
    Number.isFinite(Number(summaryAvailable))

  const totalListings = useServerSummary
    ? summaryListings
    : disclosedProvinces.reduce((sum, item) => sum + item.approvedListingsCount, 0)
  const totalExpected = useServerSummary
    ? summaryExpected
    : disclosedProvinces
        .reduce((sum, item) => sum + Number(item.expectedQuantityKg), 0)
        .toFixed(2)
  const totalAvailable = useServerSummary
    ? summaryAvailable
    : disclosedProvinces
        .reduce((sum, item) => sum + Number(item.availableQuantityKg), 0)
        .toFixed(2)

  return {
    disclosedProvinces,
    approvedListingsCount: totalListings,
    expectedQuantityKg: totalExpected,
    availableQuantityKg: totalAvailable,
  }
}

/**
 * Extract Level 1 province-level supply presence (PRESENCE_ONLY) strictly for provinces
 * not already disclosed at Level 2 (k >= 3). Never carries counts or quantities.
 */
function extractSupplyPresenceProvinces(
  res: PublicMapStatsResponse,
  disclosedCodes: Set<string>,
): PublicMapSupplyPresenceItem[] {
  const raw = res.data?.supply_presence_provinces ?? []
  const items: PublicMapSupplyPresenceItem[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    if (entry.disclosure_level !== 'PRESENCE_ONLY') continue
    if (!entry.province_code || disclosedCodes.has(entry.province_code) || seen.has(entry.province_code)) {
      continue
    }
    seen.add(entry.province_code)
    items.push({
      province_code: entry.province_code,
      province_name: normalizeSouthernProvinceDisplayName(entry.province_code, entry.province_name),
      disclosure_level: 'PRESENCE_ONLY',
    })
  }
  return items
}

/* ============================================================================
 * PART 1 — EDITORIAL HORIZONTAL BANNER (BRAND-ALIGNED)
 * ============================================================================ */

function OutputSupportBanner({
  role,
  authLoading,
  onJumpToWorkspace,
}: {
  role: UserRole | null
  authLoading: boolean
  onJumpToWorkspace: () => void
}) {
  return (
    <section
      aria-labelledby="output-support-banner-heading"
      className="relative overflow-hidden rounded-2xl border border-emerald-900/12 bg-[#F6FBF7] shadow-2xs lg:min-h-[272px] flex items-center"
    >
      {/* Right-aligned authentic Southern Vietnam orchard photo with clean left light fade */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={outputSupportBannerImg}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-full sm:w-[74%] lg:w-[64%] object-cover object-[78%_34%] sm:object-[82%_32%] opacity-25 sm:opacity-95"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F6FBF7] via-[#F6FBF7]/92 sm:via-[#F6FBF7]/75 lg:via-[#F6FBF7]/60 to-transparent" />
      </div>

      <div className="relative z-10 w-full px-5 py-6 sm:px-8 sm:py-8 lg:py-9 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="max-w-xl space-y-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#087F5B]">
            <Sprout className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>MEKAGREEN · Hỗ trợ đầu ra</span>
          </div>

          <h1
            id="output-support-banner-heading"
            className="font-heading font-extrabold text-2xl sm:text-[32px] lg:text-[34px] text-[#063D2C] tracking-tight leading-tight"
          >
            Kết nối đầu ra nông sản Nam Bộ
          </h1>

          <p className="text-sm sm:text-[15px] text-stone-700 leading-relaxed">
            Tra cứu thống kê nguồn cung đã kiểm duyệt theo 8 tỉnh/thành Nam Bộ và kết nối có kiểm
            soát giữa nhà vườn với đơn vị thu mua.
          </p>

          <div
            className="pt-1 flex flex-wrap items-center gap-2.5"
            data-testid="output-support-hero-cta"
          >
            {authLoading ? (
              <Skeleton variant="rectangular" width={220} height={44} className="rounded-xl" />
            ) : role === 'FARMER' ? (
              <>
                <button
                  type="button"
                  onClick={onJumpToWorkspace}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Xem nhu cầu thu mua</span>
                </button>
                <Link
                  to="/farmer/output-support"
                  data-testid="output-support-role-cta"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-white/95 hover:bg-white text-[#063D2C] font-semibold text-sm border border-emerald-900/20 transition-colors"
                >
                  <Plus className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  <span>Quản lý nguồn cung</span>
                </Link>
              </>
            ) : role === 'BUYER' ? (
              <>
                <Link
                  to="/buyer/supply"
                  data-testid="output-support-role-cta"
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-sm transition-colors"
                >
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Khám phá nguồn cung</span>
                </Link>
                <Link
                  to="/buyer/demands"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-white/95 hover:bg-white text-[#063D2C] font-semibold text-sm border border-emerald-900/20 transition-colors"
                >
                  <Plus className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  <span>Đăng nhu cầu thu mua</span>
                </Link>
              </>
            ) : role === 'ADMIN' ? (
              <>
                <Link
                  to="/admin/moderation"
                  data-testid="output-support-role-cta"
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-sm transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Vào hàng đợi kiểm duyệt</span>
                </Link>
                <Link
                  to="/admin/connections"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-white/95 hover:bg-white text-[#063D2C] font-semibold text-sm border border-emerald-900/20 transition-colors"
                >
                  <Handshake className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  <span>Giám sát kết nối</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login?redirect=/farmer/output-support?tab=matches"
                  data-testid="output-support-guest-farmer-cta"
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-sm transition-colors"
                >
                  <span>Tôi có nông sản</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
                <Link
                  to="/login?redirect=/buyer/supply"
                  data-testid="output-support-guest-buyer-cta"
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-white/95 hover:bg-white text-[#063D2C] font-semibold text-sm border border-emerald-900/20 transition-colors"
                >
                  <span>Tôi cần thu mua</span>
                </Link>
                <Link
                  to="/register"
                  data-testid="output-support-register-link"
                  className="inline-flex items-center min-h-[42px] px-2 text-xs sm:text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] underline underline-offset-2"
                >
                  Đăng ký
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ============================================================================
 * PART 2 — HONEST 8-PROVINCE REGIONAL STATUS GRID (NO FABRICATED GEOJSON)
 * ============================================================================ */

function SouthernProvinceRegionalGrid({
  disclosedByCode,
  presenceByCode,
  selectedProvinceCode,
  onSelectProvince,
}: {
  disclosedByCode: Map<string, DisclosedProvinceSupplyItem>
  presenceByCode: Map<string, PublicMapSupplyPresenceItem>
  selectedProvinceCode: string
  onSelectProvince: (provinceCode: string) => void
}) {
  return (
    <div className="space-y-2" data-testid="output-support-province-grid">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
        <span className="font-semibold text-[#063D2C]">8 tỉnh/thành Nam Bộ (bấm để lọc)</span>
        <span className="inline-flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#087F5B]" aria-hidden="true" />
            Đủ điều kiện công bố
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-teal-500" aria-hidden="true" />
            Có nguồn cung
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-stone-300" aria-hidden="true" />
            Chưa có thông tin công khai
          </span>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {SOUTHERN_PROVINCE_CODES.map((code) => {
          const item = disclosedByCode.get(code)
          const presence = !item ? presenceByCode.get(code) : undefined
          const isSelected = selectedProvinceCode === code
          const shortLabel =
            SOUTHERN_PROVINCE_SHORT_LABELS[code] || normalizeSouthernProvinceDisplayName(code)
          const fullName =
            item?.provinceName ||
            presence?.province_name ||
            normalizeSouthernProvinceDisplayName(code)

          return (
            <button
              key={code}
              type="button"
              data-testid={presence ? `province-tile-presence-${code}` : `province-tile-${code}`}
              aria-pressed={isSelected}
              title={
                item
                  ? `${fullName}: ${item.contributingFarmersCount} nhà vườn · ${formatKgValue(item.availableQuantityKg)} khả dụng`
                  : presence
                    ? `${fullName}: Có nguồn cung đã duyệt (số liệu tổng hợp hiển thị khi đủ điều kiện công bố)`
                    : `${fullName}: Chưa có thông tin công khai`
              }
              onClick={() => onSelectProvince(isSelected ? '' : code)}
              className={`rounded-xl px-2.5 py-2 text-left border transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#063D2C] bg-[#087F5B] text-white shadow-2xs'
                  : item
                    ? 'border-[#9AD4B4] bg-[#ECF8F1] hover:bg-[#DFF3E7] text-[#063D2C]'
                    : presence
                      ? 'border-teal-300/90 bg-teal-50/75 hover:bg-teal-100/70 text-teal-950'
                      : 'border-stone-200/90 bg-[#FAFAF7] hover:bg-stone-100 text-stone-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold truncate">{shortLabel}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isSelected
                      ? 'bg-white'
                      : item
                        ? 'bg-[#087F5B]'
                        : presence
                          ? 'bg-teal-500'
                          : 'bg-stone-300'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div
                className={`text-[10px] mt-0.5 truncate ${
                  isSelected
                    ? 'text-emerald-50'
                    : item
                      ? 'text-[#087F5B] font-semibold'
                      : presence
                        ? 'text-teal-700 font-semibold'
                        : 'text-stone-400'
                }`}
              >
                {item
                  ? `${item.contributingFarmersCount} nhà vườn`
                  : presence
                    ? 'Có nguồn cung'
                    : 'Chưa công khai'}
              </div>
            </button>
          )
        })}
      </div>

      <p className="text-[10px] text-stone-500 leading-snug">
        Chưa tích hợp lớp ranh giới GeoJSON chính thức sau sáp nhập 2025 — hiển thị trung thực theo
        danh mục 8 tỉnh/thành chuẩn hóa, không vẽ ranh giới giả.
      </p>
    </div>
  )
}

/* ============================================================================
 * PART 3 — RIGHT COLUMN: PUBLIC REGIONAL SUPPLY STATS (GET /api/public/map/stats)
 * ============================================================================ */

function RegionalSupplyStatsCard({
  role,
  filters,
  statsStatus,
  statsErrorMessage,
  supplyData,
  presenceProvinces,
  isRefreshing,
  onSelectProvince,
  onResetFilters,
  onForceRefresh,
}: {
  role: UserRole | null
  filters: PublicSupplyFiltersState
  statsStatus: StatsStatus
  statsErrorMessage: string | null
  supplyData: SafePublishedSupplyData | null
  presenceProvinces: PublicMapSupplyPresenceItem[]
  isRefreshing: boolean
  onSelectProvince: (code: string) => void
  onResetFilters: () => void
  onForceRefresh: () => void
}) {
  const hasActiveFilters = Boolean(
    filters.provinceCode || filters.category || filters.cropId || filters.harvestMonth,
  )
  const hasDetailFilters = Boolean(filters.category || filters.cropId || filters.harvestMonth)

  const disclosedByCode = useMemo(() => {
    const map = new Map<string, DisclosedProvinceSupplyItem>()
    for (const item of supplyData?.disclosedProvinces ?? []) {
      map.set(item.provinceCode, item)
    }
    return map
  }, [supplyData])

  const presenceByCode = useMemo(() => {
    const map = new Map<string, PublicMapSupplyPresenceItem>()
    for (const item of presenceProvinces) {
      if (!disclosedByCode.has(item.province_code)) {
        map.set(item.province_code, item)
      }
    }
    return map
  }, [presenceProvinces, disclosedByCode])

  return (
    <section
      id="regional-supply-section"
      aria-labelledby="regional-supply-heading"
      data-testid="output-support-public-supply-card"
      className="bg-white border border-stone-200/90 rounded-2xl shadow-2xs flex flex-col overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
          <h2
            id="regional-supply-heading"
            className="font-heading font-bold text-base text-[#063D2C] truncate"
          >
            Nguồn cung theo khu vực
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="output-support-refresh-stats-btn"
            disabled={statsStatus === 'loading'}
            onClick={onForceRefresh}
            title="Tải lại thống kê mới nhất từ máy chủ (bỏ qua bộ nhớ đệm 30 giây)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#063D2C] bg-[#F4FAF6] hover:bg-[#E9F7EE] border border-[#CBEAD5] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#087F5B] ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>

          <Link
            to={buildMapLinkUrl(filters)}
            data-testid="output-support-open-map-link"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
          >
            <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bản đồ</span>
          </Link>
        </div>
      </div>

      <div className="p-5 flex flex-col gap-4">
        {statsStatus === 'loading' && (
          <div data-testid="output-support-stats-loading" className="space-y-3">
            <Skeleton variant="rectangular" height={110} className="rounded-xl" />
            <Skeleton variant="rectangular" height={96} className="rounded-xl" />
          </div>
        )}

        {statsStatus === 'error' && (
          <div data-testid="output-support-stats-error">
            <Alert variant="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm">
                  {statsErrorMessage || 'Không thể tải thống kê nguồn cung lúc này.'}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onForceRefresh}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Thử lại
                </Button>
              </div>
            </Alert>
          </div>
        )}

        {statsStatus === 'presence' && presenceProvinces.length > 0 && (
          <div data-testid="output-support-stats-presence" className="space-y-4">
            <div className="rounded-xl border border-teal-200/90 bg-teal-50/60 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-teal-950">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                <span>Có nguồn cung đã duyệt</span>
              </div>
              <p className="text-xs text-teal-900/90 leading-relaxed">
                Các tỉnh/thành dưới đây đã có nguồn cung được duyệt và đồng ý chia sẻ. Thống kê
                nguồn cung chi tiết sẽ hiển thị khi địa phương đủ điều kiện công bố.
              </p>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {presenceProvinces.map((prov) => (
                  <Link
                    key={prov.province_code}
                    to={buildMapLinkUrl(filters, prov.province_code)}
                    data-testid={`public-supply-presence-${prov.province_code}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-teal-200 text-xs font-semibold text-teal-900 hover:border-teal-400 transition-colors"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500" aria-hidden="true" />
                    <span>{prov.province_name}</span>
                    <span className="text-[10px] font-medium text-teal-700">· Có nguồn cung</span>
                  </Link>
                ))}
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                {role === 'BUYER' ? (
                  <Link
                    to="/buyer/supply"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
                  >
                    <span>Xem chi tiết tin nguồn cung</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                ) : role === null ? (
                  <Link
                    to="/login?redirect=/buyer/supply"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
                  >
                    <span>Thương nhân đăng nhập xem chi tiết</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                ) : null}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-[#063D2C] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xem toàn Nam Bộ</span>
                  </button>
                )}
              </div>
            </div>

            <SouthernProvinceRegionalGrid
              disclosedByCode={disclosedByCode}
              presenceByCode={presenceByCode}
              selectedProvinceCode={filters.provinceCode}
              onSelectProvince={onSelectProvince}
            />
          </div>
        )}

        {statsStatus === 'insufficient' && (
          <div data-testid="output-support-stats-insufficient" className="space-y-4">
            <div className="rounded-xl border border-stone-200 bg-[#FAFAF7] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#063D2C]">
                <ShieldCheck className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                <span>
                  {role === 'BUYER'
                    ? 'Không có nguồn cung phù hợp bộ lọc'
                    : 'Chưa có thông tin công khai'}
                </span>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                {role === 'BUYER'
                  ? hasActiveFilters
                    ? 'Hiện chưa có tin nguồn cung đã duyệt nào khớp với khu vực hoặc bộ lọc bạn đang chọn.'
                    : 'Hiện chưa có tin nguồn cung đã duyệt đang mở thu mua trên toàn Nam Bộ.'
                  : hasDetailFilters
                    ? 'Chưa có thống kê nguồn cung đủ điều kiện công bố theo bộ lọc chi tiết hiện tại.'
                    : hasActiveFilters
                      ? 'Tỉnh/thành đang chọn chưa có thông tin nguồn cung công khai.'
                      : 'Chưa có thông tin nguồn cung công khai. Trạng thái Có nguồn cung và thống kê nguồn cung hiển thị theo từng tỉnh/thành khi có dữ liệu đã duyệt và đồng ý chia sẻ.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer pt-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Xem toàn Nam Bộ</span>
                </button>
              )}
            </div>

            <SouthernProvinceRegionalGrid
              disclosedByCode={disclosedByCode}
              presenceByCode={presenceByCode}
              selectedProvinceCode={filters.provinceCode}
              onSelectProvince={onSelectProvince}
            />
          </div>
        )}

        {statsStatus === 'ready' && supplyData && (
          <div data-testid="output-support-stats-ready" className="space-y-4">
            {/* Compact KPI Strip */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#F4FAF6] border border-[#CBEAD5] px-3 py-2.5">
                <div className="text-[11px] font-medium text-stone-600">Tin đã duyệt</div>
                <div
                  data-testid="public-supply-kpi-listings"
                  className="font-heading font-extrabold text-base sm:text-lg text-[#063D2C] tabular-nums mt-0.5"
                >
                  {supplyData.approvedListingsCount}
                </div>
              </div>
              <div className="rounded-xl bg-[#F4FAF6] border border-[#CBEAD5] px-3 py-2.5">
                <div className="text-[11px] font-medium text-stone-600">Dự kiến</div>
                <div
                  data-testid="public-supply-kpi-expected"
                  className="font-heading font-extrabold text-sm sm:text-base text-[#063D2C] tabular-nums truncate mt-0.5"
                >
                  {formatKgValue(supplyData.expectedQuantityKg)}
                </div>
              </div>
              <div className="rounded-xl bg-[#F4FAF6] border border-[#CBEAD5] px-3 py-2.5">
                <div className="text-[11px] font-medium text-stone-600">Khả dụng</div>
                <div
                  data-testid="public-supply-kpi-available"
                  className="font-heading font-extrabold text-sm sm:text-base text-[#087F5B] tabular-nums truncate mt-0.5"
                >
                  {formatKgValue(supplyData.availableQuantityKg)}
                </div>
              </div>
            </div>

            {/* Disclosed Province Table (Full width inside card — clean, scannable) */}
            <div className="overflow-x-auto rounded-xl border border-stone-200/80">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#FAFAF7] border-b border-stone-200/80 text-stone-500 text-left">
                    <th className="py-2 pl-3 pr-2 font-semibold">Tỉnh/Thành công bố</th>
                    <th className="py-2 px-2 font-semibold text-right">Nhà vườn</th>
                    <th className="py-2 pl-2 pr-3 font-semibold text-right">Khả dụng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {supplyData.disclosedProvinces.map((prov) => (
                    <tr
                      key={prov.provinceCode}
                      data-testid={`public-supply-province-${prov.provinceCode}`}
                      className="hover:bg-[#F7FBF8] transition-colors"
                    >
                      <td className="py-2.5 pl-3 pr-2 font-semibold text-[#063D2C]">
                        <Link
                          to={buildMapLinkUrl(filters, prov.provinceCode)}
                          className="hover:text-[#087F5B] hover:underline"
                        >
                          {prov.provinceName}
                        </Link>
                      </td>
                      <td className="py-2.5 px-2 text-right text-stone-700 font-semibold tabular-nums">
                        {prov.contributingFarmersCount}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-right font-bold text-[#087F5B] tabular-nums whitespace-nowrap">
                        {formatKgValue(prov.availableQuantityKg)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Additional Level 1 Presence provinces (1–2 consented farmers, zero numbers) */}
            {presenceProvinces.length > 0 && (
              <div
                data-testid="output-support-extra-presence"
                className="rounded-xl border border-teal-200/80 bg-teal-50/50 px-3 py-2.5 space-y-1.5"
              >
                <div className="text-[11px] font-semibold text-teal-900">
                  Tỉnh/thành đã có nguồn cung (chưa hiển thị số liệu tổng hợp):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {presenceProvinces.map((prov) => (
                    <Link
                      key={prov.province_code}
                      to={buildMapLinkUrl(filters, prov.province_code)}
                      data-testid={`public-supply-presence-${prov.province_code}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-teal-200 text-[11px] font-semibold text-teal-800 hover:border-teal-400"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500" aria-hidden="true" />
                      <span>{prov.province_name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Honest 8-Province Interactive Selector */}
            <SouthernProvinceRegionalGrid
              disclosedByCode={disclosedByCode}
              presenceByCode={presenceByCode}
              selectedProvinceCode={filters.provinceCode}
              onSelectProvince={onSelectProvince}
            />
          </div>
        )}

        {/* Honest disclosure caption — plain Vietnamese, non-realtime behavior */}
        <div className="pt-3 border-t border-stone-100 flex items-start gap-2 text-[11px] text-stone-500 leading-relaxed">
          <ShieldCheck className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Dữ liệu cập nhật theo lần tra cứu (không tự đẩy theo thời gian thực). Thống kê nguồn
            cung tổng hợp chỉ hiển thị khi địa phương{' '}
            <strong className="text-stone-700">đủ điều kiện công bố</strong>. Bấm{' '}
            <strong className="text-stone-700">Làm mới</strong> để cập nhật.
          </span>
        </div>
      </div>
    </section>
  )
}

/* ============================================================================
 * PART 4 — LEFT COLUMN: ROLE-SCOPED WORKSPACE (REAL DATA ONLY)
 * ============================================================================ */

function CropThumbIcon({ cropName }: { cropName?: string | null }) {
  const slug = resolveCropIconSlug(cropName)
  return (
    <div className="w-12 h-12 rounded-xl bg-[#F4FAF6] border border-[#CBEAD5] flex items-center justify-center shrink-0">
      {slug ? (
        <CropCatalogIcon slug={slug} className="w-8 h-8" />
      ) : (
        <Sprout className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
      )}
    </div>
  )
}

function GuestConnectionCard() {
  return (
    <section
      id="role-workspace-section"
      aria-labelledby="role-tools-guest-heading"
      data-testid="output-support-role-guest"
      className="bg-white border border-stone-200/90 rounded-2xl shadow-2xs overflow-hidden flex flex-col"
    >
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-2">
          <Handshake className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
          <h2
            id="role-tools-guest-heading"
            className="font-heading font-bold text-base text-[#063D2C]"
          >
            Kết nối nhà vườn và đơn vị thu mua
          </h2>
        </div>
        <Badge variant="neutral" size="sm">
          Cần đăng nhập
        </Badge>
      </div>

      <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
        <p className="text-sm text-stone-600 leading-relaxed">
          Để bảo vệ thông tin riêng tư của nhà vườn và đơn vị thu mua, danh sách nhu cầu thu mua
          chi tiết và nguồn cung đã duyệt chỉ hiển thị sau khi đăng nhập đúng tài khoản.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="rounded-xl border border-stone-200/90 bg-[#FAFAF7] p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#E9F7EE] border border-[#CBEAD5] text-[#087F5B] flex items-center justify-center shrink-0">
                  <Sprout className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="font-heading font-bold text-sm text-[#063D2C]">
                  Dành cho nông dân
                </h3>
              </div>
              <ul className="space-y-1.5 text-xs text-stone-600">
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Đăng tin nguồn cung gắn với mùa vụ & nhật ký canh tác.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Xem nhu cầu thu mua đã duyệt và gợi ý khớp mùa vụ.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Chấp nhận hoặc từ chối đề nghị thu mua minh bạch.</span>
                </li>
              </ul>
            </div>

            <Link
              to="/login?redirect=/farmer/output-support?tab=matches"
              className="inline-flex items-center justify-center gap-1.5 w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-xs transition-colors"
            >
              <span>Đăng nhập Nông dân</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-xl border border-stone-200/90 bg-[#FAFAF7] p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#E9F7EE] border border-[#CBEAD5] text-[#087F5B] flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="font-heading font-bold text-sm text-[#063D2C]">
                  Dành cho thương nhân
                </h3>
              </div>
              <ul className="space-y-1.5 text-xs text-stone-600">
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Tìm nguồn cung đã kiểm duyệt theo tỉnh, nhóm cây, tiêu chuẩn.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Đăng nhu cầu thu mua để hệ thống đối chiếu tới nhà vườn.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Gửi đề nghị và xác nhận thỏa thuận để mở liên hệ.</span>
                </li>
              </ul>
            </div>

            <Link
              to="/login?redirect=/buyer/supply"
              className="inline-flex items-center justify-center gap-1.5 w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white hover:bg-[#E9F7EE] text-[#063D2C] font-semibold text-xs border border-emerald-900/20 transition-colors"
            >
              <span>Đăng nhập Thương nhân</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

function FarmerDemandsWorkspaceCard({
  publicFilters,
  onSummaryLoaded,
}: {
  publicFilters: PublicSupplyFiltersState
  onSummaryLoaded: (summary: FarmerSummaryCounts) => void
}) {
  const [status, setStatus] = useState<QuickToolStatus>('loading')
  const [matches, setMatches] = useState<ApiOutputMatchItem[]>([])
  const [approvedDemands, setApprovedDemands] = useState<ApiBuyerDemand[]>([])
  const [totalDemandsCount, setTotalDemandsCount] = useState<number>(0)
  const [evaluatedSeasonsCount, setEvaluatedSeasonsCount] = useState<number>(0)
  const [disclaimer, setDisclaimer] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState(0)
  const reqSeqRef = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    const seq = ++reqSeqRef.current
    let active = true

    const loadFarmerData = async () => {
      setStatus('loading')
      setErrorMessage(null)

      const demandParams: Record<string, string | number> = { page: 1, per_page: 4 }
      if (publicFilters.provinceCode) demandParams.province_code = publicFilters.provinceCode
      if (publicFilters.category) demandParams.category = publicFilters.category

      try {
        const [matchesRes, demandsRes, proposalsRes] = await Promise.all([
          apiClient.get<ApiOutputMatchResponse>('/farmer/output-matches', {
            signal: controller.signal,
          }),
          apiClient.get<ApiPaginatedResponse<ApiBuyerDemand>>('/farmer/buyer-demands', {
            params: demandParams,
            signal: controller.signal,
          }),
          apiClient
            .get<ApiPaginatedResponse<unknown>>('/farmer/proposals', {
              params: { page: 1, per_page: 1 },
              signal: controller.signal,
            })
            .catch(() => null),
        ])

        if (!active || seq !== reqSeqRef.current) return

        const matchItems = matchesRes.data?.data ?? []
        const demandItems = demandsRes.data?.data ?? []
        const seasonsCount = matchesRes.data?.meta?.evaluated_seasons_count ?? 0
        const proposalsTotal = proposalsRes?.data?.meta?.total ?? 0

        setMatches(matchItems.slice(0, 4))
        setApprovedDemands(demandItems.slice(0, 4))
        setTotalDemandsCount(demandsRes.data?.meta?.total ?? demandItems.length)
        setEvaluatedSeasonsCount(seasonsCount)
        setDisclaimer(matchesRes.data?.meta?.advisory_disclaimer ?? '')
        onSummaryLoaded({
          seasonsCount,
          matchesCount: matchItems.length,
          proposalsCount: proposalsTotal,
        })

        const hasAny = matchItems.length > 0 || demandItems.length > 0
        setStatus(hasAny ? 'ready' : 'empty')
      } catch (err: unknown) {
        if (!active || seq !== reqSeqRef.current || isAbortError(err)) return
        const parsed = parseApiValidationError(
          err,
          'Không thể tải danh sách nhu cầu thu mua lúc này.',
        )
        setErrorMessage(parsed.message)
        setStatus('error')
      }
    }

    void loadFarmerData()
    return () => {
      active = false
      controller.abort()
    }
  }, [publicFilters.provinceCode, publicFilters.category, retryTick, onSummaryLoaded])

  const showingMatches = matches.length > 0 && !publicFilters.provinceCode && !publicFilters.category

  return (
    <section
      id="role-workspace-section"
      aria-labelledby="farmer-quick-matches-heading"
      data-testid="output-support-role-farmer"
      className="bg-white border border-stone-200/90 rounded-2xl shadow-2xs overflow-hidden flex flex-col"
    >
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Store className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
          <h2
            id="farmer-quick-matches-heading"
            className="font-heading font-bold text-base text-[#063D2C] truncate"
          >
            {showingMatches ? 'Nhu cầu thu mua phù hợp' : 'Nhu cầu thu mua đã duyệt'}
          </h2>
          {status === 'ready' && (
            <span className="text-xs font-medium text-stone-500 shrink-0">
              ({showingMatches ? `${matches.length} gợi ý` : `${totalDemandsCount} kết quả`})
            </span>
          )}
        </div>

        <Link
          to="/farmer/output-support?tab=matches"
          data-testid="farmer-view-all-matches"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] shrink-0"
        >
          <span>Xem tất cả</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        {status === 'loading' && (
          <div data-testid="farmer-matches-loading" className="space-y-3">
            <Skeleton variant="rectangular" height={84} className="rounded-xl" />
            <Skeleton variant="rectangular" height={84} className="rounded-xl" />
            <Skeleton variant="rectangular" height={84} className="rounded-xl" />
          </div>
        )}

        {status === 'error' && (
          <Alert variant="error" data-testid="farmer-matches-error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm">{errorMessage}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRetryTick((t) => t + 1)}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Thử lại
              </Button>
            </div>
          </Alert>
        )}

        {status === 'empty' && (
          <div
            data-testid="farmer-matches-empty"
            className="rounded-xl border border-stone-200 bg-[#FAFAF7] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 my-auto"
          >
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#063D2C]">
                Chưa có nhu cầu thu mua phù hợp
              </div>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                {evaluatedSeasonsCount === 0
                  ? 'Bạn chưa có mùa vụ đang hoạt động hoặc chưa có nhu cầu thu mua đã duyệt theo bộ lọc hiện tại.'
                  : 'Hiện chưa có nhu cầu thu mua đã duyệt khớp với bộ lọc hoặc mùa vụ của bạn.'}
              </p>
            </div>

            <Link
              to={evaluatedSeasonsCount === 0 ? '/farmer/seasons' : '/farmer/output-support'}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-xs shrink-0"
            >
              <span>{evaluatedSeasonsCount === 0 ? 'Tạo mùa vụ' : 'Đăng nguồn cung'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}

        {status === 'ready' && (
          <div className="space-y-3" data-testid="farmer-matches-list">
            {showingMatches
              ? matches.map((item) => {
                  const levelMeta = MATCH_LEVEL_BADGE[item.match_level]
                  const demand = item.buyer_demand
                  const provinceLabel = demand.province?.name || 'Toàn khu vực Nam Bộ'

                  return (
                    <div
                      key={`${item.crop_season.id}-${demand.id}`}
                      data-testid="farmer-match-card"
                      className="rounded-xl border border-stone-200/90 hover:border-[#087F5B]/45 bg-[#FAFAF7]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <CropThumbIcon cropName={demand.crop_name || item.crop_season.crop_name} />
                        <div className="min-w-0 space-y-1">
                          <h3 className="font-heading font-bold text-sm text-[#063D2C] line-clamp-1">
                            {demand.title || demand.crop_name}
                          </h3>
                          <div className="flex items-center gap-1.5 text-xs text-stone-600">
                            <Building2 className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {demand.buyer_organization?.display_name || 'Đơn vị thu mua'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <Badge variant={levelMeta.variant} size="sm">
                              {levelMeta.label} · {item.match_score}đ
                            </Badge>
                            {demand.crop_name && (
                              <span className="text-[11px] font-semibold text-[#063D2C] bg-[#E9F7EE] px-2 py-0.5 rounded-full">
                                {demand.crop_name}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 border-stone-200/70 pt-2.5 sm:pt-0">
                        <div className="space-y-0.5 text-xs text-stone-600 sm:text-right">
                          <div className="flex items-center sm:justify-end gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                            <span>{provinceLabel}</span>
                          </div>
                          <div className="flex items-center sm:justify-end gap-1 font-semibold text-[#063D2C]">
                            <Package className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                            <span>{formatKgValue(demand.required_quantity_kg)}</span>
                          </div>
                          <div className="flex items-center sm:justify-end gap-1 text-[11px] text-stone-500">
                            <Calendar className="w-3 h-3 text-stone-400 shrink-0" aria-hidden="true" />
                            <span>
                              {formatDateVi(demand.needed_from_date)} –{' '}
                              {formatDateVi(demand.needed_to_date)}
                            </span>
                          </div>
                        </div>

                        <Link
                          to={`/farmer/output-support?tab=matches&season_id=${item.crop_season.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-[#E9F7EE] hover:border-[#087F5B] text-[#063D2C] font-semibold text-xs transition-colors"
                        >
                          <span>Xem chi tiết</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  )
                })
              : approvedDemands.map((demand) => {
                  const provinceLabel = demand.province?.name || 'Toàn khu vực Nam Bộ'
                  return (
                    <div
                      key={demand.id}
                      data-testid="farmer-demand-card"
                      className="rounded-xl border border-stone-200/90 hover:border-[#087F5B]/45 bg-[#FAFAF7]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <CropThumbIcon cropName={demand.crop_name} />
                        <div className="min-w-0 space-y-1">
                          <h3 className="font-heading font-bold text-sm text-[#063D2C] line-clamp-1">
                            {demand.title || demand.crop_name}
                          </h3>
                          <div className="flex items-center gap-1.5 text-xs text-stone-600">
                            <Building2 className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {demand.buyer_organization?.display_name || 'Đơn vị thu mua'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {demand.crop_name && (
                              <span className="text-[11px] font-semibold text-[#063D2C] bg-[#E9F7EE] px-2 py-0.5 rounded-full">
                                {demand.crop_name}
                              </span>
                            )}
                            {demand.quality_requirements && (
                              <span className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200/70 px-2 py-0.5 rounded-full truncate max-w-[180px]">
                                {demand.quality_requirements}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 border-stone-200/70 pt-2.5 sm:pt-0">
                        <div className="space-y-0.5 text-xs text-stone-600 sm:text-right">
                          <div className="flex items-center sm:justify-end gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                            <span>{provinceLabel}</span>
                          </div>
                          <div className="flex items-center sm:justify-end gap-1 font-semibold text-[#063D2C]">
                            <Package className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                            <span>{formatKgValue(demand.required_quantity_kg)}</span>
                          </div>
                          <div className="flex items-center sm:justify-end gap-1 text-[11px] text-stone-500">
                            <Calendar className="w-3 h-3 text-stone-400 shrink-0" aria-hidden="true" />
                            <span>
                              {formatDateVi(demand.needed_from_date)} –{' '}
                              {formatDateVi(demand.needed_to_date)}
                            </span>
                          </div>
                        </div>

                        <Link
                          to="/farmer/output-support?tab=matches"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-[#E9F7EE] hover:border-[#087F5B] text-[#063D2C] font-semibold text-xs transition-colors"
                        >
                          <span>Xem chi tiết</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  )
                })}

            {disclaimer && (
              <p className="text-[11px] text-stone-500 leading-relaxed pt-1">{disclaimer}</p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function BuyerSuppliesWorkspaceCard({
  publicFilters,
  onDashboardLoaded,
}: {
  publicFilters: PublicSupplyFiltersState
  onDashboardLoaded: (counts: BuyerDashboardCounts) => void
}) {
  const [keyword, setKeyword] = useState('')
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const [status, setStatus] = useState<QuickToolStatus>('loading')
  const [supplies, setSupplies] = useState<ApiApprovedHarvestSupply[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState(0)
  const [dashboardReloadTick, setDashboardReloadTick] = useState(0)
  const [proposalSuccessBanner, setProposalSuccessBanner] = useState<string | null>(null)
  const [detailSupply, setDetailSupply] = useState<ApiApprovedHarvestSupply | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [proposalTarget, setProposalTarget] = useState<ApiApprovedHarvestSupply | null>(null)
  const reqSeqRef = useRef(0)

  const viewAllSupplyHref = useMemo(() => {
    const params = new URLSearchParams()
    if (publicFilters.provinceCode) params.set('province_code', publicFilters.provinceCode)
    if (publicFilters.category) params.set('category', publicFilters.category)
    if (publicFilters.cropId) params.set('crop_id', publicFilters.cropId)
    if (publicFilters.harvestMonth) params.set('harvest_month', publicFilters.harvestMonth)
    if (debouncedKeyword) params.set('q', debouncedKeyword)
    const qs = params.toString()
    return qs ? `/buyer/supply?${qs}` : '/buyer/supply'
  }, [
    publicFilters.provinceCode,
    publicFilters.category,
    publicFilters.cropId,
    publicFilters.harvestMonth,
    debouncedKeyword,
  ])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [keyword])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    apiClient
      .get<{
        data?: {
          demands?: { approved_open?: number }
          proposals?: { total?: number }
          agreements?: { active_count?: number }
        }
      }>('/buyer/dashboard', { signal: controller.signal })
      .then((res) => {
        if (!active) return
        onDashboardLoaded({
          approvedOpenDemands: res.data?.data?.demands?.approved_open ?? 0,
          proposalsTotal: res.data?.data?.proposals?.total ?? 0,
          activeAgreements: res.data?.data?.agreements?.active_count ?? 0,
        })
      })
      .catch(() => {
        // Non-blocking summary strip
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [onDashboardLoaded, dashboardReloadTick])

  useEffect(() => {
    const controller = new AbortController()
    const seq = ++reqSeqRef.current
    let active = true

    const loadSupplies = async () => {
      setStatus('loading')
      setErrorMessage(null)

      const params: Record<string, string | number> = { page: 1, per_page: 12 }
      if (debouncedKeyword) params.q = debouncedKeyword
      if (publicFilters.provinceCode) params.province_code = publicFilters.provinceCode
      if (publicFilters.category) params.category = publicFilters.category
      if (publicFilters.cropId) params.crop_id = Number(publicFilters.cropId)
      if (publicFilters.harvestMonth) params.harvest_month = publicFilters.harvestMonth
      if (onlyAvailable) params.only_available = 1

      try {
        const res = await apiClient.get<ApiPaginatedResponse<ApiApprovedHarvestSupply>>(
          '/buyer/approved-supplies',
          { params, signal: controller.signal },
        )
        if (!active || seq !== reqSeqRef.current) return

        const items = res.data?.data ?? []
        setSupplies(items)
        setTotalCount(res.data?.meta?.total ?? items.length)
        setStatus(items.length > 0 ? 'ready' : 'empty')
      } catch (err: unknown) {
        if (!active || seq !== reqSeqRef.current || isAbortError(err)) return
        const parsed = parseApiValidationError(
          err,
          'Không thể tải danh sách nguồn cung đã duyệt lúc này.',
        )
        setErrorMessage(parsed.message)
        setStatus('error')
      }
    }

    void loadSupplies()
    return () => {
      active = false
      controller.abort()
    }
  }, [
    debouncedKeyword,
    publicFilters.provinceCode,
    publicFilters.category,
    publicFilters.cropId,
    publicFilters.harvestMonth,
    onlyAvailable,
    retryTick,
  ])

  const handleOpenDetail = async (supply: ApiApprovedHarvestSupply) => {
    setDetailSupply(supply)
    setDetailError(null)
    setLoadingDetail(true)
    try {
      const fresh = await buyerDemandService.getApprovedSupplyDetail(supply.id)
      setDetailSupply(fresh)
    } catch (err) {
      setDetailError(
        parseApiValidationError(err, 'Không thể tải chi tiết nguồn cung.').message,
      )
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleOpenProposal = (supply: ApiApprovedHarvestSupply) => {
    setDetailSupply(null)
    setProposalTarget(supply)
  }

  const handleProposalSuccess = (message: string) => {
    setProposalTarget(null)
    setProposalSuccessBanner(message)
    setRetryTick((t) => t + 1)
    setDashboardReloadTick((t) => t + 1)
  }

  return (
    <section
      id="role-workspace-section"
      aria-labelledby="buyer-quick-supply-heading"
      data-testid="output-support-role-buyer"
      className="bg-white border border-stone-200/90 rounded-2xl shadow-2xs overflow-hidden flex flex-col"
    >
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Package className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
          <h2
            id="buyer-quick-supply-heading"
            className="font-heading font-bold text-base text-[#063D2C] truncate"
          >
            Nguồn cung nông sản đã duyệt
          </h2>
          {status === 'ready' && (
            <span className="text-xs font-medium text-stone-500 shrink-0">
              ({totalCount} tin)
            </span>
          )}
        </div>

        <Link
          to={viewAllSupplyHref}
          data-testid="buyer-view-all-supplies"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] shrink-0"
        >
          <span>Mở bộ lọc đầy đủ</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Buyer-only quick keyword + availability controls (supported by GET /api/buyer/approved-supplies) */}
      <div className="px-5 py-3 bg-[#FAFAF7] border-b border-stone-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            data-testid="buyer-quick-search"
            aria-label="Tìm theo tên cây trồng hoặc giống"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm theo tên cây trồng, giống..."
            className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-stone-300 bg-white text-xs sm:text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer select-none shrink-0">
          <input
            type="checkbox"
            data-testid="buyer-quick-only-available"
            checked={onlyAvailable}
            onChange={(e) => setOnlyAvailable(e.target.checked)}
            className="w-4 h-4 rounded border-stone-300 text-[#087F5B] focus:ring-[#087F5B]"
          />
          <span>Chỉ tin còn hàng</span>
        </label>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-3">
        {proposalSuccessBanner && (
          <Alert variant="success">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span>{proposalSuccessBanner}</span>
              <div className="flex items-center gap-3 shrink-0">
                <Link
                  to="/buyer/proposals"
                  className="font-semibold underline text-emerald-900"
                >
                  Xem đề nghị đã gửi
                </Link>
                <button
                  type="button"
                  onClick={() => setProposalSuccessBanner(null)}
                  className="underline cursor-pointer"
                >
                  Ẩn
                </button>
              </div>
            </div>
          </Alert>
        )}

        {status === 'loading' && (
          <div data-testid="buyer-supplies-loading" className="space-y-3">
            <Skeleton variant="rectangular" height={84} className="rounded-xl" />
            <Skeleton variant="rectangular" height={84} className="rounded-xl" />
            <Skeleton variant="rectangular" height={84} className="rounded-xl" />
          </div>
        )}

        {status === 'error' && (
          <Alert variant="error" data-testid="buyer-supplies-error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm">{errorMessage}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRetryTick((t) => t + 1)}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Thử lại
              </Button>
            </div>
          </Alert>
        )}

        {status === 'empty' && (
          <div
            data-testid="buyer-supplies-empty"
            className="rounded-xl border border-stone-200 bg-[#FAFAF7] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 my-auto"
          >
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#063D2C]">
                Không tìm thấy nguồn cung đã duyệt phù hợp
              </div>
              <p className="text-xs sm:text-sm text-stone-600">
                Thử mở rộng bộ lọc phía trên hoặc đăng nhu cầu thu mua để hệ thống đối chiếu tới
                nhà vườn.
              </p>
            </div>
            <Link
              to="/buyer/demands"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đăng nhu cầu</span>
            </Link>
          </div>
        )}

        {status === 'ready' && (
          <div className="space-y-3" data-testid="buyer-supplies-list">
            {supplies.map((item) => {
              const statusMeta = LISTING_STATUS_DISPLAY[item.status] ?? {
                label: item.status,
                variant: 'neutral' as BadgeVariant,
              }
              const locationLabel = [item.location?.commune_name, item.location?.province_name]
                .filter(Boolean)
                .join(', ')
              const titleText = (() => {
                const baseName = item.crop_name?.trim() || 'Nông sản'
                const variety = item.variety?.trim()
                if (!variety || baseName.toLowerCase().includes(variety.toLowerCase())) {
                  return baseName
                }
                return `${baseName} – ${variety}`
              })()
              const canPropose = canSubmitProposalForSupply(item)

              return (
                <div
                  key={item.id}
                  data-testid={`buyer-supply-card-${item.id}`}
                  className="rounded-xl border border-stone-200/90 hover:border-[#087F5B]/45 bg-[#FAFAF7]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <CropThumbIcon cropName={item.crop_name} />
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-heading font-bold text-sm text-[#063D2C] line-clamp-1">
                        {titleText}
                      </h3>
                      <div className="text-xs text-stone-600 truncate">
                        {item.producer_summary?.farm_name || 'Nhà vườn đã công bố nguồn cung'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <Badge variant={statusMeta.variant} size="sm">
                          {statusMeta.label}
                        </Badge>
                        {item.producer_summary?.farming_standard && (
                          <span className="text-[11px] font-semibold text-[#087F5B] bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-full">
                            {item.producer_summary.farming_standard}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end justify-between gap-2.5 shrink-0 border-t sm:border-t-0 border-stone-200/70 pt-2.5 sm:pt-0">
                    <div className="space-y-0.5 text-xs text-stone-600 sm:text-right">
                      {locationLabel && (
                        <div className="flex items-center sm:justify-end gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                          <span className="truncate max-w-[220px] sm:max-w-[180px]">{locationLabel}</span>
                        </div>
                      )}
                      <div className="font-semibold text-[#063D2C]">
                        Còn {formatKgValue(item.available_quantity_kg)}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        Dự kiến: {formatDateVi(item.expected_harvest_date)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => void handleOpenDetail(item)}
                        data-testid={`output-support-view-supply-${item.id}`}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-[#E9F7EE] hover:border-[#087F5B] text-[#063D2C] font-semibold text-xs whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Chi tiết</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canPropose}
                        onClick={() => handleOpenProposal(item)}
                        data-testid={`output-support-propose-supply-${item.id}`}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#087F5B] hover:bg-[#063D2C] disabled:opacity-45 text-white font-semibold text-xs whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{canPropose ? 'Gửi đề nghị' : 'Tạm hết'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <BuyerSupplyDetailModal
        isOpen={detailSupply !== null}
        supply={detailSupply}
        loading={loadingDetail}
        error={detailError}
        onClose={() => {
          setDetailSupply(null)
          setDetailError(null)
        }}
        onOpenProposal={handleOpenProposal}
      />

      <BuyerProposalSubmitModal
        supply={proposalTarget}
        onClose={() => setProposalTarget(null)}
        onSuccess={handleProposalSuccess}
      />
    </section>
  )
}

function AdminWorkspaceCard() {
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    apiClient
      .get<{ data?: AdminDashboardData }>('/admin/dashboard', { signal: controller.signal })
      .then((res) => {
        if (active && res.data?.data) setData(res.data.data)
      })
      .catch(() => {
        // Non-blocking fallback to shortcut links
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  return (
    <section
      id="role-workspace-section"
      aria-labelledby="admin-quick-shortcut-heading"
      data-testid="output-support-role-admin"
      className="bg-white border border-stone-200/90 rounded-2xl shadow-2xs overflow-hidden flex flex-col"
    >
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
          <h2
            id="admin-quick-shortcut-heading"
            className="font-heading font-bold text-base text-[#063D2C]"
          >
            Điều phối kiểm duyệt & kết nối
          </h2>
        </div>
        <Link
          to="/admin"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
        >
          <span>Tổng quan Quản trị</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Skeleton variant="rectangular" height={86} className="rounded-xl" />
            <Skeleton variant="rectangular" height={86} className="rounded-xl" />
            <Skeleton variant="rectangular" height={86} className="rounded-xl" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-stone-200 bg-[#FAFAF7] p-4 space-y-1">
              <div className="text-xs text-stone-600">Nguồn cung chờ duyệt</div>
              <div className="font-heading font-extrabold text-2xl text-[#063D2C]">
                {data?.moderation?.pending_listings ?? '—'}
              </div>
              <Link
                to="/admin/moderation"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:underline"
              >
                <span>Duyệt ngay →</span>
              </Link>
            </div>

            <div className="rounded-xl border border-stone-200 bg-[#FAFAF7] p-4 space-y-1">
              <div className="text-xs text-stone-600">Nhu cầu chờ duyệt</div>
              <div className="font-heading font-extrabold text-2xl text-[#063D2C]">
                {data?.moderation?.pending_demands ?? '—'}
              </div>
              <Link
                to="/admin/moderation"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:underline"
              >
                <span>Kiểm tra →</span>
              </Link>
            </div>

            <div className="rounded-xl border border-stone-200 bg-[#FAFAF7] p-4 space-y-1">
              <div className="text-xs text-stone-600">Thỏa thuận đang chạy</div>
              <div className="font-heading font-extrabold text-2xl text-[#087F5B]">
                {data?.connections?.agreements_active ?? '—'}
              </div>
              <Link
                to="/admin/connections"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:underline"
              >
                <span>Giám sát →</span>
              </Link>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Link
            to="/admin/moderation"
            data-testid="admin-shortcut-moderation"
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-xs sm:text-sm transition-colors"
          >
            <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
            <span>Kiểm duyệt tin</span>
          </Link>
          <Link
            to="/admin/connections"
            data-testid="admin-shortcut-connections"
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-[#063D2C] font-semibold text-xs sm:text-sm transition-colors"
          >
            <Handshake className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
            <span>Giám sát kết nối</span>
          </Link>
          <Link
            to="/admin/users"
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-[#063D2C] font-semibold text-xs sm:text-sm transition-colors"
          >
            <Users className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
            <span>Quản lý tài khoản</span>
          </Link>
        </div>
      </div>
    </section>
  )
}

/* ============================================================================
 * PART 5 — PERSONALIZED SUMMARY STRIP (ROLE-AWARE) + COMPACT PROCESS / FAQ
 * ============================================================================ */

function RoleSummaryStrip({
  role,
  farmerSummary,
  buyerSummary,
}: {
  role: UserRole | null
  farmerSummary: FarmerSummaryCounts
  buyerSummary: BuyerDashboardCounts
}) {
  if (role === 'FARMER') {
    return (
      <section
        id="personal-summary-section"
        aria-label="Mùa vụ và kết nối của bạn"
        data-testid="output-support-farmer-summary"
        className="rounded-2xl border border-[#CBEAD5] bg-[#F2FAF5] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#CBEAD5] text-[#087F5B] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-[#063D2C]">
                Mùa vụ và kết nối của bạn
              </h2>
              <p className="text-xs sm:text-sm text-stone-600">
                Số liệu thực tế từ cổng Nông dân giúp bạn theo dõi nhanh mùa vụ và đề nghị thu mua.
              </p>
            </div>
          </div>

          <Link
            to="/farmer/seasons"
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-sm transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Quản lý mùa vụ</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Link
            to="/farmer/seasons"
            className="group rounded-xl bg-white border border-stone-200/90 hover:border-[#087F5B] hover:shadow-xs p-4 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600">Mùa vụ đang có</span>
              <span className="w-7 h-7 rounded-lg bg-[#E9F7EE] text-[#087F5B] flex items-center justify-center shrink-0">
                <Sprout className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="font-heading font-extrabold text-2xl sm:text-[28px] leading-none text-[#063D2C] tabular-nums">
              {farmerSummary.seasonsCount ?? '—'}
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] group-hover:text-[#063D2C]">
              <span>Quản lý mùa vụ</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/farmer/output-support?tab=matches"
            className="group rounded-xl bg-white border border-stone-200/90 hover:border-[#087F5B] hover:shadow-xs p-4 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600">Nhu cầu phù hợp</span>
              <span className="w-7 h-7 rounded-lg bg-[#E9F7EE] text-[#087F5B] flex items-center justify-center shrink-0">
                <Store className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="font-heading font-extrabold text-2xl sm:text-[28px] leading-none text-[#063D2C] tabular-nums">
              {farmerSummary.matchesCount ?? '—'}
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] group-hover:text-[#063D2C]">
              <span>Xem gợi ý kết nối</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/farmer/proposals"
            data-testid="farmer-shortcut-proposals"
            className="group rounded-xl bg-white border border-stone-200/90 hover:border-[#087F5B] hover:shadow-xs p-4 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600">Đề nghị kết nối</span>
              <span className="w-7 h-7 rounded-lg bg-[#E9F7EE] text-[#087F5B] flex items-center justify-center shrink-0">
                <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="font-heading font-extrabold text-2xl sm:text-[28px] leading-none text-[#063D2C] tabular-nums">
              {farmerSummary.proposalsCount ?? '—'}
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] group-hover:text-[#063D2C]">
              <span>Theo dõi đề nghị</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>
        </div>
      </section>
    )
  }

  if (role === 'BUYER') {
    return (
      <section
        id="personal-summary-section"
        aria-label="Hoạt động thu mua của bạn"
        data-testid="output-support-buyer-summary"
        className="rounded-2xl border border-[#CBEAD5] bg-[#F2FAF5] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#CBEAD5] text-[#087F5B] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-[#063D2C]">
                Hoạt động thu mua của bạn
              </h2>
              <p className="text-xs sm:text-sm text-stone-600">
                Tổng hợp nhanh nhu cầu thu mua đã duyệt, đề nghị đã gửi và thỏa thuận đang thực hiện.
              </p>
            </div>
          </div>

          <Link
            to="/buyer/demands"
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-sm transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Đăng nhu cầu mới</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Link
            to="/buyer/demands"
            className="group rounded-xl bg-white border border-stone-200/90 hover:border-[#087F5B] hover:shadow-xs p-4 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600">Nhu cầu đang mở</span>
              <span className="w-7 h-7 rounded-lg bg-[#E9F7EE] text-[#087F5B] flex items-center justify-center shrink-0">
                <Store className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="font-heading font-extrabold text-2xl sm:text-[28px] leading-none text-[#063D2C] tabular-nums">
              {buyerSummary.approvedOpenDemands ?? '—'}
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] group-hover:text-[#063D2C]">
              <span>Quản lý nhu cầu</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/buyer/proposals"
            data-testid="buyer-shortcut-proposals"
            className="group rounded-xl bg-white border border-stone-200/90 hover:border-[#087F5B] hover:shadow-xs p-4 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600">Đề nghị đã gửi</span>
              <span className="w-7 h-7 rounded-lg bg-[#E9F7EE] text-[#087F5B] flex items-center justify-center shrink-0">
                <Package className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="font-heading font-extrabold text-2xl sm:text-[28px] leading-none text-[#063D2C] tabular-nums">
              {buyerSummary.proposalsTotal ?? '—'}
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] group-hover:text-[#063D2C]">
              <span>Theo dõi đề nghị</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/buyer/agreements"
            className="group rounded-xl bg-white border border-stone-200/90 hover:border-[#087F5B] hover:shadow-xs p-4 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600">Thỏa thuận mở</span>
              <span className="w-7 h-7 rounded-lg bg-[#E9F7EE] text-[#087F5B] flex items-center justify-center shrink-0">
                <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="font-heading font-extrabold text-2xl sm:text-[28px] leading-none text-[#063D2C] tabular-nums">
              {buyerSummary.activeAgreements ?? '—'}
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] group-hover:text-[#063D2C]">
              <span>Xem thỏa thuận</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section
      id="personal-summary-section"
      aria-labelledby="output-support-guide-heading"
      data-testid="output-support-guide-section"
      className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-2xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="output-support-guide-heading"
          className="font-heading font-bold text-base text-[#063D2C]"
        >
          Quy trình kết nối 4 bước & Bảo vệ riêng tư
        </h2>
        <Link
          to="/guide"
          data-testid="output-support-guide-link"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
        >
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Hướng dẫn chi tiết</span>
        </Link>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {CONNECTION_STEPS.map((item) => (
          <li
            key={item.step}
            className="rounded-xl border border-stone-200/80 bg-[#FAFAF7] p-3.5 space-y-1.5"
          >
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#087F5B] text-white font-heading font-bold text-xs flex items-center justify-center shrink-0">
                {item.step}
              </span>
              <h3 className="font-heading font-bold text-xs sm:text-sm text-[#063D2C]">
                {item.title}
              </h3>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">{item.description}</p>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
        {PRIVACY_COMMITMENTS.map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.text}
              className="flex items-start gap-2 rounded-xl bg-[#F4FAF6] border border-[#CBEAD5]/70 px-3 py-2.5"
            >
              <Icon className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
              <span className="text-xs text-stone-700 leading-relaxed">{item.text}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function CompactFaqBar({
  expandedFaq,
  onToggleFaq,
}: {
  expandedFaq: string | null
  onToggleFaq: (id: string) => void
}) {
  return (
    <section
      id="output-support-faq-section"
      aria-label="Câu hỏi thường gặp"
      data-testid="output-support-faq"
      className="bg-white border border-stone-200/90 rounded-2xl shadow-2xs overflow-hidden"
    >
      <div className="px-5 py-3.5 bg-stone-50/70 border-b border-stone-200/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
          <h2 className="font-heading font-bold text-sm text-[#063D2C]">Câu hỏi thường gặp</h2>
        </div>
        <Link
          to="/guide"
          className="text-xs font-semibold text-[#087F5B] hover:text-[#063D2C]"
        >
          Xem hướng dẫn →
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-stone-200/70">
        {FAQ_ITEMS.map((item) => {
          const isOpen = expandedFaq === item.id
          return (
            <div key={item.id} className="flex flex-col">
              <button
                type="button"
                id={`faq-trigger-${item.id}`}
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${item.id}`}
                onClick={() => onToggleFaq(item.id)}
                className="w-full min-h-[48px] px-4 py-3 text-left flex items-center justify-between gap-2.5 hover:bg-[#F7FBF8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#087F5B]"
              >
                <span className="font-semibold text-xs text-[#063D2C] leading-snug">
                  {item.question}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-stone-500 shrink-0 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isOpen && (
                <div
                  id={`faq-panel-${item.id}`}
                  role="region"
                  aria-labelledby={`faq-trigger-${item.id}`}
                  className="px-4 pb-3.5 text-xs text-stone-600 leading-relaxed bg-[#FAFAF7]"
                >
                  {item.answer}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ============================================================================
 * MAIN PAGE — /output-support
 * ============================================================================ */

export function OutputSupportPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeRole: UserRole | null = isAuthenticated && user ? user.role : null
  const activeUserId = isAuthenticated && user ? user.id : null

  // Verified Public Map Options (8 post-2025 provinces, 6 categories, published crops)
  const [optionsData, setOptionsData] = useState<PublicMapOptionsResponse | null>(null)
  const [loadingOptions, setLoadingOptions] = useState<boolean>(true)
  const [optionsError, setOptionsError] = useState<string | null>(null)
  const [optionsReloadTick, setOptionsReloadTick] = useState<number>(0)

  // 4 Real Public Supply Filters initialized from URL query params (synced with /map deep-links)
  const [publicFilters, setPublicFilters] = useState<PublicSupplyFiltersState>(() => {
    const rawProv = searchParams.get('province_code') || searchParams.get('province')
    const rawCrop = searchParams.get('crop_id')
    const parsedCropNum = rawCrop ? Number(rawCrop.trim()) : NaN
    return {
      provinceCode: normalizeSouthernProvinceCode(rawProv),
      category: (searchParams.get('category') || '').trim(),
      cropId: Number.isInteger(parsedCropNum) && parsedCropNum > 0 ? String(parsedCropNum) : '',
      harvestMonth: sanitizeMonthInput(searchParams.get('harvest_month') || ''),
    }
  })

  const lastWrittenSearchRef = useRef<string>(searchParams.toString())

  // Sync URL -> state on Browser Back/Forward or header nav reset
  useEffect(() => {
    const incoming = searchParams.toString()
    if (incoming === lastWrittenSearchRef.current) return
    lastWrittenSearchRef.current = incoming

    const rawProv = searchParams.get('province_code') || searchParams.get('province')
    const rawCrop = searchParams.get('crop_id')
    const parsedCropNum = rawCrop ? Number(rawCrop.trim()) : NaN
    setPublicFilters({
      provinceCode: normalizeSouthernProvinceCode(rawProv),
      category: (searchParams.get('category') || '').trim(),
      cropId: Number.isInteger(parsedCropNum) && parsedCropNum > 0 ? String(parsedCropNum) : '',
      harvestMonth: sanitizeMonthInput(searchParams.get('harvest_month') || ''),
    })
  }, [searchParams])

  // Sync state -> URL when user adjusts filters (never overwrites external URL navigation)
  useEffect(() => {
    const next = new URLSearchParams()
    if (publicFilters.provinceCode) next.set('province_code', publicFilters.provinceCode)
    if (publicFilters.category) next.set('category', publicFilters.category)
    if (publicFilters.cropId) next.set('crop_id', publicFilters.cropId)
    if (publicFilters.harvestMonth) next.set('harvest_month', publicFilters.harvestMonth)

    const nextStr = next.toString()
    if (nextStr !== lastWrittenSearchRef.current) {
      lastWrittenSearchRef.current = nextStr
      setSearchParams(next, { replace: true })
    }
  }, [publicFilters, setSearchParams])

  const [statsStatus, setStatsStatus] = useState<StatsStatus>('loading')
  const [statsErrorMessage, setStatsErrorMessage] = useState<string | null>(null)
  const [supplyData, setSupplyData] = useState<SafePublishedSupplyData | null>(null)
  const [presenceProvinces, setPresenceProvinces] = useState<PublicMapSupplyPresenceItem[]>([])
  const [statsReloadTick, setStatsReloadTick] = useState(0)
  const [isManualRefreshing, setIsManualRefreshing] = useState(false)

  // Role summaries populated strictly by real role-scoped API responses
  const [farmerSummary, setFarmerSummary] = useState<FarmerSummaryCounts>({
    seasonsCount: null,
    matchesCount: null,
    proposalsCount: null,
  })
  const [buyerSummary, setBuyerSummary] = useState<BuyerDashboardCounts>({
    approvedOpenDemands: null,
    proposalsTotal: null,
    activeAgreements: null,
  })

  // FAQ defaults to all collapsed
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null)

  const statsReqSeqRef = useRef(0)
  const lastReloadTickRef = useRef(0)
  const hasMountedStatsRef = useRef(false)

  const lastOptionsReloadTickRef = useRef(0)

  useEffect(() => {
    let active = true
    const forceRefreshOptions = optionsReloadTick !== lastOptionsReloadTickRef.current
    lastOptionsReloadTickRef.current = optionsReloadTick

    void publicMapService
      .getMapOptions(forceRefreshOptions)
      .then((res) => {
        if (active) {
          setOptionsData(res)
          setOptionsError(null)
        }
      })
      .catch((err: unknown) => {
        if (active && !isAbortError(err)) {
          setOptionsError(parsePublicMapError(err).message)
        }
      })
      .finally(() => {
        if (active) setLoadingOptions(false)
      })
    return () => {
      active = false
    }
  }, [optionsReloadTick])

  useEffect(() => {
    const controller = new AbortController()
    const seq = ++statsReqSeqRef.current
    const forceRefresh = statsReloadTick !== lastReloadTickRef.current
    lastReloadTickRef.current = statsReloadTick

    const delayMs = hasMountedStatsRef.current && !forceRefresh ? 150 : 0
    hasMountedStatsRef.current = true
    let active = true

    const timer = window.setTimeout(async () => {
      if (!active || seq !== statsReqSeqRef.current) return
      setStatsStatus('loading')
      setStatsErrorMessage(null)

      try {
        if (activeRole === 'BUYER') {
          const buyerMapRes = await buyerDemandService.getSupplyMapSummary(
            {
              province_code: publicFilters.provinceCode || undefined,
              category: publicFilters.category || undefined,
              crop_id: publicFilters.cropId ? Number(publicFilters.cropId) : undefined,
              harvest_month: publicFilters.harvestMonth || undefined,
            },
            { signal: controller.signal },
          )
          if (!active || seq !== statsReqSeqRef.current) return

          const buyerProvs = buyerMapRes.data?.provinces ?? []
          setPresenceProvinces([])
          if (buyerProvs.length > 0) {
            const totalListings = buyerProvs.reduce(
              (sum, p) => sum + p.approved_listings_count,
              0,
            )
            const totalExpected = buyerProvs.reduce(
              (sum, p) => sum + Number(p.published_expected_quantity_kg || 0),
              0,
            )
            const totalAvailable = buyerProvs.reduce(
              (sum, p) => sum + Number(p.published_available_quantity_kg || 0),
              0,
            )
            setSupplyData({
              disclosedProvinces: buyerProvs.map((p) => ({
                provinceCode: p.province_code,
                provinceName: normalizeSouthernProvinceDisplayName(
                  p.province_code,
                  p.province_name,
                ),
                contributingFarmersCount: p.contributing_farmers_count,
                approvedListingsCount: p.approved_listings_count,
                expectedQuantityKg: p.published_expected_quantity_kg,
                availableQuantityKg: p.published_available_quantity_kg,
              })),
              approvedListingsCount: totalListings,
              expectedQuantityKg: totalExpected.toFixed(2),
              availableQuantityKg: totalAvailable.toFixed(2),
            })
            setStatsStatus('ready')
          } else {
            setSupplyData(null)
            setStatsStatus('insufficient')
          }
          return
        }

        const response = await publicMapService.getMapStats(
          {
            province_code: publicFilters.provinceCode || undefined,
            category: publicFilters.category || undefined,
            crop_id: publicFilters.cropId ? Number(publicFilters.cropId) : undefined,
            harvest_month: publicFilters.harvestMonth || undefined,
          },
          {
            signal: controller.signal,
            forceRefresh,
          },
        )
        if (!active || seq !== statsReqSeqRef.current) return

        const extracted = extractPublishedSupplyData(response)
        const disclosedCodes = new Set(
          (extracted?.disclosedProvinces ?? []).map((p) => p.provinceCode),
        )
        const extractedPresence = extractSupplyPresenceProvinces(response, disclosedCodes)

        setPresenceProvinces(extractedPresence)
        if (extracted) {
          setSupplyData(extracted)
          setStatsStatus('ready')
        } else if (extractedPresence.length > 0) {
          setSupplyData(null)
          setStatsStatus('presence')
        } else {
          setSupplyData(null)
          setStatsStatus('insufficient')
        }
      } catch (err: unknown) {
        if (!active || seq !== statsReqSeqRef.current || isAbortError(err)) return
        setSupplyData(null)
        setPresenceProvinces([])
        setStatsErrorMessage(parsePublicMapError(err).message)
        setStatsStatus('error')
      } finally {
        if (active && seq === statsReqSeqRef.current) {
          setIsManualRefreshing(false)
        }
      }
    }, delayMs)

    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [
    activeRole,
    publicFilters.provinceCode,
    publicFilters.category,
    publicFilters.cropId,
    publicFilters.harvestMonth,
    statsReloadTick,
  ])

  const canonicalProvinces = useMemo(
    () => normalizeProvinceCatalog(optionsData?.provinces, SOUTHERN_PROVINCE_CODES),
    [optionsData],
  )
  const categories = useMemo<PublicMapCategoryOption[]>(
    () => optionsData?.categories ?? [],
    [optionsData],
  )
  const allCrops = useMemo<PublicMapCropOption[]>(() => optionsData?.crops ?? [], [optionsData])
  const filteredCrops = useMemo(() => {
    if (!publicFilters.category) return allCrops
    return allCrops.filter((c) => c.category_key === publicFilters.category)
  }, [allCrops, publicFilters.category])

  const cropFilterStatus = useMemo(() => {
    if (loadingOptions) {
      return {
        disabled: true,
        placeholder: 'Đang tải cây trồng...',
        helperText: null as string | null,
        isError: false,
      }
    }
    if (optionsError) {
      return {
        disabled: true,
        placeholder: 'Lỗi tải danh mục cây',
        helperText: `Không thể tải danh mục bộ lọc từ máy chủ (${optionsError}).`,
        isError: true,
      }
    }
    if (allCrops.length === 0) {
      return {
        disabled: true,
        placeholder: 'Chưa có cây công bố',
        helperText:
          'Hiện hệ thống chưa có hồ sơ cây trồng nào được duyệt công bố trong danh mục lọc.',
        isError: false,
      }
    }
    if (publicFilters.category && filteredCrops.length === 0) {
      const catName =
        categories.find((c) => c.key === publicFilters.category)?.name || 'nhóm này'
      return {
        disabled: true,
        placeholder: 'Nhóm này chưa có cây',
        helperText: `Nhóm "${catName}" hiện chưa có cây trồng được công bố; chọn "Tất cả nhóm" hoặc nhóm khác.`,
        isError: false,
      }
    }
    return {
      disabled: false,
      placeholder: publicFilters.category ? 'Tất cả cây trong nhóm' : 'Tất cả cây trồng',
      helperText: null as string | null,
      isError: false,
    }
  }, [loadingOptions, optionsError, allCrops.length, publicFilters.category, filteredCrops.length, categories])

  const hasActiveFilters = Boolean(
    publicFilters.provinceCode ||
      publicFilters.category ||
      publicFilters.cropId ||
      publicFilters.harvestMonth,
  )

  const handleResetPublicFilters = useCallback(() => {
    setPublicFilters(EMPTY_PUBLIC_FILTERS)
  }, [])

  const handleForceRefreshStats = useCallback(() => {
    setIsManualRefreshing(true)
    setStatsReloadTick((n) => n + 1)
  }, [])

  const handleSelectProvinceFromMap = useCallback((provinceCode: string) => {
    setPublicFilters((prev) => ({ ...prev, provinceCode }))
  }, [])

  const handleToggleFaq = useCallback((id: string) => {
    setExpandedFaq((prev) => (prev === id ? null : id))
  }, [])

  const scrollToSection = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  // Curated editorial Landing Page view exclusively for Guests (unauthenticated visitors).
  // Authenticated FARMER / BUYER / ADMIN keep the full role-scoped workspace + filters below.
  if (!authLoading && !activeRole) {
    return (
      <OutputSupportGuestView
        statsStatus={statsStatus}
        statsErrorMessage={statsErrorMessage}
        supplyData={supplyData}
        presenceProvinces={presenceProvinces}
        isRefreshing={isManualRefreshing}
        onForceRefresh={handleForceRefreshStats}
      />
    )
  }

  return (
    <div className="bg-[#F6FAF7] min-h-[calc(100vh-80px)] pt-5 sm:pt-6 pb-12 sm:pb-16 text-stone-900">
      <div className="max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-8 space-y-5 sm:space-y-6">
        {/* Part 1 — Brand Horizontal Banner */}
        <OutputSupportBanner
          role={activeRole}
          authLoading={authLoading}
          onJumpToWorkspace={() => scrollToSection('role-workspace-section')}
        />

        {/* Quick Section Nav + 4 Real Filters Bar */}
        <section
          aria-label="Điều hướng nhanh và bộ lọc nguồn cung Nam Bộ"
          className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4"
        >
          {/* Compact Quick-Jump Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => scrollToSection('role-workspace-section')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#087F5B] text-white cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {activeRole === 'BUYER'
                    ? 'Nguồn cung đã duyệt'
                    : activeRole === 'ADMIN'
                      ? 'Kiểm duyệt & điều phối'
                      : 'Nhu cầu thu mua'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('regional-supply-section')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-700 bg-stone-50 hover:bg-[#E9F7EE] hover:text-[#063D2C] border border-stone-200/80 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                <span>Nguồn cung khu vực</span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('personal-summary-section')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-700 bg-stone-50 hover:bg-[#E9F7EE] hover:text-[#063D2C] border border-stone-200/80 transition-colors cursor-pointer"
              >
                <Handshake className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                <span>
                  {activeRole === 'FARMER' || activeRole === 'BUYER'
                    ? 'Kết nối của tôi'
                    : 'Quy trình 4 bước'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('output-support-faq-section')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-700 bg-stone-50 hover:bg-[#E9F7EE] hover:text-[#063D2C] border border-stone-200/80 transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
                <span>Hướng dẫn & FAQ</span>
              </button>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                data-testid="output-support-reset-filters-btn"
                onClick={handleResetPublicFilters}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xóa bộ lọc</span>
              </button>
            )}
          </div>

          {/* 4 Real API-backed Filters + Force Refresh */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="public-filter-province"
                className="block text-[11px] font-semibold text-stone-600"
              >
                Tỉnh/Thành (8 tỉnh Nam Bộ)
              </label>
              <select
                id="public-filter-province"
                data-testid="public-filter-province"
                value={publicFilters.provinceCode}
                onChange={(e) =>
                  setPublicFilters((prev) => ({ ...prev, provinceCode: e.target.value }))
                }
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
              >
                <option value="">Tất cả 8 tỉnh/thành Nam Bộ</option>
                {canonicalProvinces.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="public-filter-category"
                className="block text-[11px] font-semibold text-stone-600"
              >
                Nhóm sản phẩm
              </label>
              <select
                id="public-filter-category"
                data-testid="public-filter-category"
                value={publicFilters.category}
                disabled={loadingOptions || (Boolean(optionsError) && categories.length === 0)}
                onChange={(e) => {
                  const nextCat = e.target.value
                  const keepCrop =
                    publicFilters.cropId &&
                    allCrops.some(
                      (c) =>
                        String(c.id) === publicFilters.cropId &&
                        (!nextCat || c.category_key === nextCat),
                    )
                  setPublicFilters((prev) => ({
                    ...prev,
                    category: nextCat,
                    cropId: keepCrop ? prev.cropId : '',
                  }))
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B] disabled:bg-stone-50 disabled:text-stone-400"
              >
                <option value="">
                  {loadingOptions
                    ? 'Đang tải...'
                    : optionsError && categories.length === 0
                      ? 'Lỗi tải nhóm'
                      : 'Tất cả nhóm'}
                </option>
                {categories.map((cat) => (
                  <option key={cat.key} value={cat.key}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="public-filter-crop"
                className="block text-[11px] font-semibold text-stone-600"
              >
                Cây trồng
              </label>
              <select
                id="public-filter-crop"
                data-testid="public-filter-crop"
                value={publicFilters.cropId}
                disabled={cropFilterStatus.disabled}
                onChange={(e) =>
                  setPublicFilters((prev) => ({ ...prev, cropId: e.target.value }))
                }
                className={`w-full min-h-[40px] px-3 py-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B] disabled:bg-stone-50 ${
                  cropFilterStatus.isError
                    ? 'border-red-300 text-red-700 disabled:text-red-600'
                    : 'border-stone-300 text-stone-800 disabled:text-stone-500'
                }`}
              >
                <option value="">{cropFilterStatus.placeholder}</option>
                {filteredCrops.map((crop) => (
                  <option key={crop.id} value={String(crop.id)}>
                    {crop.common_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="public-filter-harvest-month"
                className="block text-[11px] font-semibold text-stone-600"
              >
                Tháng thu hoạch
              </label>
              <input
                id="public-filter-harvest-month"
                data-testid="public-filter-harvest-month"
                type="month"
                value={publicFilters.harvestMonth}
                onChange={(e) =>
                  setPublicFilters((prev) => ({
                    ...prev,
                    harvestMonth: sanitizeMonthInput(e.target.value),
                  }))
                }
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
              />
            </div>

            <div className="lg:col-span-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleForceRefreshStats}
                disabled={statsStatus === 'loading'}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                <Filter className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Cập nhật</span>
              </button>
            </div>
          </div>

          {cropFilterStatus.helperText && (
            <div
              data-testid="public-filter-crop-status-note"
              className={`flex flex-wrap items-center justify-between gap-2 text-xs rounded-xl px-3 py-2 border ${
                cropFilterStatus.isError
                  ? 'bg-red-50/80 border-red-200 text-red-700'
                  : 'bg-[#FAFAF7] border-stone-200/80 text-stone-600'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertCircle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    cropFilterStatus.isError ? 'text-red-600' : 'text-stone-400'
                  }`}
                  aria-hidden="true"
                />
                <span>{cropFilterStatus.helperText}</span>
              </div>
              {cropFilterStatus.isError && (
                <button
                  type="button"
                  data-testid="public-filter-options-retry-btn"
                  onClick={() => {
                    setLoadingOptions(true)
                    setOptionsError(null)
                    setOptionsReloadTick((t) => t + 1)
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-red-700 hover:text-red-900 underline underline-offset-2 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  <span>Thử tải lại danh mục</span>
                </button>
              )}
            </div>
          )}

          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-600">
              <span>Đang lọc:</span>
              {publicFilters.provinceCode && (
                <Badge variant="info" size="sm">
                  {normalizeSouthernProvinceDisplayName(publicFilters.provinceCode)}
                </Badge>
              )}
              {publicFilters.category && (
                <Badge variant="info" size="sm">
                  {categories.find((c) => c.key === publicFilters.category)?.name ||
                    publicFilters.category}
                </Badge>
              )}
              {publicFilters.cropId && (
                <Badge variant="info" size="sm">
                  {allCrops.find((c) => String(c.id) === publicFilters.cropId)?.common_name ||
                    `Cây #${publicFilters.cropId}`}
                </Badge>
              )}
              {publicFilters.harvestMonth && (
                <Badge variant="info" size="sm">
                  {formatHarvestMonthLabel(publicFilters.harvestMonth)}
                </Badge>
              )}
            </div>
          )}
        </section>

        {/* Part 2 — Main Two-Column Content (7:5 on Desktop, natural card height via items-start) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 flex flex-col">
            {authLoading ? (
              <Skeleton variant="rectangular" height={340} className="rounded-2xl" />
            ) : activeRole === 'FARMER' && activeUserId ? (
              <FarmerDemandsWorkspaceCard
                key={`farmer-${activeUserId}`}
                publicFilters={publicFilters}
                onSummaryLoaded={setFarmerSummary}
              />
            ) : activeRole === 'BUYER' && activeUserId ? (
              <BuyerSuppliesWorkspaceCard
                key={`buyer-${activeUserId}`}
                publicFilters={publicFilters}
                onDashboardLoaded={setBuyerSummary}
              />
            ) : activeRole === 'ADMIN' && activeUserId ? (
              <AdminWorkspaceCard key={`admin-${activeUserId}`} />
            ) : (
              <GuestConnectionCard />
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col">
            <RegionalSupplyStatsCard
              role={activeRole}
              filters={publicFilters}
              statsStatus={statsStatus}
              statsErrorMessage={statsErrorMessage}
              supplyData={supplyData}
              presenceProvinces={presenceProvinces}
              isRefreshing={isManualRefreshing}
              onSelectProvince={handleSelectProvinceFromMap}
              onResetFilters={handleResetPublicFilters}
              onForceRefresh={handleForceRefreshStats}
            />
          </div>
        </div>

        {/* Part 3 — Role-Aware Summary Strip (or 4-Step Process for Guest/Admin) */}
        <RoleSummaryStrip
          role={activeRole}
          farmerSummary={farmerSummary}
          buyerSummary={buyerSummary}
        />

        {/* Part 4 — Compact Bottom FAQ */}
        <CompactFaqBar expandedFaq={expandedFaq} onToggleFaq={handleToggleFaq} />
      </div>
    </div>
  )
}

export default OutputSupportPage
