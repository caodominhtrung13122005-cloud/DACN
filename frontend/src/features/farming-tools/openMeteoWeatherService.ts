import type { AdministrativeUnit } from '../../types/auth.ts'
import {
  CANONICAL_SOUTHERN_PROVINCE_NAMES,
  PROVINCE_REFERENCE_GEO,
  normalizeVietnameseSearchText,
} from '../farming/utils/southernVietnamGeo.ts'

export interface CanonicalSouthernProvince {
  code: string
  name: string
  shortName: string
  latitude: number
  longitude: number
  /** Former provincial/city names used ONLY for search matching and legacy localStorage migration. */
  historicalAliases: ReadonlyArray<string>
  historicalHint: string
}

/**
 * Official 8 Southern Vietnam provincial units after 2-tier administrative restructuring
 * (aligned with `SOUTHERN_PROVINCE_CODES`, `CANONICAL_SOUTHERN_PROVINCE_NAMES`, and `PROVINCE_REFERENCE_GEO`).
 */
export const CANONICAL_SOUTHERN_PROVINCES: ReadonlyArray<CanonicalSouthernProvince> = [
  {
    code: '79',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['79'],
    shortName: 'TP. Hồ Chí Minh',
    latitude: PROVINCE_REFERENCE_GEO['79'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['79'].cameraLng,
    historicalAliases: ['tp hcm', 'hcm', 'sai gon', 'binh duong', 'ba ria vung tau', 'ba ria', 'vung tau', 'con dao', 'thu dau mot'],
    historicalHint: 'Gồm khu vực Bình Dương, Bà Rịa - Vũng Tàu trước sáp nhập',
  },
  {
    code: '75',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['75'],
    shortName: 'TP. Đồng Nai',
    latitude: PROVINCE_REFERENCE_GEO['75'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['75'].cameraLng,
    historicalAliases: ['dong nai', 'binh phuoc', 'bien hoa', 'dong xoai', 'long khanh'],
    historicalHint: 'Gồm khu vực Bình Phước trước sáp nhập',
  },
  {
    code: '80',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['80'],
    shortName: 'Tây Ninh',
    latitude: PROVINCE_REFERENCE_GEO['80'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['80'].cameraLng,
    historicalAliases: ['tay ninh', 'long an', 'tan an', 'ben luc', 'duc hoa', 'chau thanh long an'],
    historicalHint: 'Gồm khu vực Long An trước sáp nhập',
  },
  {
    code: '82',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['82'],
    shortName: 'Đồng Tháp',
    latitude: PROVINCE_REFERENCE_GEO['82'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['82'].cameraLng,
    historicalAliases: ['dong thap', 'tien giang', 'my tho', 'cai lay', 'cai be', 'cao lanh', 'sa dec', 'go cong'],
    historicalHint: 'Gồm khu vực Tiền Giang trước sáp nhập',
  },
  {
    code: '86',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['86'],
    shortName: 'Vĩnh Long',
    latitude: PROVINCE_REFERENCE_GEO['86'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['86'].cameraLng,
    historicalAliases: ['vinh long', 'ben tre', 'tra vinh', 'cho lach', 'mo cay', 'chau thanh ben tre', 'binh minh'],
    historicalHint: 'Gồm khu vực Bến Tre, Trà Vinh trước sáp nhập',
  },
  {
    code: '92',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['92'],
    shortName: 'Cần Thơ',
    latitude: PROVINCE_REFERENCE_GEO['92'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['92'].cameraLng,
    historicalAliases: ['can tho', 'hau giang', 'soc trang', 'vi thanh', 'nga bay', 'phong dien', 'ke sach'],
    historicalHint: 'Gồm khu vực Hậu Giang, Sóc Trăng trước sáp nhập',
  },
  {
    code: '91',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['91'],
    shortName: 'An Giang',
    latitude: PROVINCE_REFERENCE_GEO['91'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['91'].cameraLng,
    historicalAliases: ['an giang', 'kien giang', 'rach gia', 'long xuyen', 'chau doc', 'phu quoc', 'ha tien', 'tho chau'],
    historicalHint: 'Gồm khu vực Kiên Giang trước sáp nhập',
  },
  {
    code: '96',
    name: CANONICAL_SOUTHERN_PROVINCE_NAMES['96'],
    shortName: 'Cà Mau',
    latitude: PROVINCE_REFERENCE_GEO['96'].cameraLat,
    longitude: PROVINCE_REFERENCE_GEO['96'].cameraLng,
    historicalAliases: ['ca mau', 'bac lieu', 'gia rai', 'nam can', 'u minh'],
    historicalHint: 'Gồm khu vực Bạc Liêu trước sáp nhập',
  },
]

export const DEFAULT_PROVINCE_CODE = '86' // Tỉnh Vĩnh Long (trung tâm ĐBSCL)
export const WEATHER_LOCATION_STORAGE_KEY = 'mekagreen_farming_tools_location_v2'
export const LEGACY_WEATHER_LOCATION_KEYS = [
  'mekagreen_weather_region',
  'mekagreen_selected_province',
  'mekagreen_farming_tools_region',
] as const
export const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes
const WEATHER_STORAGE_PREFIX = 'mekagreen_open_meteo_v2:'
const WEATHER_TIMEOUT_MS = 8500

export interface SelectedWeatherLocation {
  mode: 'admin' | 'gps'
  provinceCode: string
  provinceName: string
  communeCode: string | null
  communeName: string | null
  displayLabel: string
  latitude: number
  longitude: number
}

export type WeatherIconKind =
  | 'sun'
  | 'moon'
  | 'partly-cloudy'
  | 'partly-cloudy-night'
  | 'cloud'
  | 'rain'
  | 'rain-night'
  | 'storm'
  | 'fog'

export interface HourlyForecastSlot {
  label: string
  timeIso: string
  isDay: boolean
  temperatureC: number | null
  precipitationProbability: number | null
  weatherCode: number
  conditionLabel: string
  iconKind: WeatherIconKind
}

export interface DailyForecastItem {
  dateIso: string
  weatherCode: number
  conditionLabel: string
  iconKind: WeatherIconKind
  tempMinC: number | null
  tempMaxC: number | null
  precipitationProbabilityMax: number | null
  precipitationSumMm: number | null
  windSpeedMaxKmh: number | null
  sunriseIso: string | null
  sunsetIso: string | null
}

export interface WeatherForecastData {
  coordinateKey: string
  locationLabel: string
  latitude: number
  longitude: number
  current: {
    temperatureC: number | null
    humidityPercent: number | null
    precipitationProbabilityPercent: number | null
    windSpeedKmh: number | null
    tempMinTodayC: number | null
    tempMaxTodayC: number | null
    isDay: boolean
    weatherCode: number
    conditionLabel: string
    iconKind: WeatherIconKind
    observedTimeIso: string | null
  }
  hourlySlots: HourlyForecastSlot[]
  daily: DailyForecastItem[]
  fetchedAtIso: string
  sourceName: string
  sourceUrl: string
}

interface CacheEntry {
  expiresAtMs: number
  data: WeatherForecastData
}

const memoryCache = new Map<string, CacheEntry>()

/**
 * Legacy pre-merger province codes & slugs mapped strictly to the 8 current Southern units.
 */
const LEGACY_TO_CANONICAL_CODE: Record<string, string> = {
  // Old 2-digit GSO codes
  '70': '75', // Bình Phước -> TP. Đồng Nai
  '72': '80', // Tây Ninh cũ -> Tây Ninh
  '74': '79', // Bình Dương -> TP. Hồ Chí Minh
  '75': '75',
  '77': '79', // Bà Rịa - Vũng Tàu -> TP. Hồ Chí Minh
  '79': '79',
  '80': '80', // Long An -> Tây Ninh
  '82': '82', // Tiền Giang -> Đồng Tháp
  '83': '86', // Bến Tre -> Vĩnh Long
  '84': '86', // Trà Vinh -> Vĩnh Long
  '86': '86',
  '87': '82', // Đồng Tháp cũ -> Đồng Tháp
  '89': '91', // An Giang cũ -> An Giang
  '91': '91', // Kiên Giang -> An Giang
  '92': '92',
  '93': '92', // Hậu Giang -> Cần Thơ
  '94': '92', // Sóc Trăng -> Cần Thơ
  '95': '96', // Bạc Liêu -> Cà Mau
  '96': '96',
  // Legacy slug IDs
  'ben-tre': '86',
  'tra-vinh': '86',
  'vinh-long': '86',
  'tien-giang': '82',
  'dong-thap': '82',
  'long-an': '80',
  'tay-ninh': '80',
  'hau-giang': '92',
  'soc-trang': '92',
  'can-tho': '92',
  'kien-giang': '91',
  'an-giang': '91',
  'bac-lieu': '96',
  'ca-mau': '96',
  'binh-phuoc': '75',
  'dong-nai': '75',
  'binh-duong': '79',
  'ba-ria-vung-tau': '79',
  'tp-hcm': '79',
  'ho-chi-minh': '79',
}

export function findCanonicalProvinceByCode(code: string | null | undefined): CanonicalSouthernProvince {
  const trimmed = typeof code === 'string' ? code.trim() : ''
  const canonicalCode = LEGACY_TO_CANONICAL_CODE[trimmed] ?? trimmed
  return (
    CANONICAL_SOUTHERN_PROVINCES.find((p) => p.code === canonicalCode) ??
    CANONICAL_SOUTHERN_PROVINCES.find((p) => p.code === DEFAULT_PROVINCE_CODE)!
  )
}

/**
 * Resolves any legacy province name/slug/code (e.g. "Bến Tre", "tien-giang", "83", "Long An")
 * to its current canonical post-2025 Southern Vietnam province, or null if unrecognized.
 */
export function resolveCanonicalProvinceFromLegacyInput(
  raw: string | null | undefined
): CanonicalSouthernProvince | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const directCode = LEGACY_TO_CANONICAL_CODE[trimmed] ?? LEGACY_TO_CANONICAL_CODE[trimmed.toLowerCase()]
  if (directCode) {
    return CANONICAL_SOUTHERN_PROVINCES.find((p) => p.code === directCode) ?? null
  }

  const norm = normalizeVietnameseSearchText(trimmed).replace(/[-_]+/g, ' ').trim()
  if (!norm) return null

  for (const prov of CANONICAL_SOUTHERN_PROVINCES) {
    if (
      normalizeVietnameseSearchText(prov.name) === norm ||
      normalizeVietnameseSearchText(prov.shortName) === norm
    ) {
      return prov
    }
    if (prov.historicalAliases.some((alias) => norm === alias || norm.includes(alias))) {
      return prov
    }
  }

  return null
}

/**
 * Accent-insensitive search across the 8 canonical Southern provinces using both current names
 * and former pre-merger provincial/district keywords (e.g. "ben tre" -> Vĩnh Long, "tien giang" -> Đồng Tháp).
 */
export function searchCanonicalProvinces(query: string): CanonicalSouthernProvince[] {
  const norm = normalizeVietnameseSearchText(query)
  if (!norm) return [...CANONICAL_SOUTHERN_PROVINCES]

  return CANONICAL_SOUTHERN_PROVINCES.filter((prov) => {
    const haystack = normalizeVietnameseSearchText(
      `${prov.name} ${prov.shortName} ${prov.historicalAliases.join(' ')} ${prov.historicalHint}`
    )
    return haystack.includes(norm)
  })
}

export function buildSelectedLocationFromProvince(
  provinceCode: string,
  commune?: Pick<
    AdministrativeUnit,
    'code' | 'name' | 'centroid_latitude' | 'centroid_longitude'
  > | null
): SelectedWeatherLocation {
  const prov = findCanonicalProvinceByCode(provinceCode)
  const hasCommuneCoords =
    commune !== null &&
    commune !== undefined &&
    typeof commune.centroid_latitude === 'number' &&
    Number.isFinite(commune.centroid_latitude) &&
    typeof commune.centroid_longitude === 'number' &&
    Number.isFinite(commune.centroid_longitude)

  const latitude = hasCommuneCoords ? commune!.centroid_latitude! : prov.latitude
  const longitude = hasCommuneCoords ? commune!.centroid_longitude! : prov.longitude
  const displayLabel = commune?.name ? `${commune.name}, ${prov.shortName}` : prov.shortName

  return {
    mode: 'admin',
    provinceCode: prov.code,
    provinceName: prov.shortName,
    communeCode: commune?.code ?? null,
    communeName: commune?.name ?? null,
    displayLabel,
    latitude,
    longitude,
  }
}

export function buildCoordinateCacheKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)},${longitude.toFixed(4)}`
}

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

/**
 * Loads saved weather location from localStorage and automatically migrates any pre-merger
 * province ID/code/name (e.g., Bến Tre -> Vĩnh Long, Tiền Giang -> Đồng Tháp) with canonical coordinates.
 */
export function readPersistedWeatherLocation(storage?: StorageLike | null): SelectedWeatherLocation {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null)
  const fallback = buildSelectedLocationFromProvince(DEFAULT_PROVINCE_CODE)
  if (!store) return fallback

  try {
    const rawV2 = store.getItem(WEATHER_LOCATION_STORAGE_KEY)
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<SelectedWeatherLocation>
      if (
        parsed.mode === 'gps' &&
        typeof parsed.latitude === 'number' &&
        Number.isFinite(parsed.latitude) &&
        typeof parsed.longitude === 'number' &&
        Number.isFinite(parsed.longitude)
      ) {
        return {
          mode: 'gps',
          provinceCode: parsed.provinceCode || DEFAULT_PROVINCE_CODE,
          provinceName: parsed.provinceName || 'Vị trí hiện tại',
          communeCode: null,
          communeName: null,
          displayLabel: parsed.displayLabel || 'Vị trí hiện tại',
          latitude: parsed.latitude,
          longitude: parsed.longitude,
        }
      }

      const resolvedProv =
        resolveCanonicalProvinceFromLegacyInput(parsed.provinceCode) ??
        resolveCanonicalProvinceFromLegacyInput(parsed.provinceName) ??
        resolveCanonicalProvinceFromLegacyInput(parsed.displayLabel)

      if (resolvedProv) {
        const hasValidCommune = Boolean(parsed.communeCode && parsed.communeName)
        const lat =
          hasValidCommune &&
          typeof parsed.latitude === 'number' &&
          Number.isFinite(parsed.latitude)
            ? parsed.latitude
            : resolvedProv.latitude
        const lng =
          hasValidCommune &&
          typeof parsed.longitude === 'number' &&
          Number.isFinite(parsed.longitude)
            ? parsed.longitude
            : resolvedProv.longitude

        return {
          mode: 'admin',
          provinceCode: resolvedProv.code,
          provinceName: resolvedProv.shortName,
          communeCode: hasValidCommune ? (parsed.communeCode ?? null) : null,
          communeName: hasValidCommune ? (parsed.communeName ?? null) : null,
          displayLabel: hasValidCommune
            ? `${parsed.communeName}, ${resolvedProv.shortName}`
            : resolvedProv.shortName,
          latitude: lat,
          longitude: lng,
        }
      }
    }

    // Check legacy keys for transparent migration
    for (const legacyKey of LEGACY_WEATHER_LOCATION_KEYS) {
      const legacyVal = store.getItem(legacyKey)
      if (!legacyVal) continue
      const migrated = resolveCanonicalProvinceFromLegacyInput(legacyVal)
      if (migrated) {
        const nextLoc = buildSelectedLocationFromProvince(migrated.code)
        writePersistedWeatherLocation(nextLoc, store)
        store.removeItem?.(legacyKey)
        return nextLoc
      }
    }
  } catch {
    // Ignore malformed JSON or blocked storage
  }

  return fallback
}

export function writePersistedWeatherLocation(
  location: SelectedWeatherLocation,
  storage?: StorageLike | null
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null)
  if (!store) return
  try {
    store.setItem(WEATHER_LOCATION_STORAGE_KEY, JSON.stringify(location))
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export interface DailySunWindow {
  dateIso: string
  sunriseIso: string | null
  sunsetIso: string | null
}

/**
 * Resolves exact day/night status for a specific local timestamp (including slots crossing 00:00).
 * Priority: (1) Open-Meteo explicit `is_day` (1/0) -> (2) matching date `sunrise`/`sunset` -> (3) local 06:00-18:00 fallback.
 */
export function resolveIsDayForTimestamp(
  timeIso: string | null | undefined,
  explicitIsDay: unknown,
  dailySunWindows: ReadonlyArray<DailySunWindow> = []
): boolean {
  if (explicitIsDay === 1 || explicitIsDay === true) return true
  if (explicitIsDay === 0 || explicitIsDay === false) return false

  if (typeof timeIso === 'string' && timeIso.length >= 16) {
    const dateKey = timeIso.slice(0, 10)
    const sunWindow = dailySunWindows.find((w) => w.dateIso === dateKey)
    if (sunWindow?.sunriseIso && sunWindow?.sunsetIso) {
      return timeIso >= sunWindow.sunriseIso && timeIso < sunWindow.sunsetIso
    }
    const hour = Number(timeIso.slice(11, 13))
    if (Number.isFinite(hour)) {
      return hour >= 6 && hour < 18
    }
  }

  return true
}

export function describeWmoWeatherCode(
  code: number,
  isDay = true
): {
  label: string
  iconKind: WeatherIconKind
} {
  if (code === 0) {
    return isDay
      ? { label: 'Trời nắng quang', iconKind: 'sun' }
      : { label: 'Trời quang về đêm', iconKind: 'moon' }
  }
  if (code === 1 || code === 2) {
    return isDay
      ? { label: 'Ít mây, có nắng', iconKind: 'partly-cloudy' }
      : { label: 'Ít mây về đêm', iconKind: 'partly-cloudy-night' }
  }
  if (code === 3) return { label: 'Nhiều mây', iconKind: 'cloud' }
  if (code === 45 || code === 48) return { label: 'Có sương mù nhẹ', iconKind: 'fog' }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: 'Có mưa rào', iconKind: isDay ? 'rain' : 'rain-night' }
  }
  if (code >= 95 && code <= 99) return { label: 'Có dông sét', iconKind: 'storm' }
  return isDay
    ? { label: 'Mây thay đổi', iconKind: 'partly-cloudy' }
    : { label: 'Mây thay đổi về đêm', iconKind: 'partly-cloudy-night' }
}

function toFiniteOrNull(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value
}

function extractHourlySlots(
  hourly: Record<string, unknown> | undefined,
  observedTimeIso: string | null,
  dailySunWindows: ReadonlyArray<DailySunWindow>,
  currentSnapshot: {
    temperatureC: number | null
    precipitationProbabilityPercent: number | null
    isDay: boolean
    weatherCode: number
    conditionLabel: string
    iconKind: WeatherIconKind
  }
): HourlyForecastSlot[] {
  const slots: HourlyForecastSlot[] = [
    {
      label: 'Bây giờ',
      timeIso: observedTimeIso || '',
      isDay: currentSnapshot.isDay,
      temperatureC: currentSnapshot.temperatureC,
      precipitationProbability: currentSnapshot.precipitationProbabilityPercent,
      weatherCode: currentSnapshot.weatherCode,
      conditionLabel: currentSnapshot.conditionLabel,
      iconKind: currentSnapshot.iconKind,
    },
  ]

  if (!hourly || typeof hourly !== 'object') return slots
  const times = Array.isArray(hourly.time) ? (hourly.time as unknown[]) : []
  const temps = Array.isArray(hourly.temperature_2m) ? (hourly.temperature_2m as unknown[]) : []
  const codes = Array.isArray(hourly.weather_code) ? (hourly.weather_code as unknown[]) : []
  const probs = Array.isArray(hourly.precipitation_probability)
    ? (hourly.precipitation_probability as unknown[])
    : []
  const isDays = Array.isArray(hourly.is_day) ? (hourly.is_day as unknown[]) : []

  if (times.length === 0) return slots

  // Align base index to observed hour prefix (e.g. "2026-12-16T13")
  let baseIdx = 0
  if (observedTimeIso && observedTimeIso.length >= 13) {
    const hourPrefix = observedTimeIso.slice(0, 13)
    const foundIdx = times.findIndex((t) => typeof t === 'string' && t.startsWith(hourPrefix))
    if (foundIdx >= 0) baseIdx = foundIdx
  }

  for (const offsetHours of [3, 6, 9, 12]) {
    const idx = baseIdx + offsetHours
    if (idx >= times.length) break
    const timeIso = typeof times[idx] === 'string' ? (times[idx] as string) : ''
    const code =
      typeof codes[idx] === 'number' && Number.isFinite(codes[idx]) ? (codes[idx] as number) : 2
    const slotIsDay = resolveIsDayForTimestamp(timeIso, isDays[idx], dailySunWindows)
    const desc = describeWmoWeatherCode(code, slotIsDay)
    slots.push({
      label: `+${offsetHours}h`,
      timeIso,
      isDay: slotIsDay,
      temperatureC: toFiniteOrNull(temps[idx]),
      precipitationProbability: toFiniteOrNull(probs[idx]),
      weatherCode: code,
      conditionLabel: desc.label,
      iconKind: desc.iconKind,
    })
  }

  return slots
}

export function normalizeOpenMeteoResponse(
  raw: unknown,
  location: Pick<SelectedWeatherLocation, 'displayLabel' | 'latitude' | 'longitude'>,
  nowIso: string = new Date().toISOString()
): WeatherForecastData | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  const current = record.current as Record<string, unknown> | undefined
  const hourly = record.hourly as Record<string, unknown> | undefined
  const daily = record.daily as Record<string, unknown> | undefined

  if (!current || typeof current !== 'object') return null

  const dates = Array.isArray(daily?.time) ? (daily.time as unknown[]) : []
  const codes = Array.isArray(daily?.weather_code) ? (daily.weather_code as unknown[]) : []
  const maxTemps = Array.isArray(daily?.temperature_2m_max)
    ? (daily.temperature_2m_max as unknown[])
    : []
  const minTemps = Array.isArray(daily?.temperature_2m_min)
    ? (daily.temperature_2m_min as unknown[])
    : []
  const rainProbs = Array.isArray(daily?.precipitation_probability_max)
    ? (daily.precipitation_probability_max as unknown[])
    : []
  const rainSums = Array.isArray(daily?.precipitation_sum)
    ? (daily.precipitation_sum as unknown[])
    : []
  const maxWinds = Array.isArray(daily?.wind_speed_10m_max)
    ? (daily.wind_speed_10m_max as unknown[])
    : []
  const sunrises = Array.isArray(daily?.sunrise) ? (daily.sunrise as unknown[]) : []
  const sunsets = Array.isArray(daily?.sunset) ? (daily.sunset as unknown[]) : []

  const dailyItems: DailyForecastItem[] = []
  const dailySunWindows: DailySunWindow[] = []
  for (let i = 0; i < Math.min(dates.length, 7); i++) {
    const dateIso = typeof dates[i] === 'string' ? (dates[i] as string) : ''
    if (!dateIso) continue
    const code =
      typeof codes[i] === 'number' && Number.isFinite(codes[i]) ? (codes[i] as number) : 2
    const desc = describeWmoWeatherCode(code, true)
    const sunriseIso = typeof sunrises[i] === 'string' ? (sunrises[i] as string) : null
    const sunsetIso = typeof sunsets[i] === 'string' ? (sunsets[i] as string) : null
    dailySunWindows.push({ dateIso, sunriseIso, sunsetIso })
    dailyItems.push({
      dateIso,
      weatherCode: code,
      conditionLabel: desc.label,
      iconKind: desc.iconKind,
      tempMinC: toFiniteOrNull(minTemps[i]),
      tempMaxC: toFiniteOrNull(maxTemps[i]),
      precipitationProbabilityMax: toFiniteOrNull(rainProbs[i]),
      precipitationSumMm: toFiniteOrNull(rainSums[i]),
      windSpeedMaxKmh: toFiniteOrNull(maxWinds[i]),
      sunriseIso,
      sunsetIso,
    })
  }

  const observedTimeIso = typeof current.time === 'string' ? current.time : null
  const currentCode =
    typeof current.weather_code === 'number' && Number.isFinite(current.weather_code)
      ? current.weather_code
      : 2
  const currentIsDay = resolveIsDayForTimestamp(observedTimeIso, current.is_day, dailySunWindows)
  const currentDesc = describeWmoWeatherCode(currentCode, currentIsDay)

  const todayPrecipFallback = dailyItems[0]?.precipitationProbabilityMax ?? null
  const currentTemp = toFiniteOrNull(current.temperature_2m)
  if (currentTemp === null && dailyItems.length === 0) return null

  const currentRainProb = toFiniteOrNull(current.precipitation_probability) ?? todayPrecipFallback

  const hourlySlots = extractHourlySlots(hourly, observedTimeIso, dailySunWindows, {
    temperatureC: currentTemp,
    precipitationProbabilityPercent: currentRainProb,
    isDay: currentIsDay,
    weatherCode: currentCode,
    conditionLabel: currentDesc.label,
    iconKind: currentDesc.iconKind,
  })

  return {
    coordinateKey: buildCoordinateCacheKey(location.latitude, location.longitude),
    locationLabel: location.displayLabel,
    latitude: location.latitude,
    longitude: location.longitude,
    current: {
      temperatureC: currentTemp,
      humidityPercent: toFiniteOrNull(current.relative_humidity_2m),
      precipitationProbabilityPercent: currentRainProb,
      windSpeedKmh: toFiniteOrNull(current.wind_speed_10m),
      tempMinTodayC: dailyItems[0]?.tempMinC ?? null,
      tempMaxTodayC: dailyItems[0]?.tempMaxC ?? null,
      isDay: currentIsDay,
      weatherCode: currentCode,
      conditionLabel: currentDesc.label,
      iconKind: currentDesc.iconKind,
      observedTimeIso,
    },
    hourlySlots,
    daily: dailyItems,
    fetchedAtIso: nowIso,
    sourceName: 'Open-Meteo.com (CC BY 4.0)',
    sourceUrl: 'https://open-meteo.com/',
  }
}

export function readCachedWeatherByCoords(
  latitude: number,
  longitude: number,
  nowMs: number = Date.now(),
  storage?: StorageLike | null
): WeatherForecastData | null {
  const coordKey = buildCoordinateCacheKey(latitude, longitude)
  const mem = memoryCache.get(coordKey)
  if (mem && mem.expiresAtMs > nowMs) return mem.data

  const store = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : null)
  if (!store) return null
  try {
    const raw = store.getItem(`${WEATHER_STORAGE_PREFIX}${coordKey}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CacheEntry
    if (
      parsed &&
      typeof parsed.expiresAtMs === 'number' &&
      parsed.expiresAtMs > nowMs &&
      parsed.data &&
      parsed.data.coordinateKey === coordKey
    ) {
      memoryCache.set(coordKey, parsed)
      return parsed.data
    }
  } catch {
    // Ignore restricted storage
  }
  return null
}

export function writeCachedWeatherByCoords(
  data: WeatherForecastData,
  nowMs: number = Date.now(),
  storage?: StorageLike | null
): void {
  const coordKey = data.coordinateKey
  const entry: CacheEntry = { expiresAtMs: nowMs + WEATHER_CACHE_TTL_MS, data }
  memoryCache.set(coordKey, entry)

  const store = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : null)
  if (!store) return
  try {
    store.setItem(`${WEATHER_STORAGE_PREFIX}${coordKey}`, JSON.stringify(entry))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearWeatherCache(): void {
  memoryCache.clear()
  if (typeof window === 'undefined') return
  try {
    const toRemove: string[] = []
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i)
      if (k && k.startsWith(WEATHER_STORAGE_PREFIX)) toRemove.push(k)
    }
    for (const k of toRemove) window.sessionStorage.removeItem(k)
  } catch {
    // Ignore
  }
}

export function buildOpenMeteoForecastUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    current:
      'temperature_2m,relative_humidity_2m,precipitation_probability,wind_speed_10m,weather_code,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,sunrise,sunset',
    timezone: 'Asia/Ho_Chi_Minh',
    forecast_days: '7',
  })
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

/**
 * Fetches hourly + 7-day forecast for exact coordinates via Open-Meteo (CC BY 4.0).
 * Cache is strictly keyed by coordinates (`lat,lng`), aborts stale requests cleanly,
 * and NEVER fabricates weather numbers on network/API failure.
 */
export async function fetchOpenMeteoForecast(
  location: Pick<SelectedWeatherLocation, 'displayLabel' | 'latitude' | 'longitude'>,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<WeatherForecastData> {
  const nowMs = Date.now()
  if (!options?.forceRefresh) {
    const cached = readCachedWeatherByCoords(location.latitude, location.longitude, nowMs)
    if (cached) {
      return { ...cached, locationLabel: location.displayLabel }
    }
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), WEATHER_TIMEOUT_MS)

  const onExternalAbort = () => controller.abort()
  if (options?.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId)
      throw new Error('ABORTED')
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  try {
    const response = await fetch(buildOpenMeteoForecastUrl(location.latitude, location.longitude), {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`)
    }
    const json = (await response.json()) as unknown
    const normalized = normalizeOpenMeteoResponse(json, location, new Date().toISOString())
    if (!normalized) {
      throw new Error('INVALID_WEATHER_PAYLOAD')
    }
    writeCachedWeatherByCoords(normalized, Date.now())
    return normalized
  } finally {
    clearTimeout(timeoutId)
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort)
    }
  }
}
