import {
  SQM_PER_UNIT,
  evaluateOrchardDesign,
  evaluateRiceDesign,
  evaluateSouthernArea,
  formatAreaValueVi,
  formatIsoToViDate,
  formatViNumber,
  parseNumericInput,
  type CustomSeasonTaskInput,
  type PlantingMode,
  type SeasonCycleMode,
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
  evaluateGardenLayout,
  type PlantingPattern,
} from './gardenLayoutEngine.ts'
import {
  CROP_SALINITY_PROFILES,
  evaluateSalinityCondition,
  type ConditionEvaluationStatus,
  type SalinityStatus,
  type SalinityUnit,
} from './salinityThresholds.ts'
import { evaluateSoilPhCondition, type SoilPhLevel } from './soilPhThresholds.ts'

export type ParameterOrigin = 'verified_source' | 'user_input'

export type DesignSubMode = 'quick' | 'layout'

export type ConditionRecheckReason = 'crop_changed' | 'area_changed' | null

export interface WorkspaceConditionInput {
  salinityInput: string
  salinityUnit: SalinityUnit
  salinityStageKey: string
  soilPhInput: string
}

export interface SharedConditionSummary {
  cropSlug: string
  salinityStatus: ConditionEvaluationStatus | null
  salinityLevel?: SalinityStatus | null
  salinityLevelLabel: string | null
  salinityHeadline?: string | null
  salinityValue: string
  salinityUnit: SalinityUnit
  soilPhStatus: ConditionEvaluationStatus | null
  soilPhLevel?: SoilPhLevel | null
  soilPhLevelLabel: string | null
  soilPhHeadline?: string | null
  soilPhValue: string
  salinityStageKey?: string
}

export interface WorkspaceConditionAreaSnapshot {
  conditionInput: WorkspaceConditionInput
  conditionSummary: SharedConditionSummary | null
  conditionNeedsRecheck: boolean
  conditionRecheckReason: ConditionRecheckReason
  evaluatedCropSlug: string | null
}

export interface WorkspaceSeasonDraft {
  cycleMode: SeasonCycleMode | null
  startDateIso: string
  expectedHarvestStartIso: string
  expectedHarvestEndIso: string
  customDateOverrides: Record<string, string>
  customTasks: CustomSeasonTaskInput[]
  selectedReminderKeys: Record<string, boolean>
  /** Tracked when user explicitly configures dates/tasks/stage so toolbar distinguishes "Chưa lập" vs active plan */
  touched: boolean
}

export function getTodayIsoLocal(): string {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function createEmptyConditionInput(): WorkspaceConditionInput {
  return {
    salinityInput: '',
    salinityUnit: 'ppt',
    salinityStageKey: 'general',
    soilPhInput: '',
  }
}

export function createInitialSeasonDraft(): WorkspaceSeasonDraft {
  return {
    cycleMode: null,
    startDateIso: getTodayIsoLocal(),
    expectedHarvestStartIso: '',
    expectedHarvestEndIso: '',
    customDateOverrides: {},
    customTasks: [],
    selectedReminderKeys: { harvest: true },
    touched: false,
  }
}

export function hasRawConditionInput(input: WorkspaceConditionInput): boolean {
  return input.salinityInput.trim() !== '' || input.soilPhInput.trim() !== ''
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

  /** Selected Farmer production area context ('' when Guest or unattached custom plot). */
  activeAreaKey: string
  activeAreaName: string | null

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

  /** Raw soil/water inputs persisted across tab navigation within the same production area. */
  conditionInput: WorkspaceConditionInput
  /** Condition check summary (strictly null whenever stale/unverified so old conclusions never leak). */
  conditionSummary: SharedConditionSummary | null
  /** True when raw readings were preserved after crop change and must be re-evaluated before trusting. */
  conditionNeedsRecheck: boolean
  conditionRecheckReason: ConditionRecheckReason

  /** Shared Season Planner draft persisted across tab navigation. */
  seasonDraft: WorkspaceSeasonDraft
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

    activeAreaKey: '',
    activeAreaName: null,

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

    conditionInput: createEmptyConditionInput(),
    conditionSummary: null,
    conditionNeedsRecheck: false,
    conditionRecheckReason: null,

    seasonDraft: createInitialSeasonDraft(),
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

  const nextSalinityProfile =
    CROP_SALINITY_PROFILES.find((c) => c.id === targetPublished) ?? null
  const preservedConditionInput: WorkspaceConditionInput = {
    ...state.conditionInput,
    // Reset stage key to valid stage of next crop so Rice stages never leak to orchard crops
    salinityStageKey: nextSalinityProfile?.stages[0]?.key ?? 'general',
  }
  const shouldRequireRecheck = hasRawConditionInput(preservedConditionInput)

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

    // Keep farmer's raw water/soil readings for the same orchard, but STRICTLY invalidate old evaluation conclusion
    conditionInput: preservedConditionInput,
    conditionSummary: null,
    conditionNeedsRecheck: shouldRequireRecheck,
    conditionRecheckReason: shouldRequireRecheck ? 'crop_changed' : null,

    // Reset crop-dependent season cycle/stage overrides while keeping startDateIso
    seasonDraft: {
      ...createInitialSeasonDraft(),
      startDateIso: state.seasonDraft.startDateIso || getTodayIsoLocal(),
    },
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

function buildEvaluatedConditionSummary(
  cropSlug: string,
  input: WorkspaceConditionInput
): SharedConditionSummary | null {
  if (!hasRawConditionInput(input)) {
    return null
  }

  const salinityEval = evaluateSalinityCondition({
    cropSlug,
    rawValue: input.salinityInput,
    unit: input.salinityUnit,
    stageKey: input.salinityStageKey,
  })
  const soilPhEval = evaluateSoilPhCondition(cropSlug, input.soilPhInput)

  return {
    cropSlug,
    salinityStatus: salinityEval.status,
    salinityLevel: salinityEval.level,
    salinityLevelLabel: salinityEval.status === 'empty' ? null : salinityEval.levelLabel,
    salinityHeadline: salinityEval.status === 'empty' ? null : salinityEval.headline,
    salinityValue: input.salinityInput.trim(),
    salinityUnit: input.salinityUnit,
    soilPhStatus: soilPhEval.status,
    soilPhLevel: soilPhEval.level,
    soilPhLevelLabel: soilPhEval.status === 'empty' ? null : soilPhEval.levelLabel,
    soilPhHeadline: soilPhEval.status === 'empty' ? null : soilPhEval.headline,
    soilPhValue: input.soilPhInput.trim(),
    salinityStageKey: input.salinityStageKey,
  }
}

/**
 * Update soil/water readings and immediately compute a grounded condition summary for the active crop.
 */
export function updateWorkspaceCondition(
  state: FarmingToolsWorkspaceState,
  patch: Partial<WorkspaceConditionInput>
): FarmingToolsWorkspaceState {
  const nextInput: WorkspaceConditionInput = {
    ...state.conditionInput,
    ...patch,
  }
  const nextSummary = buildEvaluatedConditionSummary(state.publishedCropSlug, nextInput)
  return {
    ...state,
    conditionInput: nextInput,
    conditionSummary: nextSummary,
    conditionNeedsRecheck: false,
    conditionRecheckReason: null,
  }
}

/**
 * Re-evaluate preserved raw readings explicitly for the current crop (clears needsRecheck).
 */
export function reevaluateWorkspaceCondition(
  state: FarmingToolsWorkspaceState
): FarmingToolsWorkspaceState {
  const nextSummary = buildEvaluatedConditionSummary(
    state.publishedCropSlug,
    state.conditionInput
  )
  return {
    ...state,
    conditionSummary: nextSummary,
    conditionNeedsRecheck: false,
    conditionRecheckReason: null,
  }
}

/**
 * Switch Farmer production area safely:
 * - Snapshots current area's soil/water readings into per-area cache.
 * - Restores the target area's OWN readings if previously recorded (marking recheck if crop changed).
 * - NEVER copies soil/water measurements from Area A into Area B.
 * - Preserves seasonDraft when switching area or updating area size.
 */
export function switchWorkspaceProductionArea(
  state: FarmingToolsWorkspaceState,
  nextAreaId: string,
  nextAreaName: string | null,
  areaCache: Record<string, WorkspaceConditionAreaSnapshot>,
  areaDimensions?: { areaInput: string; areaUnit: SouthernAreaUnit } | null
): {
  nextState: FarmingToolsWorkspaceState
  nextCache: Record<string, WorkspaceConditionAreaSnapshot>
} {
  const nextCache: Record<string, WorkspaceConditionAreaSnapshot> = {
    ...areaCache,
    [state.activeAreaKey]: {
      conditionInput: { ...state.conditionInput },
      conditionSummary: state.conditionSummary ? { ...state.conditionSummary } : null,
      conditionNeedsRecheck: state.conditionNeedsRecheck,
      conditionRecheckReason: state.conditionRecheckReason,
      evaluatedCropSlug: state.conditionSummary?.cropSlug ?? null,
    },
  }

  let updatedState: FarmingToolsWorkspaceState = {
    ...state,
    activeAreaKey: nextAreaId,
    activeAreaName: nextAreaName,
  }

  if (areaDimensions) {
    updatedState = updateWorkspaceArea(
      updatedState,
      areaDimensions.areaInput,
      areaDimensions.areaUnit
    )
  }

  const restored = nextCache[nextAreaId]
  if (restored && hasRawConditionInput(restored.conditionInput)) {
    const sameCropEvaluated =
      restored.conditionSummary !== null &&
      restored.evaluatedCropSlug === updatedState.publishedCropSlug &&
      !restored.conditionNeedsRecheck

    const nextSalinityProfile =
      CROP_SALINITY_PROFILES.find((c) => c.id === updatedState.publishedCropSlug) ?? null
    const validStage =
      nextSalinityProfile?.stages.some((s) => s.key === restored.conditionInput.salinityStageKey)
        ? restored.conditionInput.salinityStageKey
        : (nextSalinityProfile?.stages[0]?.key ?? 'general')

    return {
      nextState: {
        ...updatedState,
        conditionInput: {
          ...restored.conditionInput,
          salinityStageKey: validStage,
        },
        conditionSummary: sameCropEvaluated ? restored.conditionSummary : null,
        conditionNeedsRecheck: !sameCropEvaluated,
        conditionRecheckReason: !sameCropEvaluated ? 'crop_changed' : null,
      },
      nextCache,
    }
  }

  return {
    nextState: {
      ...updatedState,
      conditionInput: createEmptyConditionInput(),
      conditionSummary: null,
      conditionNeedsRecheck: false,
      conditionRecheckReason: null,
    },
    nextCache,
  }
}

export function updateWorkspaceSeasonDraft(
  state: FarmingToolsWorkspaceState,
  patch: Partial<WorkspaceSeasonDraft>
): FarmingToolsWorkspaceState {
  return {
    ...state,
    seasonDraft: {
      ...state.seasonDraft,
      ...patch,
      touched: patch.touched ?? true,
    },
  }
}

export type WorkspaceStatusTone =
  | 'neutral'
  | 'safe'
  | 'warning'
  | 'danger'
  | 'insufficient'
  | 'recheck'

export interface WorkspaceConditionNotice {
  tone: WorkspaceStatusTone
  shortLabel: string
  bannerTitle: string | null
  bannerMessage: string | null
  isValidForAi: boolean
}

export interface WorkspacePlantingSummary {
  hasValidResult: boolean
  shortLabel: string
  areaDisplayLabel: string
  estimateLabel: string | null
  detailLine: string
}

export interface WorkspaceSeasonSummary {
  hasPlan: boolean
  shortLabel: string
  startDateVi: string
  harvestRangeVi: string | null
}

export interface DerivedWorkspaceOverview {
  condition: WorkspaceConditionNotice
  planting: WorkspacePlantingSummary
  season: WorkspaceSeasonSummary
}

/**
 * Pure selector computing truthful cross-tool status badges & alerts from the shared workspace.
 * Clearly distinguishes estimated calculation outputs from saved Farmer Portal records.
 */
export function deriveWorkspaceOverview(
  state: FarmingToolsWorkspaceState
): DerivedWorkspaceOverview {
  // 1. Condition status
  let condition: WorkspaceConditionNotice = {
    tone: 'neutral',
    shortLabel: 'Chưa đo',
    bannerTitle: null,
    bannerMessage: null,
    isValidForAi: false,
  }

  if (state.conditionNeedsRecheck && hasRawConditionInput(state.conditionInput)) {
    condition = {
      tone: 'recheck',
      shortLabel: 'Kiểm tra lại',
      bannerTitle: `Cần đánh giá lại đất & nước cho ${state.cropName}`,
      bannerMessage:
        'Số đo đất/nước trước đó chưa được đối chiếu với ngưỡng của cây trồng hiện tại. Hãy kiểm tra lại trước khi dựa vào kết quả này.',
      isValidForAi: false,
    }
  } else if (
    state.conditionSummary &&
    state.conditionSummary.cropSlug === state.publishedCropSlug
  ) {
    const s = state.conditionSummary
    const salDanger = s.salinityStatus === 'evaluated' && s.salinityLevel === 'danger'
    const salWarn = s.salinityStatus === 'evaluated' && s.salinityLevel === 'warning'
    const phMismatch =
      s.soilPhStatus === 'evaluated' &&
      (s.soilPhLevel === 'too_acidic' || s.soilPhLevel === 'too_alkaline')
    const salInsuff = s.salinityStatus === 'insufficient_data'
    const phInsuff = s.soilPhStatus === 'insufficient_data'
    const salInvalid = s.salinityStatus === 'invalid_input'
    const phInvalid = s.soilPhStatus === 'invalid_input'
    const salSafe = s.salinityStatus === 'evaluated' && s.salinityLevel === 'safe'
    const phSafe = s.soilPhStatus === 'evaluated' && s.soilPhLevel === 'suitable'

    const unitText = s.salinityUnit === 'ppt' ? '‰' : 'mS/cm'
    const readingsParts: string[] = []
    if (s.salinityValue) {
      readingsParts.push(
        `độ mặn ${s.salinityValue} ${unitText}${s.salinityLevelLabel ? ` (${s.salinityLevelLabel})` : ''}`
      )
    }
    if (s.soilPhValue) {
      readingsParts.push(
        `pH ${s.soilPhValue}${s.soilPhLevelLabel ? ` (${s.soilPhLevelLabel})` : ''}`
      )
    }
    const readingsJoined = readingsParts.join(' · ')

    if (salDanger) {
      condition = {
        tone: 'danger',
        shortLabel: 'Không phù hợp',
        bannerTitle: `Cảnh báo đất & nước cho ${state.cropName}`,
        bannerMessage: `Kết quả đo gần nhất ghi nhận ${readingsJoined}. Nên xử lý nước tưới/đất trước khi xuống giống hoặc điều chỉnh lịch chăm sóc.`,
        isValidForAi: true,
      }
    } else if (salWarn || phMismatch) {
      condition = {
        tone: 'warning',
        shortLabel: phMismatch && !salWarn ? 'pH chưa hợp' : 'Cảnh báo',
        bannerTitle: `Lưu ý điều kiện đất & nước cho ${state.cropName}`,
        bannerMessage: `Kết quả đo gần nhất ghi nhận ${readingsJoined}. Nên theo dõi sát và cải tạo đất/nước trước khi xuống giống.`,
        isValidForAi: true,
      }
    } else if (salInsuff || phInsuff) {
      const isEc = s.salinityUnit === 'ec_ms_cm' && salInsuff
      condition = {
        tone: 'insufficient',
        shortLabel: 'Thiếu dữ liệu',
        bannerTitle: 'Đất & nước đang ở trạng thái chưa đủ dữ liệu đánh giá',
        bannerMessage: isEc
          ? `Số đo ${s.salinityValue} mS/cm (EC) chưa có hệ số quy đổi chuẩn sang ‰ (g/L) nên hệ thống không kết luận an toàn hay nguy hiểm.`
          : `Chưa đủ ngưỡng đối chiếu chuẩn cho ${state.cropName} (${readingsJoined || 'chưa rõ số đo'}). Hệ thống không tự kết luận an toàn hay nguy hiểm.`,
        isValidForAi: true,
      }
    } else if (salInvalid || phInvalid) {
      condition = {
        tone: 'recheck',
        shortLabel: 'Số đo lỗi',
        bannerTitle: 'Số đo đất & nước vừa nhập chưa hợp lệ',
        bannerMessage: 'Quay lại công cụ Đất & nước để chỉnh lại giá trị đo hợp lệ.',
        isValidForAi: false,
      }
    } else if (salSafe || phSafe) {
      condition = {
        tone: 'safe',
        shortLabel: s.salinityValue && salSafe ? `An toàn · ${s.salinityValue}‰` : 'Phù hợp',
        bannerTitle: `Đất & nước phù hợp cho ${state.cropName}`,
        bannerMessage: `Kết quả đo gần nhất: ${readingsJoined}. Có thể tiếp tục tính số cây giống và lập lịch mùa vụ cho khu vườn này.`,
        isValidForAi: true,
      }
    }
  }

  // 2. Planting design summary (always estimated / live-computed)
  const areaOutcome = evaluateSouthernArea(state.areaInput, state.areaUnit)
  const validAreaSqm = areaOutcome.status === 'valid' ? (areaOutcome.data?.sqm ?? null) : null
  const areaDisplayLabel =
    areaOutcome.status === 'valid' && areaOutcome.data
      ? state.areaUnit === 'ha'
        ? `${formatAreaValueVi(areaOutcome.data.ha, 'ha')} ha`
        : state.areaUnit === 'cong_lon'
          ? `${formatAreaValueVi(areaOutcome.data.congLon, 'cong_lon')} công lớn`
          : state.areaUnit === 'cong_nho'
            ? `${formatAreaValueVi(areaOutcome.data.congNho, 'cong_nho')} công nhỏ`
            : `${formatAreaValueVi(areaOutcome.data.sqm, 'm2')} m²`
      : 'Chưa nhập diện tích'

  let planting: WorkspacePlantingSummary = {
    hasValidResult: false,
    shortLabel: 'Chưa tính',
    areaDisplayLabel,
    estimateLabel: null,
    detailLine: 'Chưa đủ thông số tính cây giống.',
  }

  if (state.calculationMethod === 'rice_kg_ha') {
    const riceOutcome = evaluateRiceDesign({
      areaSqm: validAreaSqm,
      seedRateKgPerHa: state.riceRateKgHa,
      canalLossPercent: state.riceCanalLossPercent,
      reservePercent: state.reservePercent,
    })
    if (riceOutcome.status === 'valid' && riceOutcome.data) {
      const kgStr = `${formatViNumber(riceOutcome.data.totalKg, 1)} kg giống`
      planting = {
        hasValidResult: true,
        shortLabel: kgStr,
        areaDisplayLabel,
        estimateLabel: kgStr,
        detailLine: `${areaDisplayLabel} · Ước tính ${kgStr} (dự kiến)`,
      }
    }
  } else if (state.calculationMethod === 'area_only') {
    if (areaOutcome.status === 'valid' && areaOutcome.data) {
      planting = {
        hasValidResult: true,
        shortLabel: areaDisplayLabel,
        areaDisplayLabel,
        estimateLabel: areaDisplayLabel,
        detailLine: `Diện tích ước tính ${areaDisplayLabel}`,
      }
    }
  } else if (state.designSubMode === 'layout') {
    const layoutOutcome = evaluateGardenLayout({
      lengthM: state.lengthM,
      widthM: state.widthM,
      rowSpacingM: state.rowSpacingM,
      plantSpacingM: state.plantSpacingM,
      bedWidthM: state.bedWidthM,
      canalWidthM: state.canalWidthM,
      pathWidthM: state.pathWidthM,
      reservePercent: state.reservePercent,
      pattern: state.pattern,
    })
    if (layoutOutcome.status === 'valid' && layoutOutcome.metrics) {
      const treesStr = `${formatViNumber(layoutOutcome.metrics.totalSeedlings, 0)} cây`
      const displayAreaSqm =
        validAreaSqm !== null && Math.abs(layoutOutcome.metrics.totalAreaSqm - validAreaSqm) <= 5
          ? validAreaSqm
          : layoutOutcome.metrics.totalAreaSqm
      planting = {
        hasValidResult: true,
        shortLabel: `${treesStr} · đã trừ liếp mương`,
        areaDisplayLabel: `${formatAreaValueVi(displayAreaSqm, 'm2')} m²`,
        estimateLabel: treesStr,
        detailLine: `${formatViNumber(layoutOutcome.metrics.lengthM, 1)}×${formatViNumber(layoutOutcome.metrics.widthM, 1)} m (liếp rộng ${formatViNumber(layoutOutcome.metrics.bedWidthM, 1)} m, mương ${formatViNumber(layoutOutcome.metrics.canalWidthM, 1)} m) · Ước tính ${treesStr}`,
      }
    }
  } else {
    const quickOutcome = evaluateOrchardDesign({
      areaSqm: validAreaSqm,
      rowSpacingM: state.rowSpacingM,
      plantSpacingM: state.plantSpacingM,
      canalLossPercent: '0',
      reservePercent: state.reservePercent,
    })
    if (quickOutcome.status === 'valid' && quickOutcome.data) {
      const treesStr = `${formatViNumber(quickOutcome.data.totalPlants, 0)} cây`
      planting = {
        hasValidResult: true,
        shortLabel: `${treesStr} · ước tính`,
        areaDisplayLabel,
        estimateLabel: treesStr,
        detailLine: `${areaDisplayLabel} (${state.rowSpacingM.replace('.', ',')}×${state.plantSpacingM.replace('.', ',')} m) · Ước tính ${treesStr}`,
      }
    }
  }

  // 3. Season draft summary
  const startDateVi = formatIsoToViDate(state.seasonDraft.startDateIso)
  const harvestStartVi = state.seasonDraft.expectedHarvestStartIso
    ? formatIsoToViDate(state.seasonDraft.expectedHarvestStartIso)
    : ''
  const harvestEndVi = state.seasonDraft.expectedHarvestEndIso
    ? formatIsoToViDate(state.seasonDraft.expectedHarvestEndIso)
    : ''
  const harvestRangeVi =
    harvestStartVi && harvestEndVi
      ? `${harvestStartVi} – ${harvestEndVi}`
      : harvestStartVi || null
  const customTasksCount = state.seasonDraft.customTasks.length
  const hasPlan =
    state.seasonDraft.touched ||
    Boolean(state.seasonDraft.expectedHarvestStartIso) ||
    customTasksCount > 0 ||
    Object.keys(state.seasonDraft.customDateOverrides).length > 0

  const shortDate = startDateVi ? startDateVi.slice(0, 5) : ''
  const season: WorkspaceSeasonSummary = {
    hasPlan,
    shortLabel: hasPlan
      ? harvestStartVi
        ? `Thu ${harvestStartVi.slice(0, 5)}`
        : shortDate
          ? `Từ ${shortDate}`
          : 'Đang lập'
      : 'Chưa lập',
    startDateVi,
    harvestRangeVi,
  }

  return { condition, planting, season }
}

/**
 * Build grounded Meka AI prompt strictly from VALID, non-stale workspace context.
 * Never passes stale condition evaluations after crop or area switch.
 */
export function buildWorkspaceMekaAiPrompt(
  state: FarmingToolsWorkspaceState,
  sourceTool: 'condition' | 'design' | 'season'
): string {
  const overview = deriveWorkspaceOverview(state)
  const facts: string[] = []

  if (state.activeAreaName) {
    facts.push(`khu vườn "${state.activeAreaName}"`)
  }
  if (overview.planting.hasValidResult) {
    facts.push(overview.planting.detailLine)
  } else if (overview.planting.areaDisplayLabel !== 'Chưa nhập diện tích') {
    facts.push(`diện tích ${overview.planting.areaDisplayLabel}`)
  }

  // ONLY include condition measurements when valid & NOT stale
  if (
    overview.condition.isValidForAi &&
    state.conditionSummary &&
    state.conditionSummary.cropSlug === state.publishedCropSlug
  ) {
    const cs = state.conditionSummary
    const unitLabel = cs.salinityUnit === 'ppt' ? '‰' : 'mS/cm (EC)'
    if (cs.salinityValue) {
      facts.push(
        `độ mặn nước ${cs.salinityValue} ${unitLabel} (${cs.salinityLevelLabel || 'đã nhập'})`
      )
    }
    if (cs.soilPhValue) {
      facts.push(`độ pH đất ${cs.soilPhValue} (${cs.soilPhLevelLabel || 'đã nhập'})`)
    }
  }

  if (overview.season.hasPlan) {
    const seasonPart = overview.season.harvestRangeVi
      ? `kế hoạch dự kiến bắt đầu ${overview.season.startDateVi}, thu hoạch ${overview.season.harvestRangeVi}`
      : `kế hoạch dự kiến bắt đầu ${overview.season.startDateVi}`
    facts.push(seasonPart)
  }

  const contextSuffix = facts.length > 0 ? ` (${facts.join('; ')})` : ''

  if (sourceTool === 'condition') {
    return `Vườn ${state.cropName}${contextSuffix}. Nhờ Meka AI gợi ý hướng dẫn xử lý nước tưới, đất trồng và bảo vệ bộ rễ an toàn theo dữ liệu này.`
  }
  if (sourceTool === 'design') {
    return `Tôi đang chuẩn bị trồng ${state.cropName}${contextSuffix}. Nhờ Meka AI tư vấn lưu ý kỹ thuật xuống giống, khoảng cách và chăm sóc giai đoạn đầu phù hợp.`
  }
  return `Tôi đang lập lịch mùa vụ dự kiến cho ${state.cropName}${contextSuffix}. Nhờ Meka AI tư vấn những mốc chăm sóc quan trọng và lưu ý rủi ro cần theo dõi.`
}

export const FARMING_TOOLS_CROP_STORAGE_KEY = 'mekagreen_farming_tools_crop_v1'

interface MinimalKeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function getSafeBrowserStorage(): MinimalKeyValueStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage
    }
  } catch {
    return null
  }
  return null
}

/**
 * Resolve preferred crop slug with strict priority:
 * 1. Explicit URL `?crop=<slug>` (preserves deep links from /farming-solutions)
 * 2. Persisted catalog slug in localStorage (remembers farmer's last selected crop)
 * 3. null (caller falls back to default crop in createInitialWorkspaceState)
 */
export function resolvePreferredCropSlug(
  directory: ReadonlyArray<UnifiedCropDirectoryItem>,
  urlCropSlug: string | null | undefined,
  storedCropSlug: string | null | undefined
): string | null {
  for (const candidate of [urlCropSlug, storedCropSlug]) {
    if (!candidate || !candidate.trim()) continue
    const matched = findUnifiedCropBySlug(directory, candidate.trim().toLowerCase())
    if (matched) return matched.catalogSlug
  }
  return null
}

export function readPersistedCropSlug(
  storage: MinimalKeyValueStorage | null = getSafeBrowserStorage()
): string | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(FARMING_TOOLS_CROP_STORAGE_KEY)
    const trimmed = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
    return trimmed || null
  } catch {
    return null
  }
}

export function writePersistedCropSlug(
  catalogSlug: string,
  storage: MinimalKeyValueStorage | null = getSafeBrowserStorage()
): void {
  if (!storage || !catalogSlug.trim()) return
  try {
    storage.setItem(FARMING_TOOLS_CROP_STORAGE_KEY, catalogSlug.trim().toLowerCase())
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
}
