import {
  SQM_PER_UNIT,
  parseNumericInput,
  type PlantingMode,
  type SouthernAreaUnit,
} from './calculators.ts'
import {
  findUnifiedCropBySlug,
  getCropCalculationMethod,
  getVerifiedPlantingDefaults,
  resolveCatalogSlug,
  resolvePublishedSlug,
  type CropCalculationMethod,
  type CropFieldAvailability,
  type UnifiedCropDirectoryItem,
} from './cropDirectoryBridge.ts'
import {
  deriveDimensionsFromArea,
  type PlantingPattern,
} from './gardenLayoutEngine.ts'
import type { ConditionEvaluationStatus, SalinityUnit } from './salinityThresholds.ts'

export type ParameterOrigin = 'verified_source' | 'user_input'

export type DesignSubMode = 'quick' | 'layout'

export interface SharedConditionSummary {
  cropSlug: string
  salinityStatus: ConditionEvaluationStatus | null
  salinityLevelLabel: string | null
  salinityValue: string
  salinityUnit: SalinityUnit
  soilPhStatus: ConditionEvaluationStatus | null
  soilPhLevelLabel: string | null
  soilPhValue: string
}

export interface FarmingToolsWorkspaceState {
  /** Selected crop slug in SOUTHERN_CROP_CATALOG (52 crops). */
  catalogCropSlug: string
  /** Canonical published slug for MySQL / salinity / pH lookups (e.g. buoi -> buoi-da-xanh). */
  publishedCropSlug: string
  cropName: string
  hasVerifiedProfile: boolean
  calculationMethod: CropCalculationMethod
  fieldAvailability: CropFieldAvailability

  /** Sub-mode inside Planting Design: Quick estimate (default) vs Full garden layout. */
  designSubMode: DesignSubMode

  /** Shared area & plot dimensions across tools. */
  areaInput: string
  areaUnit: SouthernAreaUnit
  lengthM: string
  widthM: string

  /** Planting design parameters. */
  mode: PlantingMode
  rowSpacingM: string
  plantSpacingM: string
  bedWidthM: string
  canalWidthM: string
  pathWidthM: string
  reservePercent: string
  pattern: PlantingPattern

  /** Rice mode specific parameters. */
  riceRateKgHa: string
  riceCanalLossPercent: string

  /** Provenance & source reference of current design parameters. */
  spacingOrigin: ParameterOrigin
  spacingSourceNote: string | null
  spacingSourceTitle: string | null
  spacingSourceOrg: string | null

  /** Condition check summary (always reset when crop changes so stale thresholds never leak). */
  conditionSummary: SharedConditionSummary | null
}

/**
 * Create initial grounded workspace state on Bưởi da xanh (verified SOFRI 5m × 4m)
 * starting in Farmer-First "Tính nhanh" (Quick) mode with transparent 5% reserve.
 */
export function createInitialWorkspaceState(
  directory: ReadonlyArray<UnifiedCropDirectoryItem>
): FarmingToolsWorkspaceState {
  const initialCrop = findUnifiedCropBySlug(directory, 'buoi-da-xanh')
  const defaults = getVerifiedPlantingDefaults('buoi-da-xanh')

  return {
    catalogCropSlug: initialCrop?.catalogSlug ?? 'buoi',
    publishedCropSlug: initialCrop?.publishedSlug ?? 'buoi-da-xanh',
    cropName: initialCrop?.name ?? 'Bưởi da xanh',
    hasVerifiedProfile: initialCrop?.hasVerifiedProfile ?? true,
    calculationMethod: initialCrop?.calculationMethod ?? 'row_spacing',
    fieldAvailability: initialCrop?.fieldAvailability ?? {
      hasVerifiedSpacing: true,
      hasVerifiedBedOrCanal: false,
      hasVerifiedSalinity: true,
      hasVerifiedSoilPh: true,
      hasVerifiedSeasonStages: true,
      summaryText: 'Có khoảng cách trồng gợi ý từ nguồn; liếp, mương và lối đi tự chỉnh theo vườn.',
    },

    designSubMode: 'quick',

    areaInput: '2400',
    areaUnit: 'm2',
    lengthM: '60',
    widthM: '40',

    mode: 'orchard',
    rowSpacingM: defaults?.rowSpacingM ?? '5',
    plantSpacingM: defaults?.plantSpacingM ?? '4',
    bedWidthM: '6',
    canalWidthM: '2',
    pathWidthM: '1.5',
    reservePercent: '5',
    pattern: 'grid',

    riceRateKgHa: '80',
    riceCanalLossPercent: '0',

    spacingOrigin: 'verified_source',
    spacingSourceNote: defaults?.note ?? null,
    spacingSourceTitle: defaults?.sourceTitle ?? null,
    spacingSourceOrg: defaults?.sourceOrg ?? null,

    conditionSummary: null,
  }
}

/**
 * Switch the shared crop safely across all 3 tools:
 * - Preserves farmer's land area & dimensions.
 * - STRICTLY RESETS crop-dependent spacing, bed/canal defaults, mode & conditionSummary.
 * - Sets the exact honest calculationMethod (`row_spacing` | `rice_kg_ha` | `area_only`).
 * - ONLY auto-fills verified numeric parameters; never fabricates missing numbers.
 */
export function selectWorkspaceCrop(
  state: FarmingToolsWorkspaceState,
  nextCatalogOrPublishedSlug: string,
  directory: ReadonlyArray<UnifiedCropDirectoryItem>
): FarmingToolsWorkspaceState {
  const targetCatalog = resolveCatalogSlug(nextCatalogOrPublishedSlug)
  const targetPublished = resolvePublishedSlug(targetCatalog)
  if (targetPublished === state.publishedCropSlug) {
    return state
  }

  const found = findUnifiedCropBySlug(directory, targetCatalog)
  const verified = getVerifiedPlantingDefaults(targetPublished)
  const calculationMethod = found?.calculationMethod ?? getCropCalculationMethod(targetCatalog)
  const nextMode: PlantingMode = calculationMethod === 'rice_kg_ha' ? 'rice' : 'orchard'
  const hasVerifiedSpacing = Boolean(verified?.rowSpacingM && verified?.plantSpacingM)

  return {
    ...state,
    catalogCropSlug: found?.catalogSlug ?? targetCatalog,
    publishedCropSlug: found?.publishedSlug ?? targetPublished,
    cropName: found?.name ?? nextCatalogOrPublishedSlug,
    hasVerifiedProfile: found?.hasVerifiedProfile ?? false,
    calculationMethod,
    fieldAvailability: found?.fieldAvailability ?? {
      hasVerifiedSpacing: false,
      hasVerifiedBedOrCanal: false,
      hasVerifiedSalinity: false,
      hasVerifiedSoilPh: false,
      hasVerifiedSeasonStages: false,
      summaryText: 'Chưa có thông số gợi ý — tự nhập theo thực tế vườn.',
    },
    mode: nextMode,

    // Strictly reset crop-dependent spacing & bed/canal defaults (no leak from old crop)
    rowSpacingM: verified?.rowSpacingM ?? '',
    plantSpacingM: verified?.plantSpacingM ?? '',
    bedWidthM: nextMode === 'rice' ? '0' : verified?.bedWidthM ?? state.bedWidthM,
    canalWidthM: nextMode === 'rice' ? '0' : verified?.canalWidthM ?? state.canalWidthM,
    riceCanalLossPercent: nextMode === 'rice' ? '0' : state.riceCanalLossPercent,

    spacingOrigin: hasVerifiedSpacing ? 'verified_source' : 'user_input',
    spacingSourceNote:
      verified?.note ??
      (calculationMethod === 'area_only'
        ? 'Cây này thường gieo hạt hoặc trồng dày theo luống, không dùng công thức hàng cây ăn trái.'
        : 'Chưa có khoảng cách trồng gợi ý cho cây này — hãy tự nhập theo giống và thực tế vườn.'),
    spacingSourceTitle: verified?.sourceTitle ?? null,
    spacingSourceOrg: verified?.sourceOrg ?? null,

    conditionSummary: null,
  }
}

export function updateWorkspaceArea(
  state: FarmingToolsWorkspaceState,
  nextAreaInput: string,
  nextUnit: SouthernAreaUnit
): FarmingToolsWorkspaceState {
  const parsed = parseNumericInput(nextAreaInput)
  if (parsed.status !== 'valid' || parsed.value === null || parsed.value <= 0) {
    return {
      ...state,
      areaInput: nextAreaInput,
      areaUnit: nextUnit,
      lengthM: nextAreaInput.trim() === '' ? '' : state.lengthM,
      widthM: nextAreaInput.trim() === '' ? '' : state.widthM,
    }
  }

  const sqm = parsed.value * SQM_PER_UNIT[nextUnit]
  const curL = parseNumericInput(state.lengthM).value
  const curW = parseNumericInput(state.widthM).value
  const currentRatio = curL && curW && curL > 0 && curW > 0 ? curL / curW : 1.5
  const derived = deriveDimensionsFromArea(sqm, currentRatio)

  return {
    ...state,
    areaInput: nextAreaInput,
    areaUnit: nextUnit,
    lengthM: derived ? String(derived.lengthM) : state.lengthM,
    widthM: derived ? String(derived.widthM) : state.widthM,
  }
}

/**
 * Safely convert the current area value when the farmer switches the area unit dropdown
 * (e.g. 2400 m² -> 0.24 ha instead of accidentally turning 2400 m² into 2400 ha).
 * Preserves physical lengthM × widthM so garden layout tree counts never jump unexpectedly.
 */
export function switchWorkspaceAreaUnit(
  state: FarmingToolsWorkspaceState,
  nextUnit: SouthernAreaUnit
): FarmingToolsWorkspaceState {
  if (nextUnit === state.areaUnit) {
    return state
  }

  const parsed = parseNumericInput(state.areaInput)
  if (parsed.status !== 'valid' || parsed.value === null || parsed.value <= 0) {
    return {
      ...state,
      areaUnit: nextUnit,
    }
  }

  const currentSqm = parsed.value * SQM_PER_UNIT[state.areaUnit]
  const converted = currentSqm / SQM_PER_UNIT[nextUnit]
  const digits = nextUnit === 'm2' ? 2 : nextUnit === 'ha' ? 4 : 4
  const formatted = String(Number(converted.toFixed(digits)))

  return {
    ...state,
    areaUnit: nextUnit,
    areaInput: formatted,
  }
}

export function updateWorkspaceDimensions(
  state: FarmingToolsWorkspaceState,
  nextLengthM: string,
  nextWidthM: string
): FarmingToolsWorkspaceState {
  const lParsed = parseNumericInput(nextLengthM)
  const wParsed = parseNumericInput(nextWidthM)

  if (
    lParsed.status === 'valid' &&
    wParsed.status === 'valid' &&
    lParsed.value !== null &&
    wParsed.value !== null &&
    lParsed.value > 0 &&
    wParsed.value > 0
  ) {
    const sqm = lParsed.value * wParsed.value
    const converted = sqm / SQM_PER_UNIT[state.areaUnit]
    const formatted =
      state.areaUnit === 'm2'
        ? String(Number(converted.toFixed(2)))
        : String(Number(converted.toFixed(4)))

    return {
      ...state,
      lengthM: nextLengthM,
      widthM: nextWidthM,
      areaInput: formatted,
    }
  }

  return {
    ...state,
    lengthM: nextLengthM,
    widthM: nextWidthM,
  }
}

export function updateWorkspaceSpacing(
  state: FarmingToolsWorkspaceState,
  patch: Partial<
    Pick<
      FarmingToolsWorkspaceState,
      | 'designSubMode'
      | 'rowSpacingM'
      | 'plantSpacingM'
      | 'bedWidthM'
      | 'canalWidthM'
      | 'pathWidthM'
      | 'reservePercent'
      | 'pattern'
      | 'riceRateKgHa'
      | 'riceCanalLossPercent'
      | 'mode'
    >
  >
): FarmingToolsWorkspaceState {
  const touchedSpacing =
    patch.rowSpacingM !== undefined || patch.plantSpacingM !== undefined
  return {
    ...state,
    ...patch,
    spacingOrigin: touchedSpacing ? 'user_input' : state.spacingOrigin,
  }
}
