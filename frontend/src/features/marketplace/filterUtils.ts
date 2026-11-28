import type { HarvestListing } from '../../types/harvestListing'
import type { ListingStatus } from '../../types/status'

export type CropGroupKey = 'EXPORT_FRUIT' | 'CITRUS' | 'OCOP_SPECIALTY'
export type StandardFilterKey = 'MSVT' | 'VIETGAP_GLOBALGAP' | 'GPS_PRIVACY'

export interface CropGroupOption {
  key: CropGroupKey
  label: string
  regionHint: string
  keywords: string[]
}

export interface StandardFilterOption {
  key: StandardFilterKey
  label: string
}

export const CROP_GROUP_OPTIONS: CropGroupOption[] = [
  {
    key: 'EXPORT_FRUIT',
    label: 'Trái cây xuất khẩu (Sầu riêng, Xoài)',
    regionHint: '8 tỉnh',
    keywords: ['sầu riêng', 'xoài'],
  },
  {
    key: 'CITRUS',
    label: 'Cây có múi (Bưởi da xanh, Cam sành)',
    regionHint: 'Vĩnh Long, Đồng Tháp',
    keywords: ['bưởi', 'cam'],
  },
  {
    key: 'OCOP_SPECIALTY',
    label: 'Đặc sản theo chỉ dẫn địa lý OCOP',
    regionHint: 'Hòa Lộc, Chợ Lách',
    keywords: ['hòa lộc', 'chợ lách', 'ocop'],
  },
]

export const STANDARD_FILTER_OPTIONS: StandardFilterOption[] = [
  { key: 'MSVT', label: 'Đã cấp Mã số vùng trồng (MSVT)' },
  { key: 'VIETGAP_GLOBALGAP', label: 'Chứng nhận VietGAP / GlobalGAP' },
  { key: 'GPS_PRIVACY', label: 'Đã bật bảo mật tọa độ GPS nông trại' },
]

export const PROVINCE_FILTER_LABELS: Record<string, string> = {
  '75': 'Thành phố Đồng Nai',
  '79': 'Thành phố Hồ Chí Minh',
  '80': 'Tỉnh Tây Ninh',
  '82': 'Tỉnh Đồng Tháp',
  '86': 'Tỉnh Vĩnh Long',
  '91': 'Tỉnh An Giang',
  '92': 'Thành phố Cần Thơ',
  '96': 'Tỉnh Cà Mau',
}

const LEGACY_PROVINCE_CODE_ALIASES: Record<string, string> = {
  DN: '75',
  HCM: '79',
  TN: '80',
  DT: '82',
  VL: '86',
  AG: '91',
  CT: '92',
  CM: '96',
}

/**
 * Normalizes any province query/value to its canonical 2-digit Southern Vietnam code (QĐ 19/2025/QĐ-TTg).
 * Maps legacy short aliases (e.g. HCM -> 79, DT -> 82) strictly for backward URL compatibility and filters out non-Southern codes.
 */
export function normalizeSouthernProvinceCode(raw: string | null | undefined): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return ''
  if (PROVINCE_FILTER_LABELS[trimmed]) return trimmed
  const upper = trimmed.toUpperCase()
  return LEGACY_PROVINCE_CODE_ALIASES[upper] ?? ''
}

export interface HarvestFilterParams {
  searchKeyword?: string
  selectedProvince?: string
  selectedHarvestWindow?: string
  selectedStatus?: ListingStatus | 'ALL'
  selectedCropGroups?: CropGroupKey[]
  selectedStandards?: StandardFilterKey[]
  sortBy?: 'EARLIEST_HARVEST' | 'QUANTITY_DESC' | 'QUANTITY_ASC'
}

export type MarketplaceActiveChip =
  | { id: 'keyword'; kind: 'keyword'; label: string }
  | { id: 'province'; kind: 'province'; label: string }
  | { id: 'harvest'; kind: 'harvest'; label: string }
  | { id: 'status'; kind: 'status'; label: string }
  | { id: `crop:${CropGroupKey}`; kind: 'cropGroup'; value: CropGroupKey; label: string }
  | { id: `standard:${StandardFilterKey}`; kind: 'standard'; value: StandardFilterKey; label: string }

const NON_ISSUED_MSVT_TOKENS = [
  'khai báo nội bộ',
  'chưa cung cấp',
  'chưa cấp',
  'chưa có',
  'không có',
  'n/a',
]

const NON_CERTIFIED_STANDARD_TOKENS = [
  'nội bộ',
  'theo hướng',
  'chưa chứng nhận',
  'chưa có',
  'không có',
]

/**
 * Checks whether a listing matches a selected crop group option.
 */
export function matchesCropGroupFilter(item: HarvestListing, groupKey: CropGroupKey): boolean {
  const group = CROP_GROUP_OPTIONS.find((opt) => opt.key === groupKey)
  if (!group) return false

  const haystack =
    `${item.cropName} ${item.variety} ${item.category} ${item.locationText} ${item.farmingStandard}`.toLowerCase()
  return group.keywords.some((kw) => haystack.includes(kw))
}

/**
 * Checks whether a listing satisfies a selected farming standard / compliance criterion.
 */
export function matchesStandardFilter(
  item: HarvestListing,
  standardKey: StandardFilterKey
): boolean {
  if (standardKey === 'MSVT') {
    const rawCode = (item.productionUnitCode || '').trim().toLowerCase()
    if (!rawCode || rawCode === '-') return false
    return !NON_ISSUED_MSVT_TOKENS.some((token) => rawCode.includes(token))
  }

  if (standardKey === 'VIETGAP_GLOBALGAP') {
    const rawStandard = (item.farmingStandard || '').trim().toLowerCase()
    if (!rawStandard) return false
    const hasGapKeyword =
      rawStandard.includes('vietgap') ||
      rawStandard.includes('globalgap') ||
      rawStandard.includes('globalg.a.p')
    if (!hasGapKeyword) return false
    return !NON_CERTIFIED_STANDARD_TOKENS.some((token) => rawStandard.includes(token))
  }

  if (standardKey === 'GPS_PRIVACY') {
    if (typeof item.isGpsPrivacyEnabled === 'boolean') {
      return item.isGpsPrivacyEnabled
    }
    return Array.isArray(item.approximateCoordinates) && item.approximateCoordinates.length === 2
  }

  return false
}

/**
 * Builds the canonical list of active filter chips so UI chip badges and activeFiltersCount
 * are always 100% synchronized.
 */
export function buildMarketplaceFilterChips(params: {
  searchKeyword: string
  selectedProvince: string
  selectedHarvestWindow: string
  selectedStatus: ListingStatus | 'ALL'
  selectedCropGroups: CropGroupKey[]
  selectedStandards: StandardFilterKey[]
  statusLabels: Record<ListingStatus, string>
  provinceLabels?: Record<string, string>
}): MarketplaceActiveChip[] {
  const chips: MarketplaceActiveChip[] = []
  const trimmedKeyword = params.searchKeyword.trim()

  if (trimmedKeyword) {
    chips.push({
      id: 'keyword',
      kind: 'keyword',
      label: `Từ khóa: “${trimmedKeyword}”`,
    })
  }

  if (params.selectedProvince) {
    const canonicalProvince = normalizeSouthernProvinceCode(params.selectedProvince)
    const provinceName = canonicalProvince
      ? params.provinceLabels?.[canonicalProvince] ||
        PROVINCE_FILTER_LABELS[canonicalProvince] ||
        canonicalProvince
      : params.selectedProvince
    chips.push({
      id: 'province',
      kind: 'province',
      label: `Tỉnh/Thành: ${provinceName}`,
    })
  }

  if (params.selectedHarvestWindow && params.selectedHarvestWindow !== 'ALL') {
    chips.push({
      id: 'harvest',
      kind: 'harvest',
      label: `Thu hoạch: Trong ${params.selectedHarvestWindow} ngày tới`,
    })
  }

  if (params.selectedStatus !== 'ALL') {
    const statusLabel =
      params.statusLabels[params.selectedStatus] || params.selectedStatus
    chips.push({
      id: 'status',
      kind: 'status',
      label: `Trạng thái: ${statusLabel}`,
    })
  }

  for (const groupKey of params.selectedCropGroups) {
    const groupOption = CROP_GROUP_OPTIONS.find((opt) => opt.key === groupKey)
    if (groupOption) {
      chips.push({
        id: `crop:${groupKey}`,
        kind: 'cropGroup',
        value: groupKey,
        label: groupOption.label,
      })
    }
  }

  for (const stdKey of params.selectedStandards) {
    const stdOption = STANDARD_FILTER_OPTIONS.find((opt) => opt.key === stdKey)
    if (stdOption) {
      chips.push({
        id: `standard:${stdKey}`,
        kind: 'standard',
        value: stdKey,
        label: stdOption.label,
      })
    }
  }

  return chips
}

/**
 * Pure filter and sort function for harvest listings.
 * Enforces BR-031, BR-032 (same result set between list view and map view).
 */
export function filterHarvestListings(
  listings: HarvestListing[],
  params: HarvestFilterParams
): HarvestListing[] {
  const {
    searchKeyword = '',
    selectedProvince = '',
    selectedHarvestWindow = 'ALL',
    selectedStatus = 'ALL',
    selectedCropGroups = [],
    selectedStandards = [],
    sortBy = 'EARLIEST_HARVEST',
  } = params

  return listings
    .filter((item) => {
      // 1. Keyword filter
      if (searchKeyword.trim()) {
        const query = searchKeyword.toLowerCase().trim()
        const matchName = item.cropName.toLowerCase().includes(query)
        const matchVariety = item.variety.toLowerCase().includes(query)
        const matchFarmer = item.farmerName.toLowerCase().includes(query)
        const matchLocation = item.locationText.toLowerCase().includes(query)
        const matchProvince = item.provinceName.toLowerCase().includes(query)
        const matchCode = item.code.toLowerCase().includes(query)
        if (
          !matchName &&
          !matchVariety &&
          !matchFarmer &&
          !matchLocation &&
          !matchProvince &&
          !matchCode
        ) {
          return false
        }
      }

      // 2. Province filter (strictly canonical 2-digit post-2025 codes, normalizing any legacy alias)
      const normalizedSelectedProvince = normalizeSouthernProvinceCode(selectedProvince)
      if (normalizedSelectedProvince) {
        if (normalizeSouthernProvinceCode(item.provinceCode) !== normalizedSelectedProvince) {
          return false
        }
      }

      // 3. Harvest window filter
      if (selectedHarvestWindow && selectedHarvestWindow !== 'ALL') {
        const maxDays = Number(selectedHarvestWindow)
        if (!Number.isNaN(maxDays) && maxDays > 0) {
          if (item.daysUntilHarvest < 0 || item.daysUntilHarvest > maxDays) return false
        }
      }

      // 4. Listing status filter
      if (selectedStatus !== 'ALL' && item.status !== selectedStatus) {
        return false
      }

      // 5. Crop group filter (OR within multi-select category group)
      if (selectedCropGroups.length > 0) {
        const matchesAnyCropGroup = selectedCropGroups.some((groupKey) =>
          matchesCropGroupFilter(item, groupKey)
        )
        if (!matchesAnyCropGroup) return false
      }

      // 6. Standards & compliance filter (AND across selected compliance requirements)
      if (selectedStandards.length > 0) {
        const matchesAllStandards = selectedStandards.every((stdKey) =>
          matchesStandardFilter(item, stdKey)
        )
        if (!matchesAllStandards) return false
      }

      return true
    })
    .sort((a, b) => {
      if (sortBy === 'EARLIEST_HARVEST') {
        return a.daysUntilHarvest - b.daysUntilHarvest
      }
      if (sortBy === 'QUANTITY_DESC') {
        return b.availableQuantityKg - a.availableQuantityKg
      }
      if (sortBy === 'QUANTITY_ASC') {
        return a.availableQuantityKg - b.availableQuantityKg
      }
      return 0
    })
}
