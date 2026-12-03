import type { AdministrativeUnit } from '../../../types/auth'
import type { ProductionAreaCommune } from '../../../types/productionArea'

/**
 * Canonical 2-digit administrative codes for the 8 Southern Vietnam provinces/cities
 * per Decision No. 19/2025/QĐ-TTg and Resolution No. 30/2026/QH16 (TP. Đồng Nai).
 */
export const SOUTHERN_PROVINCE_CODES = ['75', '79', '80', '82', '86', '91', '92', '96'] as const

/**
 * Geographic overview bounds for fitting the Southern Vietnam map viewport,
 * including offshore special zones (Thổ Châu, Phú Quốc, Kiên Hải, Côn Đảo) and Mũi Cà Mau.
 * Strictly for overview camera framing (`fitBounds`); never used as exact farm GPS or province markers.
 */
export const SOUTHERN_VN_OVERVIEW_BOUNDS: [[number, number], [number, number]] = [
  [8.42, 103.42],
  [12.38, 107.68],
]

/**
 * Reference mainland camera framing bounds for each of the 8 current Southern Vietnam provincial units.
 * Strictly for interactive map camera navigation (`flyToBounds`) when verified GIS boundaries/centroids
 * are unavailable — NOT official administrative polygons and NEVER used to render markers or boundaries.
 *
 * For provinces with distant offshore special zones (`79` Côn Đảo, `91` Phú Quốc / Thổ Châu),
 * mainland-focused camera bounds are used on province selection so the map zooms close enough to
 * clearly recognize the selected province, while overview mode (`SOUTHERN_VN_OVERVIEW_BOUNDS`) still
 * encompasses all offshore island zones.
 */
export const PROVINCE_CAMERA_BOUNDS: Record<string, [[number, number], [number, number]]> = {
  // 75: Thành phố Đồng Nai (Đồng Nai + Bình Phước)
  '75': [
    [10.55, 106.45],
    [12.3, 107.6],
  ],
  // 79: Thành phố Hồ Chí Minh (mainland TP.HCM + Bình Dương + BR-VT; offshore Côn Đảo kept in overview bounds)
  '79': [
    [10.32, 106.35],
    [11.5, 107.55],
  ],
  // 80: Tỉnh Tây Ninh (Tây Ninh + Long An)
  '80': [
    [10.38, 105.5],
    [11.78, 106.75],
  ],
  // 82: Tỉnh Đồng Tháp (Đồng Tháp + Tiền Giang)
  '82': [
    [10.18, 105.18],
    [10.98, 106.78],
  ],
  // 86: Tỉnh Vĩnh Long (Vĩnh Long + Bến Tre + Trà Vinh)
  '86': [
    [9.55, 105.7],
    [10.38, 106.8],
  ],
  // 91: Tỉnh An Giang (mainland An Giang + Kiên Giang coast; offshore Phú Quốc / Thổ Châu kept in overview bounds)
  '91': [
    [9.45, 104.45],
    [10.95, 105.55],
  ],
  // 92: Thành phố Cần Thơ (Cần Thơ + Hậu Giang + Sóc Trăng)
  '92': [
    [9.24, 105.22],
    [10.3, 106.28],
  ],
  // 96: Tỉnh Cà Mau (Cà Mau + Bạc Liêu)
  '96': [
    [8.56, 104.72],
    [9.62, 105.9],
  ],
}

/**
 * Canonical display names for the 8 current Southern Vietnam provincial units
 * (incorporating Resolution No. 30/2026/QH16 establishing Thành phố Đồng Nai effective 30/04/2026).
 */
export const CANONICAL_SOUTHERN_PROVINCE_NAMES: Record<string, string> = {
  '75': 'Thành phố Đồng Nai',
  '79': 'Thành phố Hồ Chí Minh',
  '80': 'Tỉnh Tây Ninh',
  '82': 'Tỉnh Đồng Tháp',
  '86': 'Tỉnh Vĩnh Long',
  '91': 'Tỉnh An Giang',
  '92': 'Thành phố Cần Thơ',
  '96': 'Tỉnh Cà Mau',
}

/**
 * Returns the canonical current display name for a Southern Vietnam provincial unit code,
 * ensuring code `75` always displays as "Thành phố Đồng Nai" even if an older label is returned.
 */
export function normalizeSouthernProvinceDisplayName(
  code: string,
  apiName?: string | null
): string {
  if (code === '75') {
    return CANONICAL_SOUTHERN_PROVINCE_NAMES['75']
  }
  const trimmed = apiName?.trim()
  if (trimmed) return trimmed
  return CANONICAL_SOUTHERN_PROVINCE_NAMES[code] || `Mã tỉnh ${code}`
}

/**
 * Strips Vietnamese diacritics (including đ/Đ) and normalizes whitespace for client-side autocomplete matching.
 */
export function normalizeVietnameseSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export interface ProvinceReferenceGeo {
  cameraLat: number
  cameraLng: number
  minLat: number
  maxLat: number
  minLng: number
  maxLng: number
}

/**
 * Read-only viewport camera centers & reference bounds for the 8 post-2025 Southern Vietnam provinces.
 * Strictly used ONLY for panning the map viewport and showing non-blocking advisory warnings;
 * NEVER assigned as a garden's exact GPS coordinates (Tasks MEKA-GEO-FIX-004 / MEKA-GEO-FIX-006).
 */
export const PROVINCE_REFERENCE_GEO: Record<string, ProvinceReferenceGeo> = {
  '75': { cameraLat: 10.9574, cameraLng: 106.8427, minLat: 10.5, maxLat: 12.35, minLng: 106.4, maxLng: 107.65 },
  '79': { cameraLat: 10.7769, cameraLng: 106.7009, minLat: 8.55, maxLat: 11.55, minLng: 106.3, maxLng: 107.6 },
  '80': { cameraLat: 11.31, cameraLng: 106.0983, minLat: 10.35, maxLat: 11.8, minLng: 105.45, maxLng: 106.8 },
  '82': { cameraLat: 10.4593, cameraLng: 105.6324, minLat: 10.15, maxLat: 11.0, minLng: 105.15, maxLng: 106.82 },
  '86': { cameraLat: 10.2537, cameraLng: 105.9722, minLat: 9.5, maxLat: 10.42, minLng: 105.65, maxLng: 106.85 },
  '91': { cameraLat: 10.3864, cameraLng: 105.4352, minLat: 9.2, maxLat: 11.0, minLng: 103.4, maxLng: 105.6 },
  '92': { cameraLat: 10.0336, cameraLng: 105.7875, minLat: 9.2, maxLat: 10.35, minLng: 105.2, maxLng: 106.3 },
  '96': { cameraLat: 9.1769, cameraLng: 105.1524, minLat: 8.55, maxLat: 9.65, minLng: 104.7, maxLng: 105.95 },
}

export function computeHaversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371.0
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)))
  return Math.round(R * c * 10) / 10
}

type CommuneGeoShape = Pick<
  AdministrativeUnit | ProductionAreaCommune,
  'centroid_latitude' | 'centroid_longitude' | 'name'
> & {
  historical_names?: string | string[] | null
}

export interface MapCameraTarget {
  lat?: number | null
  lng?: number | null
  name?: string
  communeName?: string | null
  provinceName?: string | null
  provinceCode?: string | null
  hasExactCommuneCentroid?: boolean
  historicalNames?: string[]
}

function parseHistoricalNameHints(raw?: string | string[] | null): string[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.map((item) => item.trim()).filter(Boolean)
  }
  return raw
    .split(/[,;/]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2)
}

/**
 * Resolves a viewport camera center for panning the Leaflet picker when a verified commune centroid
 * is unavailable. Strictly read-only camera target; never writes coordinates into form fields.
 */
export function resolveProvinceCameraTarget(
  provinceCode: string,
  commune?: CommuneGeoShape | null,
  provinceName?: string | null
): MapCameraTarget | undefined {
  const resolvedProvinceName =
    provinceName?.trim() || CANONICAL_SOUTHERN_PROVINCE_NAMES[provinceCode] || null
  const historicalNames = parseHistoricalNameHints(commune?.historical_names)

  if (
    commune?.centroid_latitude !== null &&
    commune?.centroid_latitude !== undefined &&
    commune?.centroid_longitude !== null &&
    commune?.centroid_longitude !== undefined
  ) {
    return {
      lat: commune.centroid_latitude,
      lng: commune.centroid_longitude,
      name: commune.name,
      communeName: commune.name,
      provinceName: resolvedProvinceName,
      provinceCode,
      hasExactCommuneCentroid: true,
      historicalNames,
    }
  }

  const ref = PROVINCE_REFERENCE_GEO[provinceCode]
  if (ref) {
    return {
      lat: ref.cameraLat,
      lng: ref.cameraLng,
      name: commune?.name || resolvedProvinceName || undefined,
      communeName: commune?.name ?? null,
      provinceName: resolvedProvinceName,
      provinceCode,
      hasExactCommuneCentroid: false,
      historicalNames,
    }
  }

  return commune
    ? {
        lat: null,
        lng: null,
        name: commune.name,
        communeName: commune.name,
        provinceName: resolvedProvinceName,
        provinceCode,
        hasExactCommuneCentroid: false,
        historicalNames,
      }
    : undefined
}

export interface GeocodedCameraResult {
  lat: number
  lng: number
  zoom: number
}

const COMMUNE_CAMERA_STORAGE_KEY = 'mekagreen_commune_camera_cache_v2'
const LEGACY_COMMUNE_CAMERA_STORAGE_KEY = 'mekagreen_commune_camera_cache_v1'
const COMMUNE_CAMERA_CACHE = new Map<string, GeocodedCameraResult | null>()

const PROVINCE_SHORT_SEARCH_NAMES: Record<string, string> = {
  '75': 'Đồng Nai',
  '79': 'Hồ Chí Minh',
  '80': 'Tây Ninh',
  '82': 'Đồng Tháp',
  '86': 'Vĩnh Long',
  '91': 'An Giang',
  '92': 'Cần Thơ',
  '96': 'Cà Mau',
}

/**
 * Matches either canonical post-2025 province names or their merged pre-2025 legacy names
 * (normalized without diacritics) so geocoder hits can be strictly verified against the
 * selected province and never jump into a neighboring province inside an overlapping bbox.
 */
const PROVINCE_MATCH_PATTERNS: Record<string, RegExp> = {
  '75': /binh\s*phuoc|dong\s*nai/i,
  '79': /binh\s*duong|ba\s*ria|vung\s*tau|ho\s*chi\s*minh|tp\.?\s*hcm/i,
  '80': /long\s*an|tay\s*ninh/i,
  '82': /tien\s*giang|dong\s*thap/i,
  '86': /ben\s*tre|tra\s*vinh|vinh\s*long/i,
  '91': /kien\s*giang|an\s*giang/i,
  '92': /hau\s*giang|soc\s*trang|can\s*tho/i,
  '96': /bac\s*lieu|ca\s*mau/i,
}

const VALID_SETTLEMENT_PLACE_TYPES = new Set([
  'suburb',
  'quarter',
  'neighbourhood',
  'village',
  'town',
  'city',
  'municipality',
  'island',
  'archipelago',
])

function detectProvinceCodeFromText(text?: string | null): string | null {
  if (!text) return null
  const normalized = normalizeVietnameseSearchText(text)
  if (!normalized) return null
  for (const [code, rx] of Object.entries(PROVINCE_MATCH_PATTERNS)) {
    if (rx.test(normalized)) return code
  }
  return null
}

function stripCommunePrefix(name: string): string {
  return name.replace(/^(Phường|Xã|Thị trấn|Đặc khu)\s+/i, '').trim()
}

function scoreCommuneNameMatch(candidateRaw: string | undefined | null, communeName: string): number {
  if (!candidateRaw) return 0
  const cand = normalizeVietnameseSearchText(candidateRaw)
  if (!cand) return 0

  const targetFull = normalizeVietnameseSearchText(communeName)
  const targetStripped = normalizeVietnameseSearchText(stripCommunePrefix(communeName))
  if (!targetFull || !targetStripped) return 0

  if (cand === targetFull) return 60
  if (cand === targetStripped) return 48

  // Allow prefix variation (e.g., "Thị trấn X" / "Phường X" / "Xã X" / "Huyện đảo X" / "Đảo X")
  const candStripped = normalizeVietnameseSearchText(
    candidateRaw.replace(/^(Phường|Xã|Thị trấn|Đặc khu|Thành phố|Thị xã|Huyện|Quận|Đảo)\s+/i, '').trim(),
  )
  if (candStripped && candStripped === targetStripped) return 42

  return 0
}

function computeZoomFromBoundingBox(bbox?: [string, string, string, string] | number[]): number {
  if (!Array.isArray(bbox) || bbox.length < 4) return 14
  const nums = bbox.map(Number)
  if (nums.some((n) => !Number.isFinite(n))) return 14
  // Nominatim: [south, north, west, east]; Photon extent: [minLon, maxLat, maxLon, minLat]
  const latSpan = Math.abs(nums[1] - nums[0])
  const lngSpan = Math.abs(nums[3] - nums[2])
  const maxSpan = Math.max(latSpan, lngSpan)
  if (maxSpan > 0.25) return 12
  if (maxSpan > 0.1) return 13
  return 14
}

function hydrateCommuneCameraCache() {
  if (COMMUNE_CAMERA_CACHE.size > 0 || typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(LEGACY_COMMUNE_CAMERA_STORAGE_KEY)
    const raw = window.localStorage.getItem(COMMUNE_CAMERA_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, GeocodedCameraResult | null>
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        COMMUNE_CAMERA_CACHE.set(k, v)
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

function persistCommuneCameraCache(key: string, value: GeocodedCameraResult | null) {
  COMMUNE_CAMERA_CACHE.set(key, value)
  if (typeof window === 'undefined') return
  try {
    const entries = Array.from(COMMUNE_CAMERA_CACHE.entries()).slice(-200)
    window.localStorage.setItem(COMMUNE_CAMERA_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    // Ignore quota errors
  }
}

function isInsideProvinceBounds(lat: number, lng: number, provinceCode?: string | null): boolean {
  if (!provinceCode) return lat >= 8.2 && lat <= 12.6 && lng >= 103.3 && lng <= 107.8
  const ref = PROVINCE_REFERENCE_GEO[provinceCode]
  if (!ref) return lat >= 8.2 && lat <= 12.6 && lng >= 103.3 && lng <= 107.8
  return lat >= ref.minLat && lat <= ref.maxLat && lng >= ref.minLng && lng <= ref.maxLng
}

function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs)
  const onExternalAbort = () => controller.abort()
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true })

  return fetch(url, { ...init, signal: controller.signal }).finally(() => {
    globalThis.clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  })
}

async function queryNominatimCommuneVerified(
  query: string,
  communeName: string,
  provinceCode: string | null | undefined,
  signal?: AbortSignal
): Promise<GeocodedCameraResult | null> {
  const ref = provinceCode ? PROVINCE_REFERENCE_GEO[provinceCode] : null
  const params = new URLSearchParams({
    format: 'json',
    addressdetails: '1',
    limit: '6',
    countrycodes: 'vn',
    q: query,
  })
  if (ref) {
    // Nominatim viewbox order: left(minLng), top(maxLat), right(maxLng), bottom(minLat)
    params.set('viewbox', `${ref.minLng},${ref.maxLat},${ref.maxLng},${ref.minLat}`)
    params.set('bounded', '1')
  }

  let response: Response
  try {
    response = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'vi,en;q=0.8',
        },
      },
      6000,
      signal,
    )
  } catch {
    return null
  }
  if (!response.ok) return null

  const items = (await response.json()) as Array<{
    lat?: string
    lon?: string
    name?: string
    display_name?: string
    class?: string
    type?: string
    boundingbox?: [string, string, string, string]
    address?: {
      state?: string
      city?: string
      province?: string
      county?: string
      suburb?: string
      village?: string
      town?: string
    }
  }>
  if (!Array.isArray(items) || items.length === 0) return null

  let best: { result: GeocodedCameraResult; score: number } | null = null

  for (const item of items) {
    const lat = Number(item.lat)
    const lng = Number(item.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    if (!isInsideProvinceBounds(lat, lng, provinceCode)) continue

    // Strictly verify administrative/settlement class — never jump to random shops, roads, or buildings
    const isAdminBoundary = item.class === 'boundary' && item.type === 'administrative'
    const isSettlement = item.class === 'place' && Boolean(item.type && VALID_SETTLEMENT_PLACE_TYPES.has(item.type))
    const isIslandFeature = item.class === 'natural' && item.type === 'island'
    if (!isAdminBoundary && !isSettlement && !isIslandFeature) continue

    const primaryName = item.name || item.display_name?.split(',')[0]?.trim() || ''
    const nameScore = scoreCommuneNameMatch(primaryName, communeName)
    if (nameScore === 0) continue

    const addrProvText = [
      item.address?.state,
      item.address?.province,
      item.address?.city,
      item.display_name,
    ]
      .filter(Boolean)
      .join(' ')
    const detectedProv = detectProvinceCodeFromText(addrProvText)
    // Hard reject if explicitly belonging to another province
    if (provinceCode && detectedProv && detectedProv !== provinceCode) continue
    // Require positive province match when provinceCode is known
    if (provinceCode && detectedProv !== provinceCode) continue

    let score = nameScore + 60
    if (isAdminBoundary) score += 55
    else if (isSettlement) score += 35
    else score += 20

    const zoom = computeZoomFromBoundingBox(item.boundingbox)
    if (!best || score > best.score) {
      best = { result: { lat, lng, zoom }, score }
    }
  }

  return best?.result ?? null
}

async function queryPhotonCommuneVerified(
  query: string,
  communeName: string,
  provinceCode: string | null | undefined,
  signal?: AbortSignal
): Promise<GeocodedCameraResult | null> {
  const ref = provinceCode ? PROVINCE_REFERENCE_GEO[provinceCode] : null
  const params = new URLSearchParams({
    q: query,
    limit: '8',
  })
  if (ref) {
    // Photon bbox order: minLon,minLat,maxLon,maxLat
    params.set('bbox', `${ref.minLng},${ref.minLat},${ref.maxLng},${ref.maxLat}`)
  }

  let response: Response
  try {
    response = await fetchWithTimeout(
      `https://photon.komoot.io/api/?${params.toString()}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
      5000,
      signal,
    )
  } catch {
    return null
  }
  if (!response.ok) return null

  const payload = (await response.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] }
      properties?: {
        name?: string
        osm_key?: string
        osm_value?: string
        state?: string
        city?: string
        county?: string
        extent?: [number, number, number, number]
      }
    }>
  }
  const features = payload?.features
  if (!Array.isArray(features) || features.length === 0) return null

  let best: { result: GeocodedCameraResult; score: number } | null = null

  for (const feature of features) {
    const coords = feature.geometry?.coordinates
    if (!Array.isArray(coords) || coords.length < 2) continue
    const lng = Number(coords[0])
    const lat = Number(coords[1])
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    if (!isInsideProvinceBounds(lat, lng, provinceCode)) continue

    const props = feature.properties ?? {}
    const isAdminBoundary = props.osm_key === 'boundary' && props.osm_value === 'administrative'
    const isSettlement =
      props.osm_key === 'place' && Boolean(props.osm_value && VALID_SETTLEMENT_PLACE_TYPES.has(props.osm_value))
    if (!isAdminBoundary && !isSettlement) continue

    const nameScore = scoreCommuneNameMatch(props.name, communeName)
    if (nameScore === 0) continue

    const provText = [props.state, props.city].filter(Boolean).join(' ')
    const detectedProv = detectProvinceCodeFromText(provText)
    // Hard reject if explicitly belonging to another province or unconfirmed province
    if (provinceCode && detectedProv !== provinceCode) continue

    let score = nameScore + 60
    if (isAdminBoundary) score += 55
    else score += 35

    let zoom = 14
    if (Array.isArray(props.extent) && props.extent.length >= 4) {
      const [minLon, maxLat, maxLon, minLat] = props.extent
      const maxSpan = Math.max(Math.abs(maxLat - minLat), Math.abs(maxLon - minLon))
      if (maxSpan > 0.25) zoom = 12
      else if (maxSpan > 0.1) zoom = 13
    }

    if (!best || score > best.score) {
      best = { result: { lat, lng, zoom }, score }
    }
  }

  return best?.result ?? null
}

async function raceVerifiedCommuneGeocoders(
  photonQuery: string,
  nominatimQuery: string,
  communeName: string,
  provinceCode: string | null | undefined,
  signal?: AbortSignal
): Promise<GeocodedCameraResult | null> {
  const wrapNonNull = async (p: Promise<GeocodedCameraResult | null>) => {
    const res = await p
    if (!res) throw new Error('empty')
    return res
  }

  try {
    return await Promise.any([
      wrapNonNull(queryPhotonCommuneVerified(photonQuery, communeName, provinceCode, signal)),
      wrapNonNull(queryNominatimCommuneVerified(nominatimQuery, communeName, provinceCode, signal)),
    ])
  } catch {
    return null
  }
}

/**
 * Resolves a read-only camera center for a selected commune when the database does not store
 * commune centroids yet. Races province-verified OSM geocoders (strictly matching administrative
 * boundaries/settlements inside the selected province, never random POIs or neighboring provinces),
 * persists verified hits in localStorage for instant repeat jumps, and never writes farm GPS.
 */
export async function geocodeCommuneCameraTarget(
  target: MapCameraTarget,
  signal?: AbortSignal
): Promise<GeocodedCameraResult | null> {
  const communeName = target.communeName?.trim()
  if (!communeName) return null

  hydrateCommuneCameraCache()

  const cacheKey = `${target.provinceCode || 'vn'}::${normalizeVietnameseSearchText(communeName)}`
  if (COMMUNE_CAMERA_CACHE.has(cacheKey)) {
    return COMMUNE_CAMERA_CACHE.get(cacheKey) ?? null
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null
  }

  const provinceShort =
    (target.provinceCode && PROVINCE_SHORT_SEARCH_NAMES[target.provinceCode]) ||
    target.provinceName?.replace(/^(Thành phố|Tỉnh)\s+/i, '').trim() ||
    ''
  const provinceFull =
    (target.provinceCode && CANONICAL_SOUTHERN_PROVINCE_NAMES[target.provinceCode]) ||
    target.provinceName?.trim() ||
    provinceShort

  const strippedName = stripCommunePrefix(communeName)

  const passes: Array<{ photon: string; nominatim: string }> = [
    {
      photon: provinceShort ? `${communeName}, ${provinceShort}` : communeName,
      nominatim: provinceFull ? `${communeName}, ${provinceFull}, Việt Nam` : `${communeName}, Việt Nam`,
    },
  ]

  // Pass 2 fallback (e.g., "Đặc khu Phú Quốc" -> "Phú Quốc, An Giang")
  if (strippedName && strippedName.toLowerCase() !== communeName.toLowerCase()) {
    passes.push({
      photon: provinceShort ? `${strippedName}, ${provinceShort}` : strippedName,
      nominatim: provinceShort ? `${strippedName}, ${provinceShort}, Việt Nam` : `${strippedName}, Việt Nam`,
    })
  }

  try {
    for (const pass of passes) {
      if (signal?.aborted) return null
      const hit = await raceVerifiedCommuneGeocoders(
        pass.photon,
        pass.nominatim,
        communeName,
        target.provinceCode,
        signal,
      )
      if (hit) {
        persistCommuneCameraCache(cacheKey, hit)
        return hit
      }
    }
    return null
  } catch {
    return null
  }
}

export type ParsedLocationInput =
  | { kind: 'empty' }
  | { kind: 'coords'; lat: number; lng: number; source: 'direct' | 'google_maps_url' }
  | { kind: 'short_google_link'; message: string }
  | { kind: 'invalid_coords'; message: string }
  | { kind: 'place_query'; query: string }

function isValidLatLngPair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

/**
 * Parses direct coordinates (`10.5488, 106.4061`), full Google Maps URLs containing explicit
 * coordinates (`@lat,lng`, `?q=lat,lng`, `ll=lat,lng`, `!3dlat!4dlng`), detects unsupported
 * shortened Google Maps redirect links (`maps.app.goo.gl`, `goo.gl/maps`), or falls back
 * to a landmark text query. Pure Frontend helper; never calls third-party services.
 */
export function parseCoordinatesOrGoogleMapsUrl(rawInput: string): ParsedLocationInput {
  const trimmed = rawInput.trim()
  if (!trimmed) return { kind: 'empty' }

  // 1. Detect shortened Google Maps links (cannot be resolved client-side due to redirect/CORS)
  if (/https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\b/i.test(trimmed)) {
    return {
      kind: 'short_google_link',
      message:
        'Link rút gọn Google Maps (maps.app.goo.gl) không thể tự giải mã trên trình duyệt. Hãy mở link này trên Google Maps, sao chép tọa độ (ví dụ: 10.5488, 106.4061) hoặc sao chép đường dẫn đầy đủ rồi dán lại.',
    }
  }

  // 2. Full Google Maps URL patterns
  if (/google\.[^/]+\/maps/i.test(trimmed) || /maps\.google\./i.test(trimmed)) {
    // Priority: exact pin coords (!3d<lat>!4d<lng>) over viewport center (@<lat>,<lng>)
    const pinMatch = trimmed.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
    const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
    const queryMatch = trimmed.match(/[?&](?:q|ll|destination|center)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
    const hit = pinMatch || queryMatch || atMatch

    if (hit) {
      const lat = Number(hit[1])
      const lng = Number(hit[2])
      if (isValidLatLngPair(lat, lng)) {
        return { kind: 'coords', lat, lng, source: 'google_maps_url' }
      }
      return {
        kind: 'invalid_coords',
        message: 'Tọa độ trong đường dẫn Google Maps nằm ngoài phạm vi hợp lệ (-90..90, -180..180).',
      }
    }

    return {
      kind: 'invalid_coords',
      message:
        'Đường dẫn Google Maps này chưa chứa cặp tọa độ rõ ràng. Hãy nhấn giữ vị trí trên Google Maps để sao chép tọa độ (ví dụ: 10.5488, 106.4061).',
    }
  }

  // 3. Direct coordinate pair: "10.5488, 106.4061" or "10.5488 106.4061" or "10.5488; 106.4061"
  const directMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/)
  if (directMatch) {
    const lat = Number(directMatch[1])
    const lng = Number(directMatch[2])
    if (isValidLatLngPair(lat, lng)) {
      return { kind: 'coords', lat, lng, source: 'direct' }
    }
    return {
      kind: 'invalid_coords',
      message: 'Tọa độ không hợp lệ. Vĩ độ phải từ -90 đến 90 và kinh độ từ -180 đến 180.',
    }
  }

  // Detect URLs that are not Google Maps
  if (/^https?:\/\//i.test(trimmed)) {
    return {
      kind: 'invalid_coords',
      message: 'Đường dẫn này không phải link Google Maps có tọa độ. Hãy dán tọa độ dạng 10.5488, 106.4061 hoặc nhập tên địa điểm gần vườn.',
    }
  }

  return { kind: 'place_query', query: trimmed }
}

export interface LandmarkSearchCandidate {
  id: string
  name: string
  subtitle: string
  lat: number
  lng: number
  withinSelectedProvinceBox: boolean
}

export type LandmarkSearchResponse =
  | { status: 'ok'; results: LandmarkSearchCandidate[] }
  | { status: 'empty'; message: string }
  | { status: 'rate_limited'; message: string }
  | { status: 'timeout'; message: string }
  | { status: 'offline'; message: string }
  | { status: 'error'; message: string }

const LEGACY_TO_CANONICAL_PROVINCE_MAP: Array<[RegExp, string]> = [
  [/bình\s*phước|binh\s*phuoc|đồng\s*nai|dong\s*nai/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['75']],
  [/bình\s*dương|binh\s*duong|bà\s*rịa|ba\s*ria|vũng\s*tàu|vung\s*tau|hồ\s*chí\s*minh|ho\s*chi\s*minh/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['79']],
  [/long\s*an|tây\s*ninh|tay\s*ninh/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['80']],
  [/tiền\s*giang|tien\s*giang|đồng\s*tháp|dong\s*thap/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['82']],
  [/bến\s*tre|ben\s*tre|trà\s*vinh|tra\s*vinh|vĩnh\s*long|vinh\s*long/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['86']],
  [/kiên\s*giang|kien\s*giang|an\s*giang/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['91']],
  [/hậu\s*giang|hau\s*giang|sóc\s*trăng|soc\s*trang|cần\s*thơ|can\s*tho/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['92']],
  [/bạc\s*liêu|bac\s*lieu|cà\s*mau|ca\s*mau/i, CANONICAL_SOUTHERN_PROVINCE_NAMES['96']],
]

function normalizeLegacyProvinceLabel(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null
  const text = raw.trim()
  for (const [pattern, canonical] of LEGACY_TO_CANONICAL_PROVINCE_MAP) {
    if (pattern.test(text)) return canonical
  }
  return text
}

const PHOTON_MIN_INTERVAL_MS = 1200
let lastPhotonLandmarkRequestAt = 0

/**
 * Explicit-submit landmark search via public Photon service (NO autocomplete).
 * Strictly rate-limited, timed out at 6s, and filtered to Southern Vietnam bounds.
 * Note: Bbox filtering is a geographic viewing convenience, never an official administrative boundary check.
 */
export async function searchLandmarkInSouthernVietnam(
  query: string,
  provinceCode?: string | null,
  externalSignal?: AbortSignal
): Promise<LandmarkSearchResponse> {
  const cleanQuery = query.trim()
  if (cleanQuery.length < 2) {
    return {
      status: 'empty',
      message: 'Vui lòng nhập ít nhất 2 ký tự (ví dụ: Chợ Tân An, Cầu Mỹ Thuận) hoặc dán tọa độ.',
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      message:
        'Thiết bị đang ngoại tuyến. Bạn vẫn có thể dán tọa độ trực tiếp (ví dụ: 10.5488, 106.4061) hoặc lưu vùng trồng không cần GPS.',
    }
  }

  const now = Date.now()
  if (now - lastPhotonLandmarkRequestAt < PHOTON_MIN_INTERVAL_MS) {
    return {
      status: 'rate_limited',
      message: 'Vui lòng đợi một chút trước khi tìm kiếm tiếp.',
    }
  }
  lastPhotonLandmarkRequestAt = now

  const ref = provinceCode ? PROVINCE_REFERENCE_GEO[provinceCode] : null
  const bbox = ref
    ? `${ref.minLng},${ref.minLat},${ref.maxLng},${ref.maxLat}`
    : '103.42,8.42,107.68,12.38'

  const params = new URLSearchParams({
    q: cleanQuery,
    bbox,
    limit: '6',
  })

  const timeoutController = new AbortController()
  const timeoutId = globalThis.setTimeout(() => timeoutController.abort(), 6000)

  const handleExternalAbort = () => timeoutController.abort()
  externalSignal?.addEventListener('abort', handleExternalAbort, { once: true })

  try {
    const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: timeoutController.signal,
    })

    if (response.status === 429) {
      return {
        status: 'rate_limited',
        message: 'Dịch vụ tìm địa danh đang bận (giới hạn truy vấn). Vui lòng thử lại sau ít phút hoặc chấm trực tiếp trên ảnh vệ tinh.',
      }
    }

    if (!response.ok) {
      return {
        status: 'error',
        message: 'Không thể kết nối dịch vụ tìm địa danh lúc này. Bạn có thể tự kéo bản đồ vệ tinh để chấm vị trí.',
      }
    }

    const payload = (await response.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] }
        properties?: {
          osm_id?: number
          name?: string
          street?: string
          district?: string
          city?: string
          county?: string
          state?: string
          countrycode?: string
        }
      }>
    }

    const features = Array.isArray(payload?.features) ? payload.features : []
    const candidates: LandmarkSearchCandidate[] = []

    for (let idx = 0; idx < features.length; idx += 1) {
      const f = features[idx]
      const coords = f.geometry?.coordinates
      if (!Array.isArray(coords) || coords.length < 2) continue
      const lng = Number(coords[0])
      const lat = Number(coords[1])
      // Strictly keep inside Southern Vietnam overall bounds
      if (!isInsideProvinceBounds(lat, lng, null)) continue

      const props = f.properties ?? {}
      const name = props.name?.trim() || props.street?.trim() || cleanQuery
      const canonicalState = normalizeLegacyProvinceLabel(props.state)
      const subtitleParts = Array.from(
        new Set(
          [
            props.street && props.street !== name ? props.street : null,
            props.district,
            props.city || props.county,
            canonicalState,
          ].filter((part): part is string => Boolean(part && part.trim())),
        ),
      )

      candidates.push({
        id: `${props.osm_id ?? idx}-${lat.toFixed(5)}-${lng.toFixed(5)}`,
        name,
        subtitle: subtitleParts.join(', ') || 'Nam Bộ, Việt Nam',
        lat,
        lng,
        withinSelectedProvinceBox: isInsideProvinceBounds(lat, lng, provinceCode),
      })
    }

    if (candidates.length === 0) {
      return {
        status: 'empty',
        message:
          'Không tìm thấy địa danh phù hợp trong khu vực. Một số tên ấp hoặc chợ nhỏ có thể chưa có trên dữ liệu bản đồ mở — bạn hãy bật chế độ Vệ tinh để tìm theo đường/kênh và chấm ghim thủ công.',
      }
    }

    return { status: 'ok', results: candidates.slice(0, 4) }
  } catch (err) {
    if (externalSignal?.aborted) {
      return { status: 'empty', message: '' }
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        status: 'timeout',
        message: 'Tìm địa danh mất quá thời gian cho phép. Vui lòng thử lại hoặc chuyển sang chế độ Vệ tinh để tự chấm ghim.',
      }
    }
    return {
      status: 'offline',
      message: 'Không thể kết nối máy chủ tìm địa danh (kiểm tra kết nối mạng). Bạn vẫn có thể dán tọa độ trực tiếp.',
    }
  } finally {
    globalThis.clearTimeout(timeoutId)
    externalSignal?.removeEventListener('abort', handleExternalAbort)
  }
}

/**
 * Evaluates whether exact GPS coordinates appear mismatched against the selected province/commune.
 * Advisory only; never used to block valid coordinates from being saved.
 */
export function evaluateGpsAdministrativeMismatch(params: {
  latitude: string | number | null | undefined
  longitude: string | number | null | undefined
  provinceCode: string
  commune?: CommuneGeoShape | null
}): { isMismatched: boolean; distKm: number | null } {
  const latStr = params.latitude === null || params.latitude === undefined ? '' : String(params.latitude).trim()
  const lngStr = params.longitude === null || params.longitude === undefined ? '' : String(params.longitude).trim()

  if (!latStr || !lngStr) {
    return { isMismatched: false, distKm: null }
  }

  const latNum = Number(latStr)
  const lngNum = Number(lngStr)
  const hasValidGps =
    !isNaN(latNum) &&
    !isNaN(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180

  if (!hasValidGps) {
    return { isMismatched: false, distKm: null }
  }

  const commune = params.commune
  if (
    commune &&
    commune.centroid_latitude !== null &&
    commune.centroid_latitude !== undefined &&
    commune.centroid_longitude !== null &&
    commune.centroid_longitude !== undefined
  ) {
    const distKm = computeHaversineDistanceKm(
      latNum,
      lngNum,
      Number(commune.centroid_latitude),
      Number(commune.centroid_longitude)
    )
    return { isMismatched: distKm > 25, distKm }
  }

  const ref = PROVINCE_REFERENCE_GEO[params.provinceCode]
  if (ref) {
    const outsideBounds =
      latNum < ref.minLat || latNum > ref.maxLat || lngNum < ref.minLng || lngNum > ref.maxLng
    const isDongThapInHcm = params.provinceCode === '82' && latNum >= 10.65 && lngNum >= 106.55
    if (outsideBounds || isDongThapInHcm) {
      return { isMismatched: true, distKm: null }
    }
  }

  return { isMismatched: false, distKm: null }
}
