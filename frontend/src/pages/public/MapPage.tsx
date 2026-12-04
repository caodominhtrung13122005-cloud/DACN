import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import L from 'leaflet'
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
import {
  formatHarvestMonthLabel,
  getProvinceMetricSummaryForMode,
  isProvinceDisclosedForMode,
  normalizeProvinceCatalog,
  type PublicMapViewMode,
} from '../../features/farming/utils/publicMapUtils'
import {
  normalizeSouthernProvinceDisplayName,
  PROVINCE_CAMERA_BOUNDS,
  PROVINCE_REFERENCE_GEO,
  SOUTHERN_PROVINCE_CODES,
  SOUTHERN_VN_OVERVIEW_BOUNDS,
} from '../../features/farming/utils/southernVietnamGeo'
import { normalizeSouthernProvinceCode } from '../../features/marketplace/filterUtils'
import { buyerDemandService } from '../../services/api/buyerDemandService'
import {
  isAbortError,
  parsePublicMapError,
  publicMapService,
  type PublicMapErrorInfo,
} from '../../services/api/publicMapService'
import type {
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

function buildProvinceMarkerIcon(
  province: PublicMapProvinceEntry,
  viewMode: PublicMapViewMode,
  isSelected: boolean
): L.DivIcon {
  const displayName = normalizeSouthernProvinceDisplayName(
    province.province_code,
    province.province_name
  )
  const metric = getProvinceMetricSummaryForMode(province, viewMode)
  const label = metric ? `${displayName} • ${metric}` : displayName
  const ring = isSelected
    ? 'ring-3 ring-[#2E7D32]/35 scale-105'
    : 'hover:scale-105'

  const html = `
    <div class="inline-flex flex-col items-center cursor-pointer transition-transform duration-150 ${ring}">
      <div class="px-2.5 py-1 rounded-full bg-[#2E7D32] text-white border-2 border-white shadow-md whitespace-nowrap text-[11px] font-semibold leading-none">
        ${escapeHtml(label)}
      </div>
      <div class="w-2 h-2 bg-[#2E7D32] rotate-45 -mt-1 border-r border-b border-white"></div>
    </div>
  `

  return L.divIcon({
    html,
    className: 'mekagreen-province-stat-marker',
    iconSize: [160, 32],
    iconAnchor: [80, 30],
    popupAnchor: [0, -28],
  })
}

export function MapPage() {
  const { user } = useAuth()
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
  const [buyerSupplyProvinces, setBuyerSupplyProvinces] = useState<
    Array<{
      province_code: string
      province_name: string
      centroid_latitude?: number | null
      contributing_farmers_count: number
      approved_listings_count: number
      available_listings_count?: number
      published_expected_quantity_kg: string
      published_available_quantity_kg: string
      crops?: Array<{
        crop_name: string
        category: string
        listings_count: number
        available_quantity_kg: string
      }>
    }>
  >([])
  const [loadingStats, setLoadingStats] = useState<boolean>(true)
  const [statsError, setStatsError] = useState<PublicMapErrorInfo | null>(null)
  const [statsReloadTick, setStatsReloadTick] = useState(0)
  const statsRequestSeqRef = useRef(0)
  const lastStatsReloadTickRef = useRef(0)

  const isBuyerUser = user?.role === 'BUYER'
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

        const [publicRes, buyerRes] = await Promise.all([
          publicMapService.getMapStats(filterPayload, {
            signal: controller.signal,
            forceRefresh,
          }),
          isBuyerUser
            ? buyerDemandService
                .getSupplyMapSummary(filterPayload, { signal: controller.signal })
                .catch(() => null)
            : Promise.resolve(null),
        ])

        if (active && requestSeq === statsRequestSeqRef.current) {
          setStatsData(publicRes)
          setBuyerSupplyProvinces(buyerRes?.data?.provinces ?? [])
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
    isBuyerUser,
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

  const buyerCropNamesByCode = useMemo(() => {
    const map = new Map<string, string[]>()
    if (!isBuyerUser) return map
    buyerSupplyProvinces.forEach((p) => {
      const names = (p.crops ?? [])
        .map((c) => c.crop_name?.trim())
        .filter((n): n is string => Boolean(n))
      if (names.length > 0) {
        map.set(p.province_code, names)
      }
    })
    return map
  }, [isBuyerUser, buyerSupplyProvinces])

  const statsByCode = useMemo(() => {
    const map = new Map<string, PublicMapProvinceEntry>()
    for (const entry of statsData?.data.provinces ?? []) {
      map.set(entry.province_code, entry)
    }

    // For logged-in BUYER: synchronize supply layer strictly with Admin-approved Buyer supply summary
    if (isBuyerUser && !selectedCropName) {
      for (const bp of buyerSupplyProvinces) {
        const existing = map.get(bp.province_code)
        const buyerCrops = (bp.crops ?? []).map((c) => ({
          crop_key: c.crop_name.trim().toLowerCase(),
          crop_name: c.crop_name,
          category: c.category,
          listings_count: c.listings_count,
          expected_quantity_kg: c.available_quantity_kg,
          available_quantity_kg: c.available_quantity_kg,
        }))
        if (existing) {
          map.set(bp.province_code, {
            ...existing,
            published_supply_stats: {
              ...existing.published_supply_stats,
              disclosed: bp.approved_listings_count > 0,
              contributing_farmers_count: bp.contributing_farmers_count,
              approved_listings_count: bp.approved_listings_count,
              published_expected_quantity_kg: bp.published_expected_quantity_kg,
              published_available_quantity_kg: bp.published_available_quantity_kg,
              crops:
                existing.published_supply_stats.crops &&
                existing.published_supply_stats.crops.length > 0
                  ? existing.published_supply_stats.crops
                  : buyerCrops,
            },
          })
        } else {
          map.set(bp.province_code, {
            province_code: bp.province_code,
            province_name: bp.province_name,
            historical_names: '',
            centroid_latitude: null,
            centroid_longitude: null,
            boundary_geojson: null,
            coordinates_verified: false,
            area_stats: {
              disclosed: false,
              contributing_farmers_count: 0,
              production_areas_count: null,
              total_planted_area_ha: null,
            },
            season_stats: {
              disclosed: false,
              contributing_farmers_count: 0,
              active_seasons_count: null,
              seasons_with_expected_yield_count: null,
              expected_yield_kg: null,
            },
            published_supply_stats: {
              disclosed: bp.approved_listings_count > 0,
              contributing_farmers_count: bp.contributing_farmers_count,
              approved_listings_count: bp.approved_listings_count,
              published_expected_quantity_kg: bp.published_expected_quantity_kg,
              published_available_quantity_kg: bp.published_available_quantity_kg,
              crops: buyerCrops,
              harvest_months: [],
            },
            breakdown_disclosure: {
              crop_breakdown_disclosed: false,
              harvest_breakdown_disclosed: false,
              suppression_reason: null,
            },
            crop_breakdown: [],
            harvest_month_breakdown: [],
          })
        }
      }
    }

    return map
  }, [statsData, isBuyerUser, buyerSupplyProvinces, selectedCropName])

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
  const markersMapRef = useRef<Map<string, L.Marker>>(new Map())
  const initialProvinceParamRef = useRef(selectedProvinceFilter)

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const fitOverviewBounds = useCallback((panelVisibleOnDesktop: boolean, animate = false) => {
    const map = mapInstanceRef.current
    if (!map) return
    const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 1024
    const leftPad = isDesktopViewport && panelVisibleOnDesktop ? 316 : 16
    const topPad = isDesktopViewport ? 56 : 52
    const rightPad = isDesktopViewport ? 52 : 48
    const bottomPad = isDesktopViewport ? 28 : 56
    const shouldAnimate = animate && !prefersReducedMotion()
    const options: L.FitBoundsOptions = {
      paddingTopLeft: [leftPad, topPad],
      paddingBottomRight: [rightPad, bottomPad],
      maxZoom: 9,
      animate: shouldAnimate,
      duration: shouldAnimate ? 0.95 : 0,
      easeLinearity: 0.25,
    }
    if (shouldAnimate) {
      map.flyToBounds(SOUTHERN_VN_OVERVIEW_BOUNDS, options)
    } else {
      map.fitBounds(SOUTHERN_VN_OVERVIEW_BOUNDS, options)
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
      const leftPad = isDesktopViewport && panelVisibleOnDesktop ? 320 : 20
      const topPad = isDesktopViewport ? 60 : 56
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
          paddingTopLeft: [isDesktopViewport ? 320 : 20, isDesktopViewport ? 60 : 56],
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

  // Render markers strictly when coordinates_verified === true
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    markersMapRef.current.forEach((marker) => marker.remove())
    markersMapRef.current.clear()

    if (verifiedDisclosedProvinces.length === 0) {
      return
    }

    verifiedDisclosedProvinces.forEach((province) => {
      const coords: [number, number] = [province.centroid_latitude, province.centroid_longitude]
      const displayName = normalizeSouthernProvinceDisplayName(
        province.province_code,
        province.province_name
      )
      const marker = L.marker(coords, {
        icon: buildProvinceMarkerIcon(
          province,
          viewMode,
          province.province_code === selectedProvinceCode
        ),
        title: displayName,
      }).addTo(map)

      marker.on('click', () => {
        handleOpenProvinceRef.current(province.province_code)
      })

      markersMapRef.current.set(province.province_code, marker)
    })
  }, [verifiedDisclosedProvinces, viewMode, selectedProvinceCode])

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

  const handleResetView = () => {
    const map = mapInstanceRef.current
    if (!map) return
    map.invalidateSize({ animate: false })
    if (verifiedDisclosedProvinces.length > 0) {
      const bounds = L.latLngBounds(
        verifiedDisclosedProvinces.map((p) => [p.centroid_latitude, p.centroid_longitude])
      )
      map.fitBounds(bounds, { padding: [56, 56], maxZoom: 9, animate: true })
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
          {/* Leaflet Canvas with gentle light desaturation on tiles only */}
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
                className="pointer-events-auto w-[296px] max-h-full bg-white/98 backdrop-blur-xs rounded-[var(--radius-lg,12px)] border border-slate-200 shadow-lg flex flex-col min-h-0 overflow-hidden"
              >
                {selectedProvinceItem ? (
                  <PublicProvinceDetailContent
                    province={selectedProvinceItem}
                    statsEntry={selectedProvinceStats}
                    supplyPresence={supplyPresenceByCode.get(selectedProvinceItem.code)}
                    buyerCropNames={buyerCropNamesByCode.get(selectedProvinceItem.code)}
                    activeFilterQuery={{
                      category: selectedCategory || undefined,
                      cropId: selectedCropId || undefined,
                      harvestMonth: selectedHarvestMonth || undefined,
                    }}
                    viewMode={viewMode}
                    hasSeasonFilters={hasSeasonFilters}
                    isFilteredProvince={selectedProvinceFilter === selectedProvinceItem.code}
                    loadingStats={loadingStats}
                    error={combinedError}
                    userRole={user?.role}
                    onBackToList={() => setSelectedProvinceCode(null)}
                    onClose={() => {
                      setSelectedProvinceCode(null)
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
              isDesktopPanelOpen ? 'left-3 lg:left-[320px]' : 'left-3 lg:left-[144px]'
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
                isDesktopPanelOpen ? 'left-3 lg:left-[320px]' : 'left-3 lg:left-[144px]'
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

          {/* Top-Right Map Controls (+, -, Reset Southern Vietnam View) */}
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5 pointer-events-auto">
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
                  buyerCropNames={buyerCropNamesByCode.get(selectedProvinceItem.code)}
                  activeFilterQuery={{
                    category: selectedCategory || undefined,
                    cropId: selectedCropId || undefined,
                    harvestMonth: selectedHarvestMonth || undefined,
                  }}
                  viewMode={viewMode}
                  hasSeasonFilters={hasSeasonFilters}
                  isFilteredProvince={selectedProvinceFilter === selectedProvinceItem.code}
                  loadingStats={loadingStats}
                  error={combinedError}
                  userRole={user?.role}
                  onBackToList={() => setSelectedProvinceCode(null)}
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
