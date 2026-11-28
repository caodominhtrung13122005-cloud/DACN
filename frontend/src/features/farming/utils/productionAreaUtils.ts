import type { AreaUnit, ProductionArea, ProductionAreaStatus } from '../../../types/productionArea'

export const MAX_AREA_HA = 500
export const LARGE_AREA_WARNING_HA = 50
export const SMALL_AREA_WARNING_M2 = 50
export const MAX_AREA_M2 = MAX_AREA_HA * 10_000

export const AREA_UNIT_OPTIONS: Array<{ value: AreaUnit; label: string }> = [
  { value: 'ha', label: 'ha (Hecta)' },
  { value: 'm2', label: 'm² (Mét vuông)' },
]

export const AREA_STATUS_OPTIONS: Array<{ value: ProductionAreaStatus; label: string }> = [
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Tạm ngưng' },
]

export function formatAreaUnitLabel(unit: AreaUnit | string | null | undefined): string {
  if (unit === 'm2') return 'm²'
  return 'ha'
}

export function formatAreaValueDisplay(
  value: string | number | null | undefined,
  unit: AreaUnit | string | null | undefined,
): string {
  const num = Number(value)
  if (!Number.isFinite(num) || value === '' || value === null || value === undefined) {
    return `Chưa rõ ${formatAreaUnitLabel(unit)}`
  }

  const maxFractionDigits = unit === 'm2' ? 0 : 2
  const formatted = num.toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  })
  return `${formatted} ${formatAreaUnitLabel(unit)}`
}

export function formatAreaLocationLabel(area: Pick<ProductionArea, 'commune' | 'commune_code'>): string {
  const communeName = area.commune?.name?.trim()
  const provinceName = area.commune?.parent?.name?.trim()

  if (communeName && provinceName) {
    return `${communeName}, ${provinceName}`
  }
  if (communeName) {
    return communeName
  }
  if (provinceName) {
    return provinceName
  }
  return area.commune_code || 'Chưa cập nhật địa phương'
}

export function formatAreaEquivalentHint(
  rawValue: string,
  unit: AreaUnit,
): string | null {
  const trimmed = rawValue.trim()
  if (!trimmed) return null

  const num = Number(trimmed)
  if (!Number.isFinite(num) || num <= 0) return null

  if (unit === 'ha') {
    const sqMeters = Math.round(num * 10_000)
    return `Quy đổi tương đương: ${sqMeters.toLocaleString('vi-VN')} m² (1 ha = 10.000 m²)`
  }

  if (unit === 'm2') {
    const haValue = num / 10_000
    return `Quy đổi tương đương: ${haValue.toLocaleString('vi-VN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })} ha (10.000 m² = 1 ha)`
  }

  return null
}

export function formatUnitTypoFixDetails(numericValue: number | null): {
  numFormatted: string
  physicalM2Formatted: string
  correctedHaFormatted: string
} | null {
  if (numericValue === null || !Number.isFinite(numericValue) || numericValue <= 0) {
    return null
  }

  return {
    numFormatted: numericValue.toLocaleString('vi-VN', { maximumFractionDigits: 2 }),
    physicalM2Formatted: Math.round(numericValue * 10_000).toLocaleString('vi-VN'),
    correctedHaFormatted: (numericValue / 10_000).toLocaleString('vi-VN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }),
  }
}

export interface AreaAssessment {
  numericValue: number | null
  isValidPositive: boolean
  exceedsMaxLimit: boolean
  canSuggestSwitchToM2: boolean
  requiresConfirmation: boolean
  warningTitle: string | null
  warningMessage: string | null
  blockingError: string | null
}

export function assessAreaInput(rawValue: string, unit: AreaUnit): AreaAssessment {
  const trimmed = rawValue.trim()
  if (!trimmed) {
    return {
      numericValue: null,
      isValidPositive: false,
      exceedsMaxLimit: false,
      canSuggestSwitchToM2: false,
      requiresConfirmation: false,
      warningTitle: null,
      warningMessage: null,
      blockingError: null,
    }
  }

  const num = Number(trimmed)
  if (!Number.isFinite(num) || num <= 0) {
    return {
      numericValue: Number.isFinite(num) ? num : null,
      isValidPositive: false,
      exceedsMaxLimit: false,
      canSuggestSwitchToM2: false,
      requiresConfirmation: false,
      warningTitle: null,
      warningMessage: null,
      blockingError: 'Diện tích phải là số lớn hơn 0.',
    }
  }

  if (unit === 'ha') {
    if (num > MAX_AREA_HA) {
      return {
        numericValue: num,
        isValidPositive: true,
        exceedsMaxLimit: true,
        canSuggestSwitchToM2: true,
        requiresConfirmation: false,
        warningTitle: null,
        warningMessage: null,
        blockingError: `Diện tích theo hecta không vượt quá ${MAX_AREA_HA} ha.`,
      }
    }

    if (num >= LARGE_AREA_WARNING_HA) {
      return {
        numericValue: num,
        isValidPositive: true,
        exceedsMaxLimit: false,
        canSuggestSwitchToM2: false,
        requiresConfirmation: true,
        warningTitle: 'Diện tích khá lớn so với thông thường',
        warningMessage: `Bạn đang nhập ${num.toLocaleString('vi-VN')} ha (khoảng ${(num * 10_000).toLocaleString('vi-VN')} m²). Vui lòng xác nhận nếu đây là diện tích thực tế hoặc kiểm tra lại đơn vị.`,
        blockingError: null,
      }
    }
  }

  if (unit === 'm2') {
    if (num > MAX_AREA_M2) {
      return {
        numericValue: num,
        isValidPositive: true,
        exceedsMaxLimit: true,
        canSuggestSwitchToM2: false,
        requiresConfirmation: false,
        warningTitle: null,
        warningMessage: null,
        blockingError: `Diện tích vượt giới hạn ${MAX_AREA_HA} ha (${MAX_AREA_M2.toLocaleString('vi-VN')} m²). Vui lòng kiểm tra lại số liệu.`,
      }
    }

    if (num < SMALL_AREA_WARNING_M2) {
      return {
        numericValue: num,
        isValidPositive: true,
        exceedsMaxLimit: false,
        canSuggestSwitchToM2: false,
        requiresConfirmation: true,
        warningTitle: 'Diện tích khá nhỏ',
        warningMessage: `Bạn đang nhập ${num.toLocaleString('vi-VN')} m². Nếu bạn định nhập theo hecta hoặc công, hãy chọn lại đơn vị ở bên cạnh hoặc xác nhận số liệu đúng.`,
        blockingError: null,
      }
    }

    const equivalentHa = num / 10_000
    if (equivalentHa >= LARGE_AREA_WARNING_HA) {
      return {
        numericValue: num,
        isValidPositive: true,
        exceedsMaxLimit: false,
        canSuggestSwitchToM2: false,
        requiresConfirmation: true,
        warningTitle: 'Diện tích khá lớn so với thông thường',
        warningMessage: `Diện tích này tương đương khoảng ${equivalentHa.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ha. Vui lòng xác nhận nếu đây là số liệu thực tế.`,
        blockingError: null,
      }
    }
  }

  return {
    numericValue: num,
    isValidPositive: true,
    exceedsMaxLimit: false,
    canSuggestSwitchToM2: false,
    requiresConfirmation: false,
    warningTitle: null,
    warningMessage: null,
    blockingError: null,
  }
}

export function isLegacyAreaOverLimit(
  value: string | number | null | undefined,
  unit: AreaUnit | string | null | undefined,
): boolean {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return false
  if (unit === 'ha') return num > MAX_AREA_HA
  if (unit === 'm2') return num > MAX_AREA_M2
  return false
}
