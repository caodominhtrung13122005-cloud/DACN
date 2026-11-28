import type {
  PublicMapProvinceEntry,
  PublicMapProvinceOption,
} from '../../../types/publicMap'
import { formatKgValue } from '../../../utils/apiError'
import { normalizeSouthernProvinceDisplayName } from './southernVietnamGeo'

export type PublicMapViewMode = 'supply' | 'farming'

export interface NormalizedProvinceItem {
  code: string
  name: string
  historical_names: string | null
  coordinates_verified: boolean
  centroid_latitude: number | null
  centroid_longitude: number | null
}

export function formatHaValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'Chưa xác định'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  return `${num.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ha`
}

export function formatHarvestMonthLabel(monthStr: string): string {
  const m = monthStr.match(/^(\d{4})-(\d{2})$/)
  if (!m) return monthStr
  return `Tháng ${m[2]}/${m[1]}`
}

export function isProvinceDisclosedForMode(
  entry: PublicMapProvinceEntry | undefined,
  mode: PublicMapViewMode
): boolean {
  if (!entry) return false
  if (mode === 'supply') {
    return entry.published_supply_stats.disclosed
  }
  return entry.season_stats.disclosed || entry.area_stats.disclosed
}

export function getProvinceMetricSummaryForMode(
  entry: PublicMapProvinceEntry | undefined,
  mode: PublicMapViewMode
): string | null {
  if (!entry) return null
  if (mode === 'supply') {
    const s = entry.published_supply_stats
    if (!s.disclosed) return null
    const parts: string[] = []
    if (s.approved_listings_count !== null) {
      parts.push(`${s.approved_listings_count} tin`)
    }
    if (s.published_available_quantity_kg !== null) {
      parts.push(formatKgValue(s.published_available_quantity_kg))
    }
    return parts.length > 0 ? parts.join(' • ') : 'Có số liệu công khai'
  }

  if (entry.season_stats.disclosed) {
    const ss = entry.season_stats
    const parts: string[] = []
    if (ss.active_seasons_count !== null) {
      parts.push(`${ss.active_seasons_count} vụ`)
    }
    if (ss.expected_yield_kg !== null) {
      parts.push(formatKgValue(ss.expected_yield_kg))
    }
    return parts.length > 0 ? parts.join(' • ') : 'Có số liệu mùa vụ'
  }

  if (entry.area_stats.disclosed) {
    const as = entry.area_stats
    const parts: string[] = []
    if (as.production_areas_count !== null) {
      parts.push(`${as.production_areas_count} vùng`)
    }
    if (as.total_planted_area_ha !== null) {
      parts.push(formatHaValue(as.total_planted_area_ha))
    }
    return parts.length > 0 ? parts.join(' • ') : 'Có số liệu vùng trồng'
  }

  return null
}

export function normalizeProvinceCatalog(
  apiProvinces: PublicMapProvinceOption[] | undefined,
  canonicalCodes: readonly string[]
): NormalizedProvinceItem[] {
  const byCode = new Map<string, PublicMapProvinceOption>()
  apiProvinces?.forEach((p) => byCode.set(p.code, p))

  return canonicalCodes.map((code) => {
    const raw = byCode.get(code)
    return {
      code,
      name: normalizeSouthernProvinceDisplayName(code, raw?.name),
      historical_names: raw?.historical_names ?? null,
      coordinates_verified: Boolean(
        raw?.coordinates_verified &&
          raw.centroid_latitude !== null &&
          raw.centroid_longitude !== null
      ),
      centroid_latitude: raw?.centroid_latitude ?? null,
      centroid_longitude: raw?.centroid_longitude ?? null,
    }
  })
}
