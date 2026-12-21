import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import { MarkerClusterGroup } from 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import {
  AlertCircle,
  ChevronUp,
  Compass,
  MapPin,
  Minus,
  PanelLeftClose,
  Plus,
  RotateCw,
  X,
} from 'lucide-react'
import { Alert, Button, Drawer } from '../../components/ui'
import { useAuth } from '../../features/auth/AuthContext'
import {
  PublicMapFilterChips,
  PublicMapFilterFields,
  PublicMapSearchBar,
  PublicMapViewSwitch,
  PublicProvinceDetailContent,
  PublicProvinceListContent,
  type PublicMapFilterChip,
} from '../../features/farming/components/PublicMapParts'
import { renderCropCatalogIconMarkup } from '../../features/farming/components/cropIconMarkup'
import {
  getProvinceCropIconInputs,
  selectDistinctCropIcons,
} from '../../features/farming/utils/cropIconResolver'
import { formatKgValue } from '../../utils/apiError'
import {
  formatHarvestMonthLabel,
  getProvinceMetricSummaryForMode,
  isProvinceDisclosedForMode,
  normalizeProvinceCatalog,
  type PublicMapViewMode,
} from '../../features/farming/utils/publicMapUtils'
import {
  normalizeSouthernProvinceDisplayName,
  normalizeVietnameseSearchText,
  PROVINCE_CAMERA_BOUNDS,
  PROVINCE_REFERENCE_GEO,
  SOUTHERN_PROVINCE_CODES,
} from '../../features/farming/utils/southernVietnamGeo'
import type { UserRole } from '../../types/auth'

const MAINLAND_OVERVIEW_BOUNDS: [[number, number], [number, number]] = [
  [8.68, 104.35],
  [12.15, 107.62],
]

const SHORT_PROVINCE_LABELS: Readonly<Record<string, string>> = {
  '75': 'Đồng Nai',
  '79': 'TP.HCM',
  '80': 'Tây Ninh',
  '82': 'Đồng Tháp',
  '86': 'Vĩnh Long',
  '91': 'An Giang',
  '92': 'Cần Thơ',
  '96': 'Cà Mau',
}

function getShortProvinceLabel(code: string, fallbackName: string): string {
  return SHORT_PROVINCE_LABELS[code] ?? fallbackName.replace(/^(Thành phố|Tỉnh)\s+/i, '').trim()
}
import { normalizeSouthernProvinceCode } from '../../features/marketplace/filterUtils'
import {
  isAbortError,
  parsePublicMapError,
  publicMapService,
  type PublicMapErrorInfo,
} from '../../services/api/publicMapService'
import type {
  PublicMapCommuneEntry,
  PublicMapCropOption,
  PublicMapOptionsResponse,
  PublicMapProvinceEntry,
  PublicMapStatsResponse,
  PublicMapSupplyCropOption,
  PublicMapSupplyPresenceItem,
} from '../../types/publicMap'

function parsePositiveIntString(raw: string | null): string {
  if (!raw) return ''
  const num = Number(raw.trim())
  return Number.isInteger(num) && num > 0 ? String(num) : ''
}

function sanitizeMonthParam(raw: string | null): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(trimmed) ? trimmed : ''
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

interface MapPlotPoint {
  key: string
  level: 'commune' | 'province'
  provinceCode: string
  provinceDisplayName: string
  title: string
  subtitle: string
  lat: number
  lng: number
  metricCount: number
  sourceEntry: PublicMapProvinceEntry | PublicMapCommuneEntry
}

interface MetricAwareMarkerOptions extends L.MarkerOptions {
  metricCount?: number
  provinceCode?: string
}

interface LeafletClusterLike {
  getAllChildMarkers(): L.Marker[]
}

type LeafletClusterGroupLike = L.FeatureGroup & {
  clearLayers(): L.LayerGroup
  zoomToShowLayer?: (layer: L.Layer, callback?: () => void) => void
}

function isCommuneDisclosedForMode(
  commune: PublicMapCommuneEntry,
  viewMode: PublicMapViewMode
): boolean {
  if (viewMode === 'supply') {
    return Boolean(commune.published_supply_stats?.disclosed)
  }
  return Boolean(commune.area_stats?.disclosed || commune.season_stats?.disclosed)
}

function resolvePointMetricCount(
  entry: PublicMapProvinceEntry | PublicMapCommuneEntry,
  viewMode: PublicMapViewMode
): number {
  if (viewMode === 'supply') {
    return Math.max(1, Number(entry.published_supply_stats?.approved_listings_count ?? 1))
  }
  const seasons = Number(entry.season_stats?.active_seasons_count ?? 0)
  if (seasons > 0) return seasons
  return Math.max(1, Number(entry.area_stats?.production_areas_count ?? 1))
}

function buildCompactMarkerIcon(
  point: MapPlotPoint,
  viewMode: PublicMapViewMode,
  isSelected: boolean
): L.DivIcon {
  const selection = selectDistinctCropIcons(
    getProvinceCropIconInputs(point.sourceEntry as PublicMapProvinceEntry, viewMode),
    1
  )
  const primaryIcon = selection.visible[0]
  const iconHtml = primaryIcon
    ? renderCropCatalogIconMarkup(primaryIcon.iconSlug, 17)
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#087a43" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`

  // Overview province-level marker: crisp pill with short province name + exact count matching left sidebar
  if (point.level === 'province') {
    const shortName = getShortProvinceLabel(point.provinceCode, point.provinceDisplayName)
    const unit =
      viewMode === 'supply'
        ? 'tin'
        : Number(point.sourceEntry.season_stats?.active_seasons_count ?? 0) > 0
          ? 'vụ'
          : 'vùng'
    const pillBg = isSelected ? '#064e3b' : '#ffffff'
    const pillBorder = isSelected ? '#064e3b' : '#087a43'
    const nameColor = isSelected ? '#ffffff' : '#0f172a'
    const badgeBg = isSelected ? 'rgba(255,255,255,0.18)' : '#e8f5ee'
    const badgeColor = isSelected ? '#d1fae5' : '#065f46'

    const html = `
      <div class="mekagreen-compact-pin${isSelected ? ' mekagreen-compact-pin--selected' : ''}" data-marker-level="province" data-province-code="${escapeHtml(point.provinceCode)}" style="display:inline-flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px 4px 6px;border-radius:9999px;background:${pillBg};border:1.5px solid ${pillBorder};box-shadow:0 4px 12px rgba(6,61,44,0.18);white-space:nowrap;">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:9999px;background:#f0fdf4;flex-shrink:0;">${iconHtml}</span>
          <span style="font-size:12px;font-weight:700;color:${nameColor};line-height:1;">${escapeHtml(shortName)}</span>
          <span style="font-size:11px;font-weight:800;color:${badgeColor};background:${badgeBg};padding:2px 6px;border-radius:9999px;line-height:1.1;">${point.metricCount} ${unit}</span>
        </div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${pillBorder};margin-top:-1px;"></div>
      </div>
    `

    return L.divIcon({
      html,
      className: 'mekagreen-compact-marker',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      popupAnchor: [0, -38],
    })
  }

  const extraCropDot =
    selection.overflowCount > 0
      ? `<span style="font-size:10px;font-weight:700;color:${isSelected ? '#A7F3D0' : '#586B61'};margin-left:1px;">+${selection.overflowCount}</span>`
      : ''

  const html = `
    <div class="mekagreen-compact-pin${isSelected ? ' mekagreen-compact-pin--selected' : ''}" data-marker-level="${point.level}" data-province-code="${escapeHtml(point.provinceCode)}">
      <div class="mekagreen-compact-pill">
        <span class="mekagreen-compact-icon">${iconHtml}</span>
        <span class="mekagreen-compact-count">${point.metricCount}</span>${extraCropDot}
      </div>
      <div class="mekagreen-compact-tip"></div>
    </div>
  `

  return L.divIcon({
    html,
    className: 'mekagreen-compact-marker',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -34],
  })
}

function buildCompactTooltipHtml(point: MapPlotPoint, viewMode: PublicMapViewMode): string {
  const unit = viewMode === 'supply' ? 'tin nguồn cung' : 'mùa vụ/vùng trồng'
  const selection = selectDistinctCropIcons(
    getProvinceCropIconInputs(point.sourceEntry as PublicMapProvinceEntry, viewMode),
    3
  )
  const cropList = selection.all
    .slice(0, 3)
    .map((c) => escapeHtml(c.label))
    .join(', ')

  return `<div>
    <div style="font-weight:700;color:#0f172a;font-size:12.5px;">${escapeHtml(point.title)}</div>
    <div style="font-size:11.5px;color:#475569;margin-top:2px;">${escapeHtml(point.subtitle)} · <strong>${point.metricCount}</strong> ${unit}</div>
    ${cropList ? `<div style="font-size:11px;color:#087a43;margin-top:3px;font-weight:600;">${cropList}</div>` : ''}
  </div>`
}

function buildPointPopupHtml(
  point: MapPlotPoint,
  viewMode: PublicMapViewMode,
  userRole: UserRole | undefined
): string {
  const entry = point.sourceEntry
  const isSupply = viewMode === 'supply'
  const selection = selectDistinctCropIcons(
    getProvinceCropIconInputs(entry as PublicMapProvinceEntry, viewMode),
    4
  )

  const primaryStatLabel = isSupply ? 'Tin đã duyệt' : 'Mùa vụ / Vùng'
  const primaryStatVal = isSupply
    ? `${entry.published_supply_stats.approved_listings_count ?? 0} tin`
    : `${entry.season_stats.active_seasons_count ?? entry.area_stats.production_areas_count ?? 0}`

  const secondaryStatLabel = isSupply ? 'Sản lượng khả dụng' : 'Dự kiến / Diện tích'
  const secondaryStatVal = isSupply
    ? formatKgValue(entry.published_supply_stats.published_available_quantity_kg ?? '0')
    : entry.season_stats.disclosed && entry.season_stats.expected_yield_kg
      ? formatKgValue(entry.season_stats.expected_yield_kg)
      : entry.area_stats.total_planted_area_ha
        ? `${entry.area_stats.total_planted_area_ha} ha`
        : '—'

  const cropRowsHtml = selection.all
    .slice(0, 4)
    .map((c) => {
      const unit = isSupply ? 'tin' : 'vụ'
      const kg =
        c.totalSecondaryWeight > 0 ? ` · ${formatKgValue(String(c.totalSecondaryWeight))}` : ''
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid #f1f5f9;">
        <div style="display:flex;align-items:center;gap:6px;min-width:0;">
          <span style="width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${renderCropCatalogIconMarkup(c.iconSlug, 18)}</span>
          <span style="font-weight:600;color:#0f172a;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.label)}</span>
        </div>
        <span style="font-size:11.5px;color:#475569;white-space:nowrap;font-weight:600;">${c.totalWeight} ${unit}${escapeHtml(kg)}</span>
      </div>`
    })
    .join('')

  const harvestMonthsRaw = isSupply
    ? (entry.published_supply_stats.harvest_months ?? []).map((m) => m.harvest_month)
    : (entry.harvest_month_breakdown ?? []).map((m) => m.harvest_month)
  const uniqueMonths = Array.from(new Set(harvestMonthsRaw)).slice(0, 3)
  const monthsHtml =
    uniqueMonths.length > 0
      ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:4px;">
          ${uniqueMonths
            .map(
              (m) =>
                `<span style="font-size:11px;font-weight:600;color:#064e3b;background:#eaf7ef;border:1px solid #c6e3d2;border-radius:9999px;padding:2px 8px;">Thu hoạch: ${escapeHtml(formatHarvestMonthLabel(m))}</span>`
            )
            .join('')}
        </div>`
      : ''

  const privacyCaption =
    point.level === 'commune'
      ? 'Tâm hành chính xã/phường · Không hiển thị GPS nhà vườn'
      : 'Tâm hành chính tỉnh/thành · Không hiển thị GPS nhà vườn'

  let ctaHtml = ''
  if (point.level === 'province') {
    if (userRole === 'BUYER' && isSupply) {
      ctaHtml = `<div style="margin-top:10px;display:flex;flex-direction:column;gap:6px;">
          <button
            type="button"
            data-open-buyer-supply="${escapeHtml(point.provinceCode)}"
            style="width:100%;min-height:36px;border-radius:10px;background:#087a43;color:#ffffff;font-size:12.5px;font-weight:700;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
          >
            <span>Xem nguồn cung tỉnh này →</span>
          </button>
          <button
            type="button"
            data-open-province-detail="${escapeHtml(point.provinceCode)}"
            style="width:100%;min-height:34px;border-radius:10px;background:#ffffff;color:#064e3b;font-size:12px;font-weight:700;border:1px solid #c6e3d2;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
          >
            <span>Xem điểm theo xã/phường →</span>
          </button>
        </div>`
    } else {
      ctaHtml = `<button
          type="button"
          data-open-province-detail="${escapeHtml(point.provinceCode)}"
          style="margin-top:10px;width:100%;min-height:36px;border-radius:10px;background:#087a43;color:#ffffff;font-size:12.5px;font-weight:700;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
        >
          <span>Xem chi tiết &amp; xã/phường →</span>
        </button>`
    }
  } else {
    // Commune-level popup (province detail panel is already open -> role-specific direct action, zero redundancy)
    if (userRole === 'BUYER') {
      ctaHtml = isSupply
        ? `<button
            type="button"
            data-open-buyer-supply="${escapeHtml(point.provinceCode)}"
            style="margin-top:10px;width:100%;min-height:36px;border-radius:10px;background:#087a43;color:#ffffff;font-size:12.5px;font-weight:700;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
          >
            <span>Xem nguồn cung để thu mua →</span>
          </button>`
        : `<button
            type="button"
            data-navigate-route="/buyer/demands"
            style="margin-top:10px;width:100%;min-height:36px;border-radius:10px;background:#087a43;color:#ffffff;font-size:12.5px;font-weight:700;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
          >
            <span>Đăng nhu cầu thu mua →</span>
          </button>`
    } else if (userRole === 'FARMER') {
      const targetRoute = isSupply ? '/farmer/output-support' : '/farmer/seasons'
      const label = isSupply ? 'Đăng nguồn cung của bạn →' : 'Quản lý mùa vụ canh tác →'
      ctaHtml = `<button
          type="button"
          data-navigate-route="${targetRoute}"
          style="margin-top:10px;width:100%;min-height:36px;border-radius:10px;background:#087a43;color:#ffffff;font-size:12.5px;font-weight:700;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
        >
          <span>${label}</span>
        </button>`
    } else if (userRole === 'ADMIN') {
      ctaHtml = `<button
          type="button"
          data-navigate-route="/admin/moderation"
          style="margin-top:10px;width:100%;min-height:36px;border-radius:10px;background:#087a43;color:#ffffff;font-size:12.5px;font-weight:700;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
        >
          <span>Mở kiểm duyệt nguồn cung →</span>
        </button>`
    } else {
      ctaHtml = `<button
          type="button"
          data-open-output-support="${escapeHtml(point.provinceCode)}"
          style="margin-top:10px;width:100%;min-height:36px;border-radius:10px;background:#087a43;color:#ffffff;font-size:12.5px;font-weight:700;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;"
        >
          <span>Xem hỗ trợ đầu ra tỉnh này →</span>
        </button>`
    }
  }

  return `
    <div style="font-family:inherit;color:#0f172a;">
      <div style="padding:12px 34px 10px 14px;background:linear-gradient(135deg,#eaf7ef 0%,#f8faf7 100%);border-bottom:1px solid #dceae1;">
        <div style="font-size:14px;font-weight:800;color:#064e3b;line-height:1.25;">${escapeHtml(point.title)}</div>
        <div style="font-size:11.5px;color:#475569;margin-top:2px;">${escapeHtml(point.subtitle)}</div>
      </div>
      <div style="padding:10px 14px 12px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <div style="background:#f8faf7;border:1px solid #e1ebe4;border-radius:10px;padding:7px 9px;">
            <div style="font-size:10.5px;color:#586b61;font-weight:600;">${primaryStatLabel}</div>
            <div style="font-size:14px;font-weight:800;color:#064e3b;margin-top:1px;">${escapeHtml(primaryStatVal)}</div>
          </div>
          <div style="background:#f8faf7;border:1px solid #e1ebe4;border-radius:10px;padding:7px 9px;">
            <div style="font-size:10.5px;color:#586b61;font-weight:600;">${secondaryStatLabel}</div>
            <div style="font-size:14px;font-weight:800;color:#064e3b;margin-top:1px;">${escapeHtml(secondaryStatVal)}</div>
          </div>
        </div>
        ${cropRowsHtml ? `<div style="margin-top:4px;">${cropRowsHtml}</div>` : ''}
        ${monthsHtml}
        <div style="margin-top:8px;font-size:10.5px;color:#64748b;line-height:1.35;">${privacyCaption}</div>
        ${ctaHtml}
      </div>
    </div>
  `
}


export function MapPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // Strip legacy ?mode=... query param while preserving valid filter params
  useEffect(() => {
    if (!searchParams.has('mode')) return
    const cleaned = new URLSearchParams(searchParams)
    cleaned.delete('mode')
    setSearchParams(cleaned, { replace: true })
  }, [searchParams, setSearchParams])

  // Canonical Backend Filters driven from URL query parameters
  const selectedProvinceFilter = normalizeSouthernProvinceCode(
    searchParams.get('province_code') || searchParams.get('province')
  )
  const selectedCategory = (searchParams.get('category') || '').trim()
  const selectedCropId = parsePositiveIntString(searchParams.get('crop_id'))
  const selectedCropName = selectedCropId ? '' : (searchParams.get('crop_name') || '').trim()
  const selectedHarvestMonth = sanitizeMonthParam(searchParams.get('harvest_month'))

  const hasSeasonFilters = Boolean(
    selectedCategory || selectedCropId || selectedCropName || selectedHarvestMonth
  )

  const updatePublicFilterParams = useCallback(
    (
      next: {
        province: string
        category: string
        cropId: string
        cropName?: string
        harvestMonth: string
      },
      replace = false
    ) => {
      const params = new URLSearchParams()
      const normProv = normalizeSouthernProvinceCode(next.province)
      if (normProv) params.set('province', normProv)
      if (next.category.trim()) params.set('category', next.category.trim())
      if (next.cropId) {
        params.set('crop_id', next.cropId)
      } else if (next.cropName?.trim()) {
        params.set('crop_name', next.cropName.trim())
      }
      if (next.harvestMonth) params.set('harvest_month', next.harvestMonth)
      setSearchParams(params, { replace })
    },
    [setSearchParams]
  )

  // View Mode (Frontend presentation switch over the same safe API payload)
  const [viewMode, setViewMode] = useState<PublicMapViewMode>('supply')

  // Public Map Options State
  const [optionsData, setOptionsData] = useState<PublicMapOptionsResponse | null>(null)
  const [loadingOptions, setLoadingOptions] = useState<boolean>(false)
  const [optionsError, setOptionsError] = useState<PublicMapErrorInfo | null>(null)
  const [optionsRetryTick, setOptionsRetryTick] = useState(0)
  const lastOptionsRetryTickRef = useRef(0)

  useEffect(() => {
    let active = true
    const forceRefresh = optionsRetryTick !== lastOptionsRetryTickRef.current
    lastOptionsRetryTickRef.current = optionsRetryTick

    const loadOptions = async () => {
      setLoadingOptions(true)
      setOptionsError(null)
      try {
        const res = await publicMapService.getMapOptions(forceRefresh)
        if (active) {
          setOptionsData(res)
        }
      } catch (err: unknown) {
        if (active && !isAbortError(err)) {
          setOptionsError(parsePublicMapError(err))
        }
      } finally {
        if (active) {
          setLoadingOptions(false)
        }
      }
    }

    void loadOptions()
    return () => {
      active = false
    }
  }, [optionsRetryTick])

  // Public Map Statistics State (AbortController + monotonic sequence guard against stale responses)
  const [statsData, setStatsData] = useState<PublicMapStatsResponse | null>(null)
  const [loadingStats, setLoadingStats] = useState<boolean>(true)
  const [statsError, setStatsError] = useState<PublicMapErrorInfo | null>(null)
  const [statsReloadTick, setStatsReloadTick] = useState(0)
  const statsRequestSeqRef = useRef(0)
  const lastStatsReloadTickRef = useRef(0)

  const parsedCropIdNum = selectedCropId ? Number(selectedCropId) : undefined

  useEffect(() => {
    const controller = new AbortController()
    const requestSeq = ++statsRequestSeqRef.current
    const forceRefresh = statsReloadTick !== lastStatsReloadTickRef.current
    lastStatsReloadTickRef.current = statsReloadTick
    let active = true

    const loadStats = async () => {
      setLoadingStats(true)
      setStatsError(null)
      try {
        const filterPayload = {
          province_code: selectedProvinceFilter || undefined,
          category: selectedCategory || undefined,
          crop_id: parsedCropIdNum,
          crop_name: selectedCropName || undefined,
          harvest_month: selectedHarvestMonth || undefined,
        }

        // Option B (P2-04): Public /map strictly uses GET /api/public/map/stats for ALL roles
        // (Guest, Farmer, Buyer) so only Admin-approved & Farmer-consented (is_public_map_consented = true)
        // supplies are aggregated on the public map, with zero cross-policy fallback.
        const publicRes = await publicMapService.getMapStats(filterPayload, {
          signal: controller.signal,
          forceRefresh,
        })

        if (active && requestSeq === statsRequestSeqRef.current) {
          setStatsData(publicRes)
        }
      } catch (err: unknown) {
        if (active && requestSeq === statsRequestSeqRef.current && !isAbortError(err)) {
          setStatsError(parsePublicMapError(err))
        }
      } finally {
        if (active && requestSeq === statsRequestSeqRef.current) {
          setLoadingStats(false)
        }
      }
    }

    void loadStats()
    return () => {
      active = false
      controller.abort()
    }
  }, [
    selectedProvinceFilter,
    selectedCategory,
    parsedCropIdNum,
    selectedCropName,
    selectedHarvestMonth,
    statsReloadTick,
  ])

  const canonicalProvinces = useMemo(
    () => normalizeProvinceCatalog(optionsData?.provinces, SOUTHERN_PROVINCE_CODES),
    [optionsData]
  )
  const categoryOptions = useMemo(() => optionsData?.categories ?? [], [optionsData])
  const cropOptions = useMemo(() => optionsData?.crops ?? [], [optionsData])
  const supplyCropOptions = useMemo(() => optionsData?.supply_crops ?? [], [optionsData])

  const statsByCode = useMemo(() => {
    const map = new Map<string, PublicMapProvinceEntry>()
    for (const entry of statsData?.data.provinces ?? []) {
      map.set(entry.province_code, entry)
    }

    return map
  }, [statsData])

  const disclosedProvinces = useMemo(() => Array.from(statsByCode.values()), [statsByCode])

  const supplyPresenceByCode = useMemo(() => {
    const map = new Map<string, PublicMapSupplyPresenceItem>()
    for (const item of statsData?.data.supply_presence_provinces ?? []) {
      if (item.disclosure_level !== 'PRESENCE_ONLY') continue
      const existing = statsByCode.get(item.province_code)
      if (!existing?.published_supply_stats.disclosed) {
        map.set(item.province_code, item)
      }
    }
    return map
  }, [statsData, statsByCode])

  const disclosedCountForMode = useMemo(() => {
    let count = 0
    canonicalProvinces.forEach((p) => {
      if (isProvinceDisclosedForMode(statsByCode.get(p.code), viewMode)) {
        count++
      }
    })
    return count
  }, [canonicalProvinces, statsByCode, viewMode])

  const supplyPresenceCount = useMemo(() => {
    if (viewMode !== 'supply') return 0
    let count = 0
    canonicalProvinces.forEach((p) => {
      if (!isProvinceDisclosedForMode(statsByCode.get(p.code), 'supply') && supplyPresenceByCode.has(p.code)) {
        count++
      }
    })
    return count
  }, [canonicalProvinces, statsByCode, supplyPresenceByCode, viewMode])

  const activeFiltersCount = useMemo(() => {
    let count = 0
    if (selectedProvinceFilter) count++
    if (selectedCategory) count++
    if (selectedCropId || selectedCropName) count++
    if (selectedHarvestMonth) count++
    return count
  }, [selectedProvinceFilter, selectedCategory, selectedCropId, selectedCropName, selectedHarvestMonth])

  // Provincial markers: Backend verified centroid if present, else representative administrative center (never private garden GPS)
  const verifiedDisclosedProvinces = useMemo(() => {
    const result: Array<
      PublicMapProvinceEntry & { centroid_latitude: number; centroid_longitude: number }
    > = []
    for (const p of disclosedProvinces) {
      if (!isProvinceDisclosedForMode(p, viewMode)) continue
      if (p.coordinates_verified && p.centroid_latitude !== null && p.centroid_longitude !== null) {
        result.push({
          ...p,
          centroid_latitude: p.centroid_latitude,
          centroid_longitude: p.centroid_longitude,
        })
      } else {
        const ref = PROVINCE_REFERENCE_GEO[p.province_code]
        if (ref) {
          result.push({
            ...p,
            centroid_latitude: ref.cameraLat,
            centroid_longitude: ref.cameraLng,
          })
        }
      }
    }
    return result
  }, [disclosedProvinces, viewMode])

  // Panels, Popovers & Drawers State
  // Desktop 8-province panel opens by default while GIS markers are unavailable; user can collapse anytime.
  const [isDesktopPanelOpen, setIsDesktopPanelOpen] = useState<boolean>(true)
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string | null>(
    () => selectedProvinceFilter || null
  )
  const [isDesktopFilterOpen, setIsDesktopFilterOpen] = useState(false)
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false)
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false)
  const [hasTileError, setHasTileError] = useState(false)
  const [highlightedCropKey, setHighlightedCropKey] = useState<string | null>(null)

  const activeFocusedProvinceCode = selectedProvinceCode || selectedProvinceFilter || null

  // 2-Tier Marker Strategy (preserves exact sidebar counts & strict GPS privacy):
  // - Overview (all 8 provinces): 1 clean representative administrative marker per disclosed province
  //   (eliminates cross-province cluster blobs and guarantees 100% count match with the left sidebar).
  // - Focused Province (selected or filtered): expands verified administrative-center commune markers
  //   strictly inside that province (with safe province fallback if no verified commune points exist).
  const activePlotPoints = useMemo<MapPlotPoint[]>(() => {
    const points: MapPlotPoint[] = []

    if (!activeFocusedProvinceCode) {
      for (const p of verifiedDisclosedProvinces) {
        const provDisplay = normalizeSouthernProvinceDisplayName(p.province_code, p.province_name)
        points.push({
          key: `province:${p.province_code}`,
          level: 'province',
          provinceCode: p.province_code,
          provinceDisplayName: provDisplay,
          title: provDisplay,
          subtitle: 'Tổng hợp cấp tỉnh/thành',
          lat: p.centroid_latitude,
          lng: p.centroid_longitude,
          metricCount: resolvePointMetricCount(p, viewMode),
          sourceEntry: p,
        })
      }
      return points
    }

    for (const c of statsData?.data.communes ?? []) {
      if (c.province_code !== activeFocusedProvinceCode) continue
      if (!c.coordinates_verified) continue
      if (!isCommuneDisclosedForMode(c, viewMode)) continue
      const provDisplay = normalizeSouthernProvinceDisplayName(c.province_code, c.province_name)
      points.push({
        key: `commune:${c.commune_code}`,
        level: 'commune',
        provinceCode: c.province_code,
        provinceDisplayName: provDisplay,
        title: c.commune_name,
        subtitle: provDisplay,
        lat: c.centroid_latitude,
        lng: c.centroid_longitude,
        metricCount: resolvePointMetricCount(c, viewMode),
        sourceEntry: c,
      })
    }

    // Safe fallback to province representative center ONLY when the focused province has no verified commune points
    if (points.length === 0) {
      const focusedProvince = verifiedDisclosedProvinces.find(
        (p) => p.province_code === activeFocusedProvinceCode
      )
      if (focusedProvince) {
        const provDisplay = normalizeSouthernProvinceDisplayName(
          focusedProvince.province_code,
          focusedProvince.province_name
        )
        points.push({
          key: `province:${focusedProvince.province_code}`,
          level: 'province',
          provinceCode: focusedProvince.province_code,
          provinceDisplayName: provDisplay,
          title: provDisplay,
          subtitle: 'Tổng hợp cấp tỉnh/thành',
          lat: focusedProvince.centroid_latitude,
          lng: focusedProvince.centroid_longitude,
          metricCount: resolvePointMetricCount(focusedProvince, viewMode),
          sourceEntry: focusedProvince,
        })
      }
    }

    return points
  }, [activeFocusedProvinceCode, statsData, verifiedDisclosedProvinces, viewMode])

  const filterPopoverRef = useRef<HTMLDivElement>(null)
  const filterButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isDesktopFilterOpen) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(target) &&
        filterButtonRef.current &&
        !filterButtonRef.current.contains(target)
      ) {
        setIsDesktopFilterOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDesktopFilterOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [isDesktopFilterOpen])

  useEffect(() => {
    if (!isMobileSheetOpen) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileSheetOpen(false)
      }
    }
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('keydown', handleEsc)
    }
  }, [isMobileSheetOpen])

  const selectedProvinceItem = useMemo(
    () => canonicalProvinces.find((p) => p.code === selectedProvinceCode) ?? null,
    [canonicalProvinces, selectedProvinceCode]
  )

  const selectedProvinceStats = useMemo(
    () => (selectedProvinceCode ? statsByCode.get(selectedProvinceCode) : undefined),
    [statsByCode, selectedProvinceCode]
  )

  // Leaflet Map Refs & Setup
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const clusterGroupRef = useRef<LeafletClusterGroupLike | null>(null)
  const markersMapRef = useRef<Map<string, L.Marker>>(new Map())
  const lastFitSignatureRef = useRef<string>('')
  const initialProvinceParamRef = useRef(selectedProvinceFilter)

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const fitOverviewBounds = useCallback((panelVisibleOnDesktop: boolean, animate = false) => {
    const map = mapInstanceRef.current
    if (!map) return
    const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 1024
    const leftPad = isDesktopViewport && panelVisibleOnDesktop ? 364 : 16
    const topPad = isDesktopViewport ? 92 : 64
    const rightPad = isDesktopViewport ? 56 : 48
    const bottomPad = isDesktopViewport ? 32 : 56
    const shouldAnimate = animate && !prefersReducedMotion()
    const options: L.FitBoundsOptions = {
      paddingTopLeft: [leftPad, topPad],
      paddingBottomRight: [rightPad, bottomPad],
      maxZoom: 8.5,
      animate: shouldAnimate,
      duration: shouldAnimate ? 0.85 : 0,
      easeLinearity: 0.25,
    }
    if (shouldAnimate) {
      map.flyToBounds(MAINLAND_OVERVIEW_BOUNDS, options)
    } else {
      map.fitBounds(MAINLAND_OVERVIEW_BOUNDS, options)
    }
  }, [])

  /**
   * Smoothly navigates map camera to the selected province.
   * Priority 1: Verified GIS coordinates from Backend when `coordinates_verified === true`.
   * Priority 2: Verified mainland reference camera bounds (`PROVINCE_CAMERA_BOUNDS`) strictly
   * for camera navigation only (never renders fake markers or polygons).
   */
  const flyCameraToProvince = useCallback(
    (provinceCode: string, panelVisibleOnDesktop = true) => {
      const map = mapInstanceRef.current
      if (!map) return

      const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 1024
      const leftPad = isDesktopViewport && panelVisibleOnDesktop ? 364 : 20
      const topPad = isDesktopViewport ? 64 : 56
      const rightPad = isDesktopViewport ? 56 : 52
      const bottomPad = isDesktopViewport ? 36 : 84
      const shouldAnimate = !prefersReducedMotion()
      const duration = shouldAnimate ? 0.95 : 0

      const entry = statsByCode.get(provinceCode)
      const catalogEntry = canonicalProvinces.find((p) => p.code === provinceCode)
      const verifiedLat =
        entry?.coordinates_verified && entry.centroid_latitude !== null
          ? entry.centroid_latitude
          : catalogEntry?.coordinates_verified && catalogEntry.centroid_latitude !== null
            ? catalogEntry.centroid_latitude
            : null
      const verifiedLng =
        entry?.coordinates_verified && entry.centroid_longitude !== null
          ? entry.centroid_longitude
          : catalogEntry?.coordinates_verified && catalogEntry.centroid_longitude !== null
            ? catalogEntry.centroid_longitude
            : null

      if (verifiedLat !== null && verifiedLng !== null) {
        const targetZoom = 9.5
        if (isDesktopViewport && panelVisibleOnDesktop) {
          // Shift camera center slightly left so the verified point sits centered in the unobstructed area
          const projected = map.project([verifiedLat, verifiedLng], targetZoom)
          const offsetPoint = L.point(projected.x - 148, projected.y)
          const adjustedLatLng = map.unproject(offsetPoint, targetZoom)
          map.flyTo(adjustedLatLng, targetZoom, {
            animate: shouldAnimate,
            duration,
            easeLinearity: 0.25,
          })
        } else {
          map.flyTo([verifiedLat, verifiedLng], targetZoom, {
            animate: shouldAnimate,
            duration,
            easeLinearity: 0.25,
          })
        }
        return
      }

      const cameraBounds = PROVINCE_CAMERA_BOUNDS[provinceCode]
      if (cameraBounds) {
        map.flyToBounds(cameraBounds, {
          paddingTopLeft: [leftPad, topPad],
          paddingBottomRight: [rightPad, bottomPad],
          maxZoom: 10,
          animate: shouldAnimate,
          duration,
          easeLinearity: 0.25,
        })
      }
    },
    [statsByCode, canonicalProvinces]
  )

  const handleOpenProvinceDetail = useCallback(
    (provinceCode: string, options?: { keepMobileSheetCollapsed?: boolean }) => {
      setSelectedProvinceCode(provinceCode)
      setIsDesktopPanelOpen(true)
      const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 1024
      if (isMobileViewport) {
        // Collapse mobile sheet so the user clearly sees the map fly to the selected province
        setIsMobileSheetOpen(!(options?.keepMobileSheetCollapsed ?? true))
      }
      flyCameraToProvince(provinceCode, true)
    },
    [flyCameraToProvince]
  )

  const handleOpenProvinceRef = useRef(handleOpenProvinceDetail)
  useEffect(() => {
    handleOpenProvinceRef.current = handleOpenProvinceDetail
  })

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    const map = L.map(mapContainerRef.current, {
      center: [10.4, 105.55],
      zoom: 7.5,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      zoomControl: false,
      minZoom: 5,
      maxZoom: 18,
    })

    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    })

    let tileErrorCount = 0
    tileLayer.on('tileerror', () => {
      tileErrorCount++
      if (tileErrorCount >= 6) {
        setHasTileError(true)
      }
    })

    tileLayer.addTo(map)
    mapInstanceRef.current = map
    const initialProvince = initialProvinceParamRef.current
    const initialBounds = initialProvince ? PROVINCE_CAMERA_BOUNDS[initialProvince] : null

    const applyInitialViewport = () => {
      const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 1024
      if (initialBounds) {
        map.fitBounds(initialBounds, {
          paddingTopLeft: [isDesktopViewport ? 364 : 20, isDesktopViewport ? 64 : 56],
          paddingBottomRight: [isDesktopViewport ? 56 : 52, isDesktopViewport ? 36 : 84],
          maxZoom: 10,
          animate: false,
        })
      } else {
        fitOverviewBounds(true, false)
      }
    }

    applyInitialViewport()

    const timer = setTimeout(() => {
      map.invalidateSize()
      applyInitialViewport()
    }, 150)

    const containerEl = mapContainerRef.current
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && containerEl
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false })
          })
        : null

    if (resizeObserver && containerEl) {
      resizeObserver.observe(containerEl)
    }

    return () => {
      clearTimeout(timer)
      resizeObserver?.disconnect()
      map.remove()
      mapInstanceRef.current = null
    }
  }, [fitOverviewBounds])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return
    const timer = setTimeout(() => {
      map.invalidateSize({ animate: false })
    }, 120)
    return () => clearTimeout(timer)
  }, [isDesktopPanelOpen, activeFiltersCount])

  const fitToActiveMarkers = useCallback(
    (points: MapPlotPoint[], panelVisibleOnDesktop: boolean, animate = false) => {
      const map = mapInstanceRef.current
      if (!map) return
      const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 1024
      const isOverviewProvinceLayer =
        points.length > 0 && points.every((pt) => pt.level === 'province')
      const leftPad = isDesktopViewport && panelVisibleOnDesktop ? 376 : 24
      const topPad = isDesktopViewport ? (isOverviewProvinceLayer ? 96 : 78) : 64
      const rightPad = isDesktopViewport ? 72 : 52
      const bottomPad = isDesktopViewport ? 44 : 92
      const shouldAnimate = animate && !prefersReducedMotion()
      const bounds =
        points.length > 0
          ? L.latLngBounds(points.map((pt) => [pt.lat, pt.lng] as [number, number]))
          : MAINLAND_OVERVIEW_BOUNDS
      const options: L.FitBoundsOptions = {
        paddingTopLeft: [leftPad, topPad],
        paddingBottomRight: [rightPad, bottomPad],
        maxZoom: points.length === 1 ? 10.5 : isOverviewProvinceLayer ? 8.5 : 10,
        animate: shouldAnimate,
        duration: shouldAnimate ? 0.75 : 0,
        easeLinearity: 0.25,
      }
      if (shouldAnimate) {
        map.flyToBounds(bounds, options)
      } else {
        map.fitBounds(bounds, options)
      }
    },
    []
  )

  // Render 2-tier province/commune markers:
  // - Overview (all 8 provinces): clean unclustered province pills (0 cross-province merging, 100% sidebar count parity).
  // - Focused Province: clustered commune markers strictly scoped within the selected province.
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    if (clusterGroupRef.current) {
      clusterGroupRef.current.clearLayers()
      map.removeLayer(clusterGroupRef.current)
      clusterGroupRef.current = null
    }
    markersMapRef.current.forEach((marker) => marker.remove())
    markersMapRef.current.clear()

    if (activePlotPoints.length === 0) {
      return
    }

    const useClusterLayer = Boolean(activeFocusedProvinceCode)
    const markerLayer: LeafletClusterGroupLike = useClusterLayer
      ? (new MarkerClusterGroup({
          showCoverageOnHover: false,
          zoomToBoundsOnClick: true,
          spiderfyOnMaxZoom: true,
          removeOutsideVisibleBounds: true,
          maxClusterRadius: 44,
          disableClusteringAtZoom: 11,
          iconCreateFunction: (cluster) => {
            const children = (cluster as unknown as LeafletClusterLike).getAllChildMarkers()
            const totalItems = children.reduce(
              (sum: number, child: L.Marker) =>
                sum + ((child.options as MetricAwareMarkerOptions).metricCount ?? 1),
              0
            )
            const sizeClass =
              totalItems >= 15
                ? 'mekagreen-cluster-bubble--lg'
                : totalItems >= 6
                  ? 'mekagreen-cluster-bubble--md'
                  : 'mekagreen-cluster-bubble--sm'
            const sizePx = totalItems >= 15 ? 52 : totalItems >= 6 ? 46 : 40
            const subLabel = viewMode === 'supply' ? 'tin' : 'vụ'
            return L.divIcon({
              html: `<div class="mekagreen-cluster-bubble ${sizeClass}"><span>${totalItems}</span><span class="mekagreen-cluster-sub">${subLabel}</span></div>`,
              className: 'mekagreen-cluster-wrapper',
              iconSize: L.point(sizePx, sizePx),
            })
          },
        }) as unknown as LeafletClusterGroupLike)
      : (L.featureGroup() as unknown as LeafletClusterGroupLike)

    activePlotPoints.forEach((point) => {
      const markerOptions: MetricAwareMarkerOptions = {
        icon: buildCompactMarkerIcon(
          point,
          viewMode,
          point.provinceCode === selectedProvinceCode
        ),
        title: `${point.title} — ${point.subtitle}`,
        metricCount: point.metricCount,
        provinceCode: point.provinceCode,
      }
      const marker = L.marker([point.lat, point.lng], markerOptions)

      marker.bindTooltip(buildCompactTooltipHtml(point, viewMode), {
        direction: 'top',
        offset: [0, -34],
        opacity: 0.98,
        className: 'mekagreen-province-tooltip',
      })

      marker.bindPopup(buildPointPopupHtml(point, viewMode, user?.role), {
        className: 'mekagreen-map-popup',
        maxWidth: 300,
        minWidth: 270,
        autoPanPaddingTopLeft: L.point(
          typeof window !== 'undefined' && window.innerWidth >= 1024 && isDesktopPanelOpen ? 376 : 24,
          72
        ),
        autoPanPaddingBottomRight: L.point(48, 48),
      })

      marker.on('popupopen', (ev) => {
        const popupEl = ev.popup.getElement()
        const buyerBtn = popupEl?.querySelector<HTMLButtonElement>('[data-open-buyer-supply]')
        if (buyerBtn) {
          buyerBtn.onclick = () => {
            marker.closePopup()
            const params = new URLSearchParams()
            if (point.provinceCode) params.set('province_code', point.provinceCode)
            if (selectedCategory) params.set('category', selectedCategory)
            if (selectedCropId) {
              params.set('crop_id', selectedCropId)
            } else if (selectedCropName) {
              params.set('q', selectedCropName)
            }
            if (selectedHarvestMonth) params.set('harvest_month', selectedHarvestMonth)
            const qs = params.toString()
            navigate(qs ? `/buyer/supply?${qs}` : '/buyer/supply')
          }
        }
        const outputBtn = popupEl?.querySelector<HTMLButtonElement>('[data-open-output-support]')
        if (outputBtn) {
          outputBtn.onclick = () => {
            marker.closePopup()
            const params = new URLSearchParams()
            if (point.provinceCode) params.set('province_code', point.provinceCode)
            if (selectedCategory) params.set('category', selectedCategory)
            if (selectedCropId) params.set('crop_id', selectedCropId)
            if (selectedHarvestMonth) params.set('harvest_month', selectedHarvestMonth)
            const qs = params.toString()
            navigate(qs ? `/output-support?${qs}` : '/output-support')
          }
        }
        const routeBtn = popupEl?.querySelector<HTMLButtonElement>('[data-navigate-route]')
        if (routeBtn) {
          routeBtn.onclick = () => {
            const target = routeBtn.getAttribute('data-navigate-route')
            marker.closePopup()
            if (target) navigate(target)
          }
        }
        const btn = popupEl?.querySelector<HTMLButtonElement>('[data-open-province-detail]')
        if (btn) {
          btn.onclick = () => {
            marker.closePopup()
            handleOpenProvinceRef.current(point.provinceCode, { keepMobileSheetCollapsed: false })
          }
        }
      })

      markerLayer.addLayer(marker)
      markersMapRef.current.set(point.key, marker)
    })

    map.addLayer(markerLayer)
    clusterGroupRef.current = markerLayer

    // Auto fitBounds when dataset or focused province signature changes
    const fitSignature = `${viewMode}|${activeFocusedProvinceCode ?? 'all'}|${selectedProvinceFilter}|${selectedCategory}|${selectedCropId}|${selectedCropName}|${selectedHarvestMonth}|${activePlotPoints.map((p) => p.key).join(',')}`
    if (lastFitSignatureRef.current !== fitSignature) {
      lastFitSignatureRef.current = fitSignature
      fitToActiveMarkers(activePlotPoints, isDesktopPanelOpen, Boolean(activeFocusedProvinceCode))
    }
  }, [
    activeFocusedProvinceCode,
    activePlotPoints,
    viewMode,
    selectedProvinceCode,
    selectedProvinceFilter,
    selectedCategory,
    selectedCropId,
    selectedCropName,
    selectedHarvestMonth,
    isDesktopPanelOpen,
    fitToActiveMarkers,
    user?.role,
    navigate,
  ])

  // Filter Event Handlers
  const handleResetFilters = () => {
    const hadProvinceContext = Boolean(selectedProvinceFilter || selectedProvinceCode)
    setSelectedProvinceCode(null)
    updatePublicFilterParams(
      { province: '', category: '', cropId: '', cropName: '', harvestMonth: '' },
      false
    )
    if (hadProvinceContext) {
      fitOverviewBounds(isDesktopPanelOpen, true)
    }
  }

  const handleProvinceFilterChange = (val: string) => {
    const normalized = normalizeSouthernProvinceCode(val)
    if (normalized) {
      setSelectedProvinceCode(normalized)
      setIsDesktopPanelOpen(true)
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setIsMobileSheetOpen(false)
      }
      flyCameraToProvince(normalized, true)
    } else {
      const hadProvince = Boolean(selectedProvinceFilter || selectedProvinceCode)
      if (selectedProvinceCode === selectedProvinceFilter) {
        setSelectedProvinceCode(null)
      }
      if (hadProvince) {
        fitOverviewBounds(isDesktopPanelOpen, true)
      }
    }
    updatePublicFilterParams(
      {
        province: normalized,
        category: selectedCategory,
        cropId: selectedCropId,
        cropName: selectedCropName,
        harvestMonth: selectedHarvestMonth,
      },
      false
    )
  }

  const handleCategoryChange = (val: string) => {
    const keepCrop =
      !val ||
      !selectedCropId ||
      cropOptions.some(
        (c) => String(c.id) === selectedCropId && (!c.category_key || c.category_key === val)
      )
    const keepCropName =
      !val ||
      !selectedCropName ||
      supplyCropOptions.some(
        (sc) => sc.crop_name === selectedCropName && (!sc.category_key || sc.category_key === val)
      )
    updatePublicFilterParams(
      {
        province: selectedProvinceFilter,
        category: val,
        cropId: keepCrop ? selectedCropId : '',
        cropName: keepCropName ? selectedCropName : '',
        harvestMonth: selectedHarvestMonth,
      },
      false
    )
  }

  const handleCropFilterChange = (val: string) => {
    const chosenCrop = cropOptions.find((c) => String(c.id) === val)
    const shouldClearConflictingCategory =
      Boolean(selectedCategory) &&
      Boolean(chosenCrop?.category_key) &&
      chosenCrop?.category_key !== selectedCategory

    updatePublicFilterParams(
      {
        province: selectedProvinceFilter,
        category: shouldClearConflictingCategory ? '' : selectedCategory,
        cropId: val,
        cropName: '',
        harvestMonth: selectedHarvestMonth,
      },
      false
    )
  }

  const handleSupplyCropNameChange = (cropName: string) => {
    const chosen = supplyCropOptions.find((sc) => sc.crop_name === cropName)
    const shouldClearConflictingCategory =
      Boolean(selectedCategory) &&
      Boolean(chosen?.category_key) &&
      chosen?.category_key !== selectedCategory

    updatePublicFilterParams(
      {
        province: selectedProvinceFilter,
        category: shouldClearConflictingCategory ? '' : selectedCategory,
        cropId: '',
        cropName,
        harvestMonth: selectedHarvestMonth,
      },
      false
    )
  }

  const handleSearchSelectCrop = (crop: PublicMapCropOption) => {
    const hasCategoryConflict =
      Boolean(selectedCategory) &&
      Boolean(crop.category_key) &&
      crop.category_key !== selectedCategory

    updatePublicFilterParams(
      {
        province: selectedProvinceFilter,
        category: hasCategoryConflict ? '' : selectedCategory,
        cropId: String(crop.id),
        cropName: '',
        harvestMonth: selectedHarvestMonth,
      },
      false
    )
  }

  const handleSearchSelectSupplyCrop = (crop: PublicMapSupplyCropOption) => {
    const hasCategoryConflict =
      Boolean(selectedCategory) &&
      Boolean(crop.category_key) &&
      crop.category_key !== selectedCategory

    updatePublicFilterParams(
      {
        province: selectedProvinceFilter,
        category: hasCategoryConflict ? '' : selectedCategory,
        cropId: crop.published_crop_id !== null ? String(crop.published_crop_id) : '',
        cropName: crop.published_crop_id !== null ? '' : crop.crop_name,
        harvestMonth: selectedHarvestMonth,
      },
      false
    )
  }

  const handleHarvestMonthChange = (val: string) => {
    updatePublicFilterParams(
      {
        province: selectedProvinceFilter,
        category: selectedCategory,
        cropId: selectedCropId,
        cropName: selectedCropName,
        harvestMonth: sanitizeMonthParam(val),
      },
      false
    )
  }

  const handleToggleFilterButton = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsMobileFilterOpen((prev) => !prev)
    } else {
      setIsDesktopFilterOpen((prev) => !prev)
    }
  }

  const handleRetryStats = () => {
    if (optionsError) {
      setOptionsRetryTick((n) => n + 1)
    }
    setStatsReloadTick((n) => n + 1)
  }

  const handleBackToProvinceList = () => {
    setSelectedProvinceCode(null)
    setHighlightedCropKey(null)
    if (selectedProvinceFilter) {
      updatePublicFilterParams(
        {
          province: '',
          category: selectedCategory,
          cropId: selectedCropId,
          cropName: selectedCropName,
          harvestMonth: selectedHarvestMonth,
        },
        false
      )
    } else {
      fitOverviewBounds(isDesktopPanelOpen, true)
    }
  }

  const handleFocusCropOnMap = useCallback(
    (cropKey: string, cropName: string) => {
      const map = mapInstanceRef.current
      if (!map) return
      setHighlightedCropKey(cropKey)

      const normTargetKey = normalizeVietnameseSearchText(cropKey)
      const normTargetName = normalizeVietnameseSearchText(cropName)

      const matchedPoint =
        activePlotPoints.find((pt) => {
          const inputs = getProvinceCropIconInputs(pt.sourceEntry as PublicMapProvinceEntry, viewMode)
          return inputs.some((item) => {
            const k = normalizeVietnameseSearchText(item.cropKey ?? item.slug ?? '')
            const n = normalizeVietnameseSearchText(item.name ?? '')
            return (
              (k !== '' && (k === normTargetKey || k === normTargetName)) ||
              (n !== '' && (n === normTargetName || n === normTargetKey))
            )
          })
        }) ?? activePlotPoints[0]

      if (!matchedPoint) return
      const targetMarker = markersMapRef.current.get(matchedPoint.key)
      if (!targetMarker) return

      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setIsMobileSheetOpen(false)
      }

      const openTargetPopup = () => {
        const targetZoom = Math.max(map.getZoom(), 11)
        const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 1024
        if (isDesktopViewport && isDesktopPanelOpen) {
          const projected = map.project([matchedPoint.lat, matchedPoint.lng], targetZoom)
          const adjusted = map.unproject(L.point(projected.x - 160, projected.y - 20), targetZoom)
          map.flyTo(adjusted, targetZoom, {
            animate: !prefersReducedMotion(),
            duration: 0.65,
          })
        } else {
          map.flyTo([matchedPoint.lat, matchedPoint.lng], targetZoom, {
            animate: !prefersReducedMotion(),
            duration: 0.65,
          })
        }
        window.setTimeout(() => {
          targetMarker.openPopup()
        }, 320)
      }

      const layerGroup = clusterGroupRef.current
      if (layerGroup && typeof layerGroup.zoomToShowLayer === 'function') {
        layerGroup.zoomToShowLayer(targetMarker, () => {
          targetMarker.openPopup()
        })
      } else {
        openTargetPopup()
      }
    },
    [activePlotPoints, isDesktopPanelOpen, viewMode]
  )

  const handleResetView = () => {
    const map = mapInstanceRef.current
    if (!map) return
    map.invalidateSize({ animate: false })
    if (selectedProvinceCode || selectedProvinceFilter) {
      handleBackToProvinceList()
      return
    }
    if (activePlotPoints.length > 0) {
      fitToActiveMarkers(activePlotPoints, isDesktopPanelOpen, true)
      return
    }
    fitOverviewBounds(isDesktopPanelOpen, true)
  }

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn()
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut()

  const activeChips = useMemo<PublicMapFilterChip[]>(() => {
    const chips: PublicMapFilterChip[] = []

    if (selectedProvinceFilter) {
      const prov = canonicalProvinces.find((p) => p.code === selectedProvinceFilter)
      chips.push({
        key: 'province',
        label: `Địa phương: ${prov?.name ?? normalizeSouthernProvinceDisplayName(selectedProvinceFilter)}`,
      })
    }

    if (selectedCategory) {
      const cat = categoryOptions.find((c) => c.key === selectedCategory)
      chips.push({
        key: 'category',
        label: `Nhóm cây: ${cat?.name ?? selectedCategory}`,
      })
    }

    if (selectedCropId) {
      const crop = cropOptions.find((c) => String(c.id) === selectedCropId)
      chips.push({
        key: 'crop',
        label: `Cây trồng: ${crop?.common_name ?? `#${selectedCropId}`}`,
      })
    } else if (selectedCropName) {
      chips.push({
        key: 'crop',
        label: `Cây trồng: ${selectedCropName}`,
      })
    }

    if (selectedHarvestMonth) {
      chips.push({
        key: 'harvestMonth',
        label: `Thu hoạch: ${formatHarvestMonthLabel(selectedHarvestMonth)}`,
      })
    }

    return chips
  }, [
    selectedProvinceFilter,
    selectedCategory,
    selectedCropId,
    selectedCropName,
    selectedHarvestMonth,
    canonicalProvinces,
    categoryOptions,
    cropOptions,
  ])

  const handleRemoveChip = (key: PublicMapFilterChip['key']) => {
    if (key === 'province') handleProvinceFilterChange('')
    else if (key === 'category') handleCategoryChange('')
    else if (key === 'crop') {
      handleCropFilterChange('')
    } else if (key === 'harvestMonth') handleHarvestMonthChange('')
  }

  const combinedError = statsError ?? (statsData ? null : optionsError)

  const statusPillText = useMemo(() => {
    if (loadingStats) return 'Đang tải thống kê...'
    if (combinedError) return null
    if (viewMode === 'supply') {
      if (disclosedCountForMode > 0 && supplyPresenceCount > 0) {
        return `${disclosedCountForMode} địa phương có số liệu · ${supplyPresenceCount} có nguồn cung`
      }
      if (disclosedCountForMode > 0) {
        return `${disclosedCountForMode}/8 địa phương có nguồn cung công bố`
      }
      if (supplyPresenceCount > 0) {
        return `${supplyPresenceCount}/8 địa phương có nguồn cung`
      }
    } else if (disclosedCountForMode > 0) {
      return `${disclosedCountForMode}/8 địa phương có thống kê canh tác`
    }
    if (activeFiltersCount > 0) {
      return viewMode === 'supply'
        ? 'Không có nguồn cung công khai phù hợp bộ lọc'
        : 'Không có thống kê canh tác phù hợp bộ lọc'
    }
    return viewMode === 'supply'
      ? 'Chưa có nguồn cung công khai'
      : 'Chưa có thống kê canh tác công khai'
  }, [loadingStats, combinedError, disclosedCountForMode, supplyPresenceCount, activeFiltersCount, viewMode])

  return (
    <div className="bg-[var(--color-bg-page)] min-h-[calc(100vh-64px)] flex flex-col text-[var(--color-text-primary)]">
      {/* Compact Header + Search-First Toolbar (single balanced row on Desktop) */}
      <div className="bg-white border-b border-[var(--color-border-subtle)] relative z-30">
        <div className="max-w-[1536px] mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-6">
            <div className="min-w-0">
              <nav
                aria-label="Breadcrumb"
                className="text-[11px] text-slate-500 flex items-center gap-1.5 mb-0.5"
              >
                <Link to="/" className="hover:text-[var(--color-brand-primary)] hover:underline">
                  Trang chủ
                </Link>
                <span>/</span>
                <span className="text-slate-900 font-medium">Bản đồ nông nghiệp</span>
              </nav>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h1 className="font-heading font-extrabold text-lg sm:text-xl text-slate-900 tracking-tight leading-tight">
                  Bản đồ nông nghiệp Nam Bộ
                </h1>
                <p className="text-xs text-slate-600">
                  Khám phá thông tin nông nghiệp công khai theo địa phương
                </p>
              </div>
            </div>

            {/* Search Bar + Filter Trigger (with Desktop Popover anchored here) */}
            <div className="relative w-full lg:w-[460px] xl:w-[520px] shrink-0">
              <PublicMapSearchBar
                provinces={canonicalProvinces}
                crops={cropOptions}
                supplyCrops={supplyCropOptions}
                activeFiltersCount={activeFiltersCount}
                isFilterOpen={isDesktopFilterOpen || isMobileFilterOpen}
                onToggleFilter={handleToggleFilterButton}
                onSelectProvince={handleProvinceFilterChange}
                onSelectCrop={handleSearchSelectCrop}
                onSelectSupplyCrop={handleSearchSelectSupplyCrop}
                filterButtonRef={filterButtonRef}
              />

              {/* Desktop Advanced Filter Popover */}
              {isDesktopFilterOpen && (
                <div
                  ref={filterPopoverRef}
                  role="dialog"
                  aria-label="Bộ lọc bản đồ nâng cao"
                  data-lenis-prevent
                  className="hidden lg:block absolute right-0 top-[calc(100%+8px)] w-[360px] rounded-[var(--radius-lg,12px)] border border-slate-200 bg-white shadow-xl p-4 z-50"
                >
                  <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
                    <h2 className="font-heading font-bold text-sm text-slate-900">Bộ lọc nâng cao</h2>
                    <button
                      type="button"
                      onClick={() => setIsDesktopFilterOpen(false)}
                      aria-label="Đóng bộ lọc"
                      className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <PublicMapFilterFields
                    idPrefix="desktop-map-filter"
                    provinces={canonicalProvinces}
                    categories={categoryOptions}
                    crops={cropOptions}
                    supplyCrops={supplyCropOptions}
                    selectedProvince={selectedProvinceFilter}
                    selectedCategory={selectedCategory}
                    selectedCropId={selectedCropId}
                    selectedCropName={selectedCropName}
                    selectedHarvestMonth={selectedHarvestMonth}
                    loadingOptions={loadingOptions}
                    onProvinceChange={handleProvinceFilterChange}
                    onCategoryChange={handleCategoryChange}
                    onCropChange={handleCropFilterChange}
                    onSupplyCropNameChange={handleSupplyCropNameChange}
                    onHarvestMonthChange={handleHarvestMonthChange}
                  />

                  <div className="pt-3.5 mt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      disabled={activeFiltersCount === 0}
                      className="text-xs font-medium text-slate-600 hover:text-[var(--color-brand-primary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Đặt lại tất cả
                    </button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setIsDesktopFilterOpen(false)}
                    >
                      Áp dụng
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Active Filter Chips */}
          <PublicMapFilterChips
            chips={activeChips}
            onRemoveChip={handleRemoveChip}
            onResetAll={handleResetFilters}
          />

          {/* Mobile View Mode Switch (clean full-width bar, zero horizontal overflow) */}
          <div className="lg:hidden pt-2">
            <PublicMapViewSwitch viewMode={viewMode} onChange={setViewMode} fullWidth />
          </div>
        </div>
      </div>

      {/* Subtle tile warning notice if OSM tiles fail */}
      {hasTileError && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-xs text-amber-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>Bản đồ nền đang tải chậm. Số liệu thống kê theo địa phương vẫn hoạt động bình thường.</span>
          </div>
          <button
            type="button"
            onClick={() => setHasTileError(false)}
            aria-label="Đóng thông báo bản đồ nền"
            className="p-1 text-amber-700 hover:bg-amber-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Full-Width Map Workspace */}
      <div className="max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-2.5 flex-1 w-full flex flex-col">
        <section
          aria-label="Không gian bản đồ nông nghiệp Nam Bộ"
          className="relative flex-1 w-full h-[calc(100vh-248px)] min-h-[410px] sm:h-[calc(100vh-220px)] lg:h-[calc(100vh-164px)] lg:min-h-[560px] rounded-[var(--radius-lg,12px)] overflow-hidden border border-slate-200 bg-slate-100 shadow-xs"
        >
          {/* Leaflet Canvas (soft light desaturation so green MEKAGREEN pins pop cleanly) */}
          <div
            ref={mapContainerRef}
            data-lenis-prevent
            className="absolute inset-0 z-10 [&_.leaflet-tile-pane]:saturate-[0.72] [&_.leaflet-tile-pane]:brightness-[1.03] [&_.leaflet-tile-pane]:contrast-[0.96]"
          />

          {/* Desktop Left Floating Compact Panel: 8 Provinces / Selected Province Detail */}
          <div className="hidden lg:block absolute top-3 left-3 bottom-3 z-20 pointer-events-none">
            {isDesktopPanelOpen ? (
              <aside
                aria-label={selectedProvinceItem ? `Chi tiết ${selectedProvinceItem.name}` : 'Danh sách 8 địa phương Nam Bộ'}
                data-lenis-prevent
                className="pointer-events-auto w-[336px] max-h-full bg-white/98 backdrop-blur-xs rounded-[var(--radius-lg,12px)] border border-slate-200 shadow-lg flex flex-col min-h-0 overflow-hidden"
              >
                {selectedProvinceItem ? (
                  <PublicProvinceDetailContent
                    province={selectedProvinceItem}
                    statsEntry={selectedProvinceStats}
                    supplyPresence={supplyPresenceByCode.get(selectedProvinceItem.code)}
                    activeFilterQuery={{
                      category: selectedCategory || undefined,
                      cropId: selectedCropId || undefined,
                      cropName: selectedCropName || undefined,
                      harvestMonth: selectedHarvestMonth || undefined,
                    }}
                    viewMode={viewMode}
                    hasSeasonFilters={hasSeasonFilters}
                    isFilteredProvince={selectedProvinceFilter === selectedProvinceItem.code}
                    loadingStats={loadingStats}
                    error={combinedError}
                    userRole={user?.role}
                    highlightedCropKey={highlightedCropKey}
                    onFocusCropOnMap={handleFocusCropOnMap}
                    onBackToList={handleBackToProvinceList}
                    onClose={() => {
                      handleBackToProvinceList()
                      setIsDesktopPanelOpen(false)
                    }}
                    onToggleFilterProvince={(code) =>
                      handleProvinceFilterChange(selectedProvinceFilter === code ? '' : code)
                    }
                    onRetry={handleRetryStats}
                  />
                ) : (
                  <>
                    <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                      <div>
                        <h2 className="font-heading font-bold text-sm text-slate-900">
                          8 địa phương Nam Bộ
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          Chọn địa phương để xem thống kê
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsDesktopPanelOpen(false)}
                        aria-label="Thu gọn danh sách 8 địa phương"
                        title="Thu gọn"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="overflow-y-auto flex-1">
                      <PublicProvinceListContent
                        provinces={canonicalProvinces}
                        statsByCode={statsByCode}
                        presenceByCode={supplyPresenceByCode}
                        viewMode={viewMode}
                        selectedProvinceCode={selectedProvinceCode}
                        loadingStats={loadingStats}
                        hasError={Boolean(combinedError)}
                        onSelectProvince={handleOpenProvinceDetail}
                      />
                    </div>
                  </>
                )}
              </aside>
            ) : (
              <button
                type="button"
                onClick={() => setIsDesktopPanelOpen(true)}
                className="pointer-events-auto h-9 px-3.5 rounded-[var(--radius-md,8px)] bg-white/95 hover:bg-white border border-slate-200 shadow-sm text-xs font-semibold text-slate-800 inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[var(--color-brand-primary)]" aria-hidden="true" />
                <span>8 địa phương</span>
              </button>
            )}
          </div>

          {/* Top Bar Over Map: Desktop View Switch + Active Viewing Pill + Status Pill + Overview Reset */}
          <div
            className={`absolute top-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none right-14 ${
              isDesktopPanelOpen ? 'left-3 lg:left-[360px]' : 'left-3 lg:left-[144px]'
            }`}
          >
            <div className="hidden lg:block pointer-events-auto">
              <PublicMapViewSwitch viewMode={viewMode} onChange={setViewMode} />
            </div>

            {selectedProvinceItem && (
              <div
                aria-live="polite"
                className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-md,8px)] bg-emerald-50/95 border border-emerald-200 shadow-sm text-xs text-emerald-950"
              >
                <MapPin className="w-3.5 h-3.5 text-[var(--color-brand-primary)] shrink-0" aria-hidden="true" />
                <span className="font-semibold">Đang xem: {selectedProvinceItem.name}</span>
              </div>
            )}

            {selectedProvinceItem && (
              <button
                type="button"
                onClick={handleResetView}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-md,8px)] bg-white/95 hover:bg-white border border-slate-200 shadow-sm text-xs font-semibold text-slate-700 hover:text-[var(--color-brand-primary)] cursor-pointer transition-colors"
              >
                <Compass className="w-3.5 h-3.5 text-[var(--color-brand-primary)] shrink-0" aria-hidden="true" />
                <span>Toàn vùng Nam Bộ</span>
              </button>
            )}

            {statusPillText && !selectedProvinceItem && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-md,8px)] bg-white/95 border border-slate-200 shadow-sm text-xs text-slate-700"
              >
                {loadingStats ? (
                  <RotateCw className="w-3.5 h-3.5 animate-spin text-[var(--color-brand-primary)] shrink-0" aria-hidden="true" />
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      disclosedCountForMode > 0
                        ? 'bg-[var(--color-brand-primary)]'
                        : supplyPresenceCount > 0
                          ? 'bg-teal-500'
                          : 'bg-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="font-medium">{statusPillText}</span>
                {!loadingStats && disclosedCountForMode === 0 && supplyPresenceCount === 0 && activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-[var(--color-brand-primary)] font-semibold hover:underline cursor-pointer"
                  >
                    Đặt lại
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Non-blocking Error / Rate-Limit Banner (hidden when detail panel already displays error) */}
          {!loadingStats && combinedError && !(selectedProvinceItem && (isDesktopPanelOpen || isMobileSheetOpen)) && (
            <div
              className={`absolute top-14 z-25 pointer-events-none right-14 ${
                isDesktopPanelOpen ? 'left-3 lg:left-[360px]' : 'left-3 lg:left-[144px]'
              }`}
            >
              <div className="pointer-events-auto max-w-md rounded-[var(--radius-md,8px)] bg-white/98 border border-slate-200 shadow-md p-3 space-y-2">
                <Alert
                  variant={combinedError.isRateLimited ? 'warning' : 'error'}
                  title={
                    combinedError.isRateLimited
                      ? 'Thao tác quá nhanh'
                      : combinedError.isNetworkError
                        ? 'Mất kết nối máy chủ'
                        : 'Không thể tải dữ liệu thống kê'
                  }
                >
                  <p className="text-xs">{combinedError.message}</p>
                </Alert>
                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleRetryStats}
                    icon={<RotateCw className="w-3.5 h-3.5" />}
                  >
                    Thử lại
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Map Zoom Controls (+, -, Reset) */}
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleZoomIn}
                aria-label="Phóng to bản đồ"
                title="Phóng to"
                className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-white/95 text-slate-800 shadow-sm border border-slate-200 flex items-center justify-center hover:bg-white active:bg-slate-100 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                aria-label="Thu nhỏ bản đồ"
                title="Thu nhỏ"
                className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-white/95 text-slate-800 shadow-sm border border-slate-200 flex items-center justify-center hover:bg-white active:bg-slate-100 transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                aria-label="Trở về khung nhìn toàn vùng Nam Bộ"
                title="Toàn vùng Nam Bộ"
                className="w-9 h-9 rounded-[var(--radius-md,8px)] bg-white/95 text-[var(--color-brand-primary)] shadow-sm border border-slate-200 flex items-center justify-center hover:bg-white active:bg-slate-100 transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
              </button>
          </div>

          {/* Mobile Bottom Bar: Compact Selected Province Bar OR 8 địa phương Button */}
          <div className="lg:hidden absolute bottom-3.5 left-3 right-3 z-20 pointer-events-none flex items-center justify-between gap-2">
            {selectedProvinceItem ? (
              <div className="pointer-events-auto w-full rounded-[var(--radius-lg,12px)] bg-white/98 border border-slate-200 shadow-lg px-3 py-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIsMobileSheetOpen(true)}
                  className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[var(--color-brand-primary)] shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 truncate leading-tight">
                      {selectedProvinceItem.name}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {loadingStats
                        ? 'Đang tải...'
                        : combinedError
                          ? 'Không thể tải dữ liệu'
                          : getProvinceMetricSummaryForMode(selectedProvinceStats, viewMode) ??
                            (viewMode === 'supply' && supplyPresenceByCode.has(selectedProvinceItem.code)
                              ? 'Có nguồn cung'
                              : viewMode === 'supply'
                                ? 'Nguồn cung: —'
                                : 'Canh tác: —')}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--color-brand-primary)] shrink-0">
                    <span>Xem chi tiết</span>
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProvinceCode(null)
                    if (selectedProvinceFilter) {
                      handleProvinceFilterChange('')
                    } else {
                      fitOverviewBounds(false, true)
                    }
                  }}
                  aria-label="Đóng địa phương đang chọn"
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsMobileSheetOpen(true)}
                className="pointer-events-auto h-11 px-4 rounded-full bg-white text-slate-900 border border-slate-200 shadow-md text-sm font-semibold inline-flex items-center gap-2 active:bg-slate-50 cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
                <span>8 địa phương</span>
                {!loadingStats && !combinedError && (disclosedCountForMode > 0 || supplyPresenceCount > 0) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-[var(--color-brand-dark)] text-[11px] font-bold">
                    {disclosedCountForMode + supplyPresenceCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Bottom-Left Subtle Scope Notice on Desktop */}
          <div
            className={`hidden lg:block absolute bottom-3 z-20 pointer-events-none ${
              isDesktopPanelOpen ? 'left-[320px]' : 'left-3'
            }`}
          >
            <div className="px-2.5 py-1 rounded-md bg-white/90 border border-slate-200/80 text-[11px] text-slate-500 shadow-xs">
              Điểm đánh dấu đại diện trung tâm hành chính 8 tỉnh/thành Nam Bộ • Không hiển thị GPS nhà vườn • OpenStreetMap
            </div>
          </div>
        </section>
      </div>

      {/* Mobile Drawer: Advanced Filters */}
      <Drawer
        isOpen={isMobileFilterOpen}
        onClose={() => setIsMobileFilterOpen(false)}
        title="Bộ lọc nâng cao"
        position="right"
        size="sm"
      >
        <div className="flex flex-col gap-4 py-1">
          <PublicMapFilterFields
            idPrefix="mobile-map-filter"
            provinces={canonicalProvinces}
            categories={categoryOptions}
            crops={cropOptions}
            supplyCrops={supplyCropOptions}
            selectedProvince={selectedProvinceFilter}
            selectedCategory={selectedCategory}
            selectedCropId={selectedCropId}
            selectedCropName={selectedCropName}
            selectedHarvestMonth={selectedHarvestMonth}
            loadingOptions={loadingOptions}
            onProvinceChange={handleProvinceFilterChange}
            onCategoryChange={handleCategoryChange}
            onCropChange={handleCropFilterChange}
            onSupplyCropNameChange={handleSupplyCropNameChange}
            onHarvestMonthChange={handleHarvestMonthChange}
          />

          <div className="pt-4 border-t border-slate-200 flex items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={handleResetFilters}
              className="w-1/2 justify-center"
            >
              Đặt lại tất cả
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => setIsMobileFilterOpen(false)}
              className="w-1/2 justify-center"
            >
              Xem bản đồ
            </Button>
          </div>
        </div>
      </Drawer>

      {/* Mobile Bottom Sheet: 8 Provinces Directory & Province Detail */}
      {isMobileSheetOpen && (
        <div
          role="presentation"
          data-lenis-prevent
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsMobileSheetOpen(false)
            }
          }}
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/40 flex items-end"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              selectedProvinceItem
                ? `Chi tiết ${selectedProvinceItem.name}`
                : 'Danh sách 8 địa phương Nam Bộ'
            }
            className="w-full max-h-[82vh] bg-white rounded-t-2xl shadow-2xl border-t border-slate-200 flex flex-col overflow-hidden"
          >
            {/* Sheet Handle */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
            </div>

            {selectedProvinceItem ? (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <PublicProvinceDetailContent
                  province={selectedProvinceItem}
                  statsEntry={selectedProvinceStats}
                  supplyPresence={supplyPresenceByCode.get(selectedProvinceItem.code)}
                  activeFilterQuery={{
                    category: selectedCategory || undefined,
                    cropId: selectedCropId || undefined,
                    cropName: selectedCropName || undefined,
                    harvestMonth: selectedHarvestMonth || undefined,
                  }}
                  viewMode={viewMode}
                  hasSeasonFilters={hasSeasonFilters}
                  isFilteredProvince={selectedProvinceFilter === selectedProvinceItem.code}
                  loadingStats={loadingStats}
                  error={combinedError}
                  userRole={user?.role}
                  highlightedCropKey={highlightedCropKey}
                  onFocusCropOnMap={handleFocusCropOnMap}
                  onBackToList={handleBackToProvinceList}
                  onClose={() => setIsMobileSheetOpen(false)}
                  onToggleFilterProvince={(code) =>
                    handleProvinceFilterChange(selectedProvinceFilter === code ? '' : code)
                  }
                  onRetry={handleRetryStats}
                />
              </div>
            ) : (
              <>
                <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                  <div>
                    <h2 className="font-heading font-bold text-base text-slate-900">
                      8 địa phương Nam Bộ
                    </h2>
                    <p className="text-xs text-slate-500">
                      Chọn địa phương để xem thống kê công khai
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMobileSheetOpen(false)}
                    aria-label="Đóng danh sách địa phương"
                    className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <div className="overflow-y-auto flex-1 pb-4">
                  <PublicProvinceListContent
                    provinces={canonicalProvinces}
                    statsByCode={statsByCode}
                    presenceByCode={supplyPresenceByCode}
                    viewMode={viewMode}
                    selectedProvinceCode={selectedProvinceCode}
                    loadingStats={loadingStats}
                    hasError={Boolean(combinedError)}
                    onSelectProvince={(code) => handleOpenProvinceDetail(code, { keepMobileSheetCollapsed: true })}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default MapPage
