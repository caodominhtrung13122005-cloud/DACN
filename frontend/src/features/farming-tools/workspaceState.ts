import {
  formatIsoToViDate,
  type CustomSeasonTaskInput,
  type SeasonCycleMode,
} from './calculators.ts'
import {
  findUnifiedCropBySlug,
  resolveCatalogSlug,
  resolvePublishedSlug,
  type CropFieldAvailability,
  type UnifiedCropDirectoryItem,
} from './cropDirectoryBridge.ts'
import {
  CROP_SALINITY_PROFILES,
  evaluateSalinityCondition,
  type ConditionEvaluationStatus,
  type SalinityStatus,
  type SalinityUnit,
} from './salinityThresholds.ts'
import { evaluateSoilPhCondition, type SoilPhLevel } from './soilPhThresholds.ts'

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
  fieldAvailability: CropFieldAvailability

  /** Selected Farmer production area context ('' when Guest or unattached custom plot). */
  activeAreaKey: string
  activeAreaName: string | null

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
 * Create initial shared workspace state for the 2 core tools:
 * - Soil & Water Condition Check (`?tool=condition`)
 * - Season Planner (`?tool=season`)
 */
export function createInitialWorkspaceState(
  directory: ReadonlyArray<UnifiedCropDirectoryItem>
): FarmingToolsWorkspaceState {
  const initialCrop = findUnifiedCropBySlug(directory, 'buoi-da-xanh')

  return {
    catalogCropSlug: initialCrop?.catalogSlug ?? 'buoi',
    publishedCropSlug: initialCrop?.publishedSlug ?? 'buoi-da-xanh',
    cropName: initialCrop?.name ?? 'Bưởi da xanh',
    hasVerifiedProfile: initialCrop?.hasVerifiedProfile ?? true,
    fieldAvailability: initialCrop?.fieldAvailability ?? {
      hasVerifiedSpacing: true,
      hasVerifiedBedOrCanal: false,
      hasVerifiedSalinity: true,
      hasVerifiedSoilPh: true,
      hasVerifiedSeasonStages: true,
      summaryText: 'Có ngưỡng mặn, pH đất và mốc mùa vụ theo hồ sơ chuẩn.',
    },

    activeAreaKey: '',
    activeAreaName: null,

    conditionInput: createEmptyConditionInput(),
    conditionSummary: null,
    conditionNeedsRecheck: false,
    conditionRecheckReason: null,

    seasonDraft: createInitialSeasonDraft(),
  }
}

/**
 * Switch the shared crop safely across the 2 core tools:
 * - Preserves farmer's raw water/soil readings for the same orchard,
 *   while strictly invalidating old evaluation conclusions until rechecked.
 * - Resets crop-dependent season cycle/stage overrides while keeping startDateIso.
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
    fieldAvailability: found?.fieldAvailability ?? {
      hasVerifiedSpacing: false,
      hasVerifiedBedOrCanal: false,
      hasVerifiedSalinity: false,
      hasVerifiedSoilPh: false,
      hasVerifiedSeasonStages: false,
      summaryText: 'Chưa có ngưỡng định lượng chuẩn — tự theo dõi theo thực tế vườn.',
    },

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
 * Update raw soil/water measurements and evaluate immediately against the current crop's verified thresholds.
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
 * - Preserves seasonDraft when switching area.
 */
export function switchWorkspaceProductionArea(
  state: FarmingToolsWorkspaceState,
  nextAreaId: string,
  nextAreaName: string | null,
  areaCache: Record<string, WorkspaceConditionAreaSnapshot>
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

  const updatedState: FarmingToolsWorkspaceState = {
    ...state,
    activeAreaKey: nextAreaId,
    activeAreaName: nextAreaName,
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
        conditionSummary: sameCropEvaluated ? { ...restored.conditionSummary! } : null,
        conditionNeedsRecheck: !sameCropEvaluated,
        conditionRecheckReason: !sameCropEvaluated ? 'crop_changed' : null,
      },
      nextCache,
    }
  }

  // Fresh area with no saved measurements -> start completely clean (NEVER inherit previous orchard's salinity/pH)
  const freshProfile =
    CROP_SALINITY_PROFILES.find((c) => c.id === updatedState.publishedCropSlug) ?? null
  return {
    nextState: {
      ...updatedState,
      conditionInput: {
        ...createEmptyConditionInput(),
        salinityStageKey: freshProfile?.stages[0]?.key ?? 'general',
      },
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

export interface WorkspaceSeasonSummary {
  hasPlan: boolean
  shortLabel: string
  startDateVi: string
  harvestRangeVi: string | null
}

export interface DerivedWorkspaceOverview {
  condition: WorkspaceConditionNotice
  season: WorkspaceSeasonSummary
}

/**
 * Pure selector computing truthful cross-tool status badges & alerts from the shared workspace.
 */
export function formatSalinityUnitLabel(unit: SalinityUnit, forAiPrompt = false): string {
  if (unit === 'ppt') return '‰'
  if (unit === 'g_per_l') return 'g/L'
  return forAiPrompt ? 'mS/cm (EC)' : 'mS/cm'
}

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

    const unitText = formatSalinityUnitLabel(s.salinityUnit)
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
        bannerMessage: `Kết quả đo gần nhất ghi nhận ${readingsJoined}. Nên xử lý nước tưới/đất hoặc điều chỉnh lịch chăm sóc.`,
        isValidForAi: true,
      }
    } else if (salWarn || phMismatch) {
      condition = {
        tone: 'warning',
        shortLabel: phMismatch && !salWarn ? 'pH chưa hợp' : 'Cảnh báo',
        bannerTitle: `Lưu ý điều kiện đất & nước cho ${state.cropName}`,
        bannerMessage: `Kết quả đo gần nhất ghi nhận ${readingsJoined}. Nên theo dõi sát và cải tạo đất/nước trước khi chăm sóc vụ mới.`,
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
        shortLabel: s.salinityValue && salSafe ? `An toàn · ${s.salinityValue} ${unitText}` : 'Phù hợp',
        bannerTitle: `Đất & nước phù hợp cho ${state.cropName}`,
        bannerMessage: `Kết quả đo gần nhất: ${readingsJoined}. Có thể tiếp tục lập lịch mùa vụ cho khu vườn này.`,
        isValidForAi: true,
      }
    }
  }

  // 2. Season draft summary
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

  return { condition, season }
}

/**
 * Build grounded Meka AI prompt strictly from VALID, non-stale workspace context.
 * Never passes stale condition evaluations after crop or area switch.
 */
export function buildWorkspaceMekaAiPrompt(
  state: FarmingToolsWorkspaceState,
  sourceTool: 'condition' | 'season'
): string {
  const overview = deriveWorkspaceOverview(state)
  const facts: string[] = []

  if (state.activeAreaName) {
    facts.push(`khu vườn "${state.activeAreaName}"`)
  }

  // ONLY include condition measurements when valid & NOT stale
  if (
    overview.condition.isValidForAi &&
    state.conditionSummary &&
    state.conditionSummary.cropSlug === state.publishedCropSlug
  ) {
    const cs = state.conditionSummary
    const unitLabel = formatSalinityUnitLabel(cs.salinityUnit, true)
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
