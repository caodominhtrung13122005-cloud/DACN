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
  '91': { cameraLat: 10.3864, cameraLng: 105.4352, minLat: 9.35, maxLat: 11.0, minLng: 103.8, maxLng: 105.6 },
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
>

/**
 * Resolves a viewport camera center for panning the Leaflet picker when a verified commune centroid
 * is unavailable. Strictly read-only camera target; never writes coordinates into form fields.
 */
export function resolveProvinceCameraTarget(
  provinceCode: string,
  commune?: CommuneGeoShape | null,
  provinceName?: string | null
): { lat?: number | null; lng?: number | null; name?: string } | undefined {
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
    }
  }

  const ref = PROVINCE_REFERENCE_GEO[provinceCode]
  if (ref) {
    return {
      lat: ref.cameraLat,
      lng: ref.cameraLng,
      name: provinceName || commune?.name || undefined,
    }
  }

  return commune ? { lat: null, lng: null, name: commune.name } : undefined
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
