import { CROP_CATEGORIES } from '../../data/farming/categories.ts'
import {
  SOUTHERN_CROP_CATALOG,
  type CropCatalogEntry,
} from '../../data/farming/cropCatalog.ts'
import { matchesSearchQuery } from '../farming/utils/searchUtils.ts'
import type { CropCategoryKey } from '../farming/types/index.ts'
import { CROP_SALINITY_PROFILES } from './salinityThresholds.ts'
import { CROP_SOIL_PH_PROFILES } from './soilPhThresholds.ts'

/**
 * Honest calculation method classification across all 52 Southern crops:
 * - `row_spacing`: Trees, spaced rows, trellis/mound crops (supports Quick & Full Garden Layout).
 * - `rice_kg_ha`: Wet rice (`lua-nuoc`) using kg seed/ha mode.
 * - `area_only`: Dense leafy greens, broadcast/seed-drilled grains & legumes, or aquatic crops
 *   that must NOT be forced into an orchard row/bed formula.
 */
export type CropCalculationMethod = 'row_spacing' | 'rice_kg_ha' | 'area_only'

const CATALOG_TO_PUBLISHED_SLUG: Record<string, string> = {
  buoi: 'buoi-da-xanh',
}

const PUBLISHED_TO_CATALOG_SLUG: Record<string, string> = {
  'buoi-da-xanh': 'buoi',
}

export const DEFAULT_VERIFIED_PUBLISHED_SLUGS: readonly string[] = [
  'xoai',
  'sau-rieng',
  'lua-nuoc',
  'buoi-da-xanh',
  'chom-chom',
  'mit-thai',
  'nhan',
  'thanh-long',
  'dua-xiem',
  'cam-sanh',
]

/**
 * Crops typically sown densely / broadcast by seed weight or grown in aquatic ponds rather than spaced orchard rows.
 * Never forced into orchard row × plant calculations.
 */
const AREA_ONLY_CATALOG_SLUGS = new Set<string>([
  'cao-luong',
  'hat-ke',
  'cai-xanh',
  'rau-muong',
  'hanh-la',
  'coi-lac',
  'dau-phong',
  'dau-xanh',
  'dau-nanh',
  'dau-den',
  'hoa-sung',
])

const SALINITY_VERIFIED_SET = new Set(CROP_SALINITY_PROFILES.map((p) => p.id))
const SOIL_PH_VERIFIED_SET = new Set(CROP_SOIL_PH_PROFILES.map((p) => p.id))

export function resolvePublishedSlug(catalogSlug: string): string {
  return CATALOG_TO_PUBLISHED_SLUG[catalogSlug] ?? catalogSlug
}

export function resolveCatalogSlug(publishedOrCatalogSlug: string): string {
  return PUBLISHED_TO_CATALOG_SLUG[publishedOrCatalogSlug] ?? publishedOrCatalogSlug
}

export function getCropCalculationMethod(catalogSlug: string): CropCalculationMethod {
  const canonical = resolveCatalogSlug(catalogSlug)
  if (canonical === 'lua-nuoc') return 'rice_kg_ha'
  if (AREA_ONLY_CATALOG_SLUGS.has(canonical)) return 'area_only'
  return 'row_spacing'
}

export interface VerifiedPlantingDefaults {
  calculationMethod: CropCalculationMethod
  rowSpacingM: string | null
  plantSpacingM: string | null
  bedWidthM: string | null
  canalWidthM: string | null
  sourceTitle: string
  sourceOrg: string
  note: string
}

/**
 * ONLY quantitative parameters backed directly by verified MySQL `crops.soil_requirements`
 * and `knowledge_sources`. Never fabricates missing numbers.
 */
const VERIFIED_PLANTING_DEFAULTS_BY_PUBLISHED_SLUG: Record<string, VerifiedPlantingDefaults> = {
  'buoi-da-xanh': {
    calculationMethod: 'row_spacing',
    rowSpacingM: '5',
    plantSpacingM: '4',
    bedWidthM: null,
    canalWidthM: null,
    sourceTitle: 'Quy trình kỹ thuật canh tác và quản lý dịch hại tổng hợp trên Bưởi da xanh vùng Nam Bộ',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
    note: 'Khoảng cách trồng gợi ý 4 m × 5 m đến 5 m × 5 m theo nguồn SOFRI; bề rộng liếp và mương tự nhập theo vườn.',
  },
  'dua-xiem': {
    calculationMethod: 'row_spacing',
    rowSpacingM: '6',
    plantSpacingM: '6',
    bedWidthM: null,
    canalWidthM: null,
    sourceTitle: 'Hướng dẫn kỹ thuật canh tác và quản lý dịch hại sinh học trên cây Dừa uống nước vùng ĐBSCL',
    sourceOrg: 'Trung tâm Khuyến nông Quốc gia (NAEC) & Viện SOFRI',
    note: 'Khoảng cách trồng gợi ý 6 m × 6 m đến 7 m × 7 m theo nguồn NAEC & SOFRI; liếp và mương tự nhập theo vườn.',
  },
  xoai: {
    calculationMethod: 'row_spacing',
    rowSpacingM: null,
    plantSpacingM: null,
    bedWidthM: '6',
    canalWidthM: '2',
    sourceTitle: 'Quy trình kỹ thuật thâm canh tổng hợp cây xoài cho các tỉnh Nam bộ (QĐ 115/QĐ-TT-VPPN)',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
    note: 'Gợi ý liếp 5–8 m, mương 1,5–3,0 m theo QĐ 115; khoảng cách hàng và cây tự nhập theo giống xoài tại vườn.',
  },
  'sau-rieng': {
    calculationMethod: 'row_spacing',
    rowSpacingM: null,
    plantSpacingM: null,
    bedWidthM: null,
    canalWidthM: '2',
    sourceTitle: 'Quy trình kỹ thuật thâm canh tổng hợp cây sầu riêng cho các tỉnh Nam Bộ (QĐ 116/QĐ-TT-VPPN)',
    sourceOrg: 'Viện Cây ăn quả miền Nam (SOFRI) & Cục Trồng trọt',
    note: 'Gợi ý mương thoát nước 1,5–3,0 m theo QĐ 116; khoảng cách hàng, cây và bề rộng liếp tự nhập theo giống.',
  },
  'lua-nuoc': {
    calculationMethod: 'rice_kg_ha',
    rowSpacingM: null,
    plantSpacingM: null,
    bedWidthM: null,
    canalWidthM: '0',
    sourceTitle: 'Quy trình sản xuất lúa chất lượng cao và phát thải thấp vùng ĐBSCL (QĐ 145/QĐ-TT-CLT)',
    sourceOrg: 'Cục Trồng trọt & IRRI',
    note: 'Tính theo định mức kg giống/ha (mặc định trừ bờ mương 0%); tự nhập lượng giống phù hợp kỹ thuật sạ.',
  },
}

export function getVerifiedPlantingDefaults(publishedSlug: string): VerifiedPlantingDefaults | null {
  return VERIFIED_PLANTING_DEFAULTS_BY_PUBLISHED_SLUG[publishedSlug] ?? null
}

export interface CropFieldAvailability {
  hasVerifiedSpacing: boolean
  hasVerifiedBedOrCanal: boolean
  hasVerifiedSalinity: boolean
  hasVerifiedSoilPh: boolean
  hasVerifiedSeasonStages: boolean
  summaryText: string
}

export interface UnifiedCropDirectoryItem {
  catalogSlug: string
  publishedSlug: string
  name: string
  categoryKey: CropCategoryKey
  categoryName: string
  aliases: string[]
  hasVerifiedProfile: boolean
  calculationMethod: CropCalculationMethod
  verifiedPlantingDefaults: VerifiedPlantingDefaults | null
  fieldAvailability: CropFieldAvailability
}

const CATEGORY_NAME_MAP: Record<CropCategoryKey, string> = CROP_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.key] = item.name
    return acc
  },
  {} as Record<CropCategoryKey, string>
)

function buildFieldAvailability(
  publishedSlug: string,
  hasVerifiedProfile: boolean,
  calculationMethod: CropCalculationMethod,
  defaults: VerifiedPlantingDefaults | null
): CropFieldAvailability {
  const hasVerifiedSpacing = Boolean(defaults?.rowSpacingM && defaults?.plantSpacingM)
  const hasVerifiedBedOrCanal = Boolean(defaults?.bedWidthM || defaults?.canalWidthM)
  const hasVerifiedSalinity = SALINITY_VERIFIED_SET.has(publishedSlug)
  const hasVerifiedSoilPh = SOIL_PH_VERIFIED_SET.has(publishedSlug)
  const hasVerifiedSeasonStages = hasVerifiedProfile

  if (calculationMethod === 'rice_kg_ha') {
    return {
      hasVerifiedSpacing: false,
      hasVerifiedBedOrCanal: true,
      hasVerifiedSalinity,
      hasVerifiedSoilPh,
      hasVerifiedSeasonStages,
      summaryText: 'Có gợi ý độ mặn & lịch mùa vụ; lượng lúa giống (kg/ha) tự nhập theo kỹ thuật sạ.',
    }
  }

  if (calculationMethod === 'area_only') {
    return {
      hasVerifiedSpacing: false,
      hasVerifiedBedOrCanal: false,
      hasVerifiedSalinity,
      hasVerifiedSoilPh,
      hasVerifiedSeasonStages,
      summaryText: 'Cây gieo hạt/trồng dày — hiện hỗ trợ quy đổi diện tích, chưa có công thức giống riêng.',
    }
  }

  if (hasVerifiedSpacing) {
    return {
      hasVerifiedSpacing: true,
      hasVerifiedBedOrCanal,
      hasVerifiedSalinity,
      hasVerifiedSoilPh,
      hasVerifiedSeasonStages,
      summaryText: 'Có khoảng cách trồng gợi ý từ nguồn; liếp, mương và lối đi tự chỉnh theo vườn.',
    }
  }

  if (hasVerifiedBedOrCanal) {
    return {
      hasVerifiedSpacing: false,
      hasVerifiedBedOrCanal: true,
      hasVerifiedSalinity,
      hasVerifiedSoilPh,
      hasVerifiedSeasonStages,
      summaryText: 'Có gợi ý liếp/mương từ nguồn; khoảng cách hàng và cây tự nhập theo thực tế vườn.',
    }
  }

  if (hasVerifiedProfile) {
    return {
      hasVerifiedSpacing: false,
      hasVerifiedBedOrCanal: false,
      hasVerifiedSalinity,
      hasVerifiedSoilPh,
      hasVerifiedSeasonStages,
      summaryText: 'Có dữ liệu đất/nước hoặc mùa vụ; khoảng cách trồng tự nhập theo giống tại vườn.',
    }
  }

  return {
    hasVerifiedSpacing: false,
    hasVerifiedBedOrCanal: false,
    hasVerifiedSalinity: false,
    hasVerifiedSoilPh: false,
    hasVerifiedSeasonStages: false,
    summaryText: 'Chưa có thông số gợi ý — bạn tự nhập khoảng cách hàng và cây theo thực tế vườn.',
  }
}

/**
 * Build the unified 52-crop list directly from `SOUTHERN_CROP_CATALOG`
 * with per-field data availability and honest calculation methods.
 */
export function buildUnifiedCropDirectory(
  livePublishedSlugs?: ReadonlyArray<string>
): UnifiedCropDirectoryItem[] {
  const verifiedSet = new Set(
    livePublishedSlugs && livePublishedSlugs.length > 0
      ? livePublishedSlugs
      : DEFAULT_VERIFIED_PUBLISHED_SLUGS
  )

  return SOUTHERN_CROP_CATALOG.map((entry: CropCatalogEntry) => {
    const publishedSlug = resolvePublishedSlug(entry.slug)
    const hasVerifiedProfile = verifiedSet.has(publishedSlug)
    const calculationMethod = getCropCalculationMethod(entry.slug)
    const verifiedPlantingDefaults = getVerifiedPlantingDefaults(publishedSlug)
    const displayName =
      publishedSlug === 'buoi-da-xanh' && hasVerifiedProfile ? 'Bưởi da xanh' : entry.name

    return {
      catalogSlug: entry.slug,
      publishedSlug,
      name: displayName,
      categoryKey: entry.categoryKey,
      categoryName: CATEGORY_NAME_MAP[entry.categoryKey] ?? 'Cây trồng Nam Bộ',
      aliases: entry.aliases,
      hasVerifiedProfile,
      calculationMethod,
      verifiedPlantingDefaults,
      fieldAvailability: buildFieldAvailability(
        publishedSlug,
        hasVerifiedProfile,
        calculationMethod,
        verifiedPlantingDefaults
      ),
    }
  })
}

export function findUnifiedCropBySlug(
  directory: ReadonlyArray<UnifiedCropDirectoryItem>,
  slug: string
): UnifiedCropDirectoryItem | null {
  const normalizedCatalog = resolveCatalogSlug(slug)
  const normalizedPublished = resolvePublishedSlug(slug)
  return (
    directory.find(
      (item) =>
        item.catalogSlug === normalizedCatalog || item.publishedSlug === normalizedPublished
    ) ?? null
  )
}

export function filterUnifiedCropDirectory(
  directory: ReadonlyArray<UnifiedCropDirectoryItem>,
  options: {
    query?: string
    categoryKey?: CropCategoryKey | 'all'
    profileFilter?: 'all' | 'verified' | 'reference'
  }
): UnifiedCropDirectoryItem[] {
  const { query = '', categoryKey = 'all', profileFilter = 'all' } = options

  return directory.filter((item) => {
    if (categoryKey !== 'all' && item.categoryKey !== categoryKey) {
      return false
    }
    if (profileFilter === 'verified' && !item.hasVerifiedProfile) {
      return false
    }
    if (profileFilter === 'reference' && item.hasVerifiedProfile) {
      return false
    }
    if (!query.trim()) {
      return true
    }
    return matchesSearchQuery(query, [
      item.name,
      item.categoryName,
      item.catalogSlug,
      item.publishedSlug,
      ...item.aliases,
    ])
  })
}

export const QUICK_POPULAR_CROP_SLUGS: readonly string[] = [
  'buoi',
  'xoai',
  'sau-rieng',
  'dua-xiem',
  'lua-nuoc',
  'cam-sanh',
  'mit-thai',
  'chom-chom',
]

export { CROP_CATEGORIES }
