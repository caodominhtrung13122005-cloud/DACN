export type SouthernAreaUnit = 'm2' | 'ha' | 'cong_nho' | 'cong_lon'

export type PlantingMode = 'orchard' | 'rice'

export type SeasonCycleMode = 'short_cycle' | 'orchard_flower' | 'orchard_full'

export type ValidationStatus = 'empty' | 'invalid_input' | 'valid'

export const CUSTOM_CROP_SLUG = 'custom'

export const SQM_PER_UNIT: Record<SouthernAreaUnit, number> = {
  m2: 1,
  ha: 10000,
  cong_nho: 1000, // Công tầm nhỏ: 1.000 m² (1 ha = 10 công tầm nhỏ)
  cong_lon: 1296, // Công tầm lớn ĐBSCL: 36m × 36m = 1.296 m² (1 ha ≈ 7,716 công tầm lớn)
}

export const AREA_UNIT_LABELS: Record<SouthernAreaUnit, { label: string; shortLabel: string; note: string }> = {
  cong_lon: {
    label: 'Công tầm lớn (1.296 m²)',
    shortLabel: 'công tầm lớn',
    note: 'Chuẩn phổ biến tại ĐBSCL (36 m × 36 m)',
  },
  cong_nho: {
    label: 'Công tầm nhỏ (1.000 m²)',
    shortLabel: 'công tầm nhỏ',
    note: '10 công tầm nhỏ = 1 ha',
  },
  ha: {
    label: 'Hecta (10.000 m²)',
    shortLabel: 'ha',
    note: 'Đơn vị chuẩn hóa khi khai báo vùng trồng',
  },
  m2: {
    label: 'Mét vuông (m²)',
    shortLabel: 'm²',
    note: 'Đơn vị đo trực tiếp trên thực địa',
  },
}

export interface ParsedNumberResult {
  status: ValidationStatus
  value: number | null
}

/**
 * Parse raw numeric input (supports both Vietnamese comma and dot decimal separators).
 * Strictly distinguishes empty input vs malformed / non-finite values.
 */
export function parseNumericInput(raw: string | number | null | undefined): ParsedNumberResult {
  if (raw === null || raw === undefined) {
    return { status: 'empty', value: null }
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { status: 'invalid_input', value: null }
    }
    return { status: 'valid', value: raw }
  }

  const trimmed = raw.trim()
  if (trimmed === '') {
    return { status: 'empty', value: null }
  }

  const normalized = trimmed.replace(/\s+/g, '').replace(',', '.')
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(normalized)) {
    return { status: 'invalid_input', value: null }
  }

  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) {
    return { status: 'invalid_input', value: null }
  }

  return { status: 'valid', value: parsed }
}

/**
 * Parse Vietnamese integer / VND currency inputs safely:
 * - Accepts plain integers (`28000`, `0`, `120`), dot-grouped thousands (`28.000`, `8.500.000`),
 *   and space-grouped thousands (`28 000`, `8 500 000`).
 * - Strictly rejects decimals (`12,5`, `12.5`, `0.125`), malformed groupings (`28.00`),
 *   NaN, Infinity, or values exceeding Number.MAX_SAFE_INTEGER.
 */
export function parseViIntegerInput(raw: string | number | null | undefined): ParsedNumberResult {
  if (raw === null || raw === undefined) {
    return { status: 'empty', value: null }
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || !Number.isSafeInteger(raw)) {
      return { status: 'invalid_input', value: null }
    }
    return { status: 'valid', value: raw }
  }

  const trimmed = raw.trim()
  if (trimmed === '') {
    return { status: 'empty', value: null }
  }

  let canonical: string | null = null
  if (/^[+-]?\d+$/.test(trimmed)) {
    canonical = trimmed
  } else if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+$/.test(trimmed)) {
    canonical = trimmed.replace(/\./g, '')
  } else if (/^[+-]?[1-9]\d{0,2}(\s+\d{3})+$/.test(trimmed)) {
    canonical = trimmed.replace(/\s+/g, '')
  }

  if (canonical === null) {
    return { status: 'invalid_input', value: null }
  }

  const parsed = Number(canonical)
  if (!Number.isFinite(parsed) || !Number.isSafeInteger(parsed)) {
    return { status: 'invalid_input', value: null }
  }

  return { status: 'valid', value: parsed }
}

/**
 * Parse Vietnamese decimal-capable agricultural calculator inputs (Cách A):
 * - Full VN grouping + decimal: `1.250,5` -> `1250.5`, `1 250,5` -> `1250.5`
 * - Dot/space thousands groups (MUST start with [1-9] so `0.125` stays `0.125`):
 *   `6.000` -> `6000`, `2.000` -> `2000`, `8.500.000` -> `8500000`, `6 000` -> `6000`
 * - Decimal with `,` or `.`: `1,5` -> `1.5`, `1.5` -> `1.5`, `0.125` -> `0.125`, `0,125` -> `0.125`
 * - Never touches pH or salinity `parseNumericInput`.
 */
export function parseViDecimalInput(raw: string | number | null | undefined): ParsedNumberResult {
  if (raw === null || raw === undefined) {
    return { status: 'empty', value: null }
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { status: 'invalid_input', value: null }
    }
    return { status: 'valid', value: raw }
  }

  const trimmed = raw.trim()
  if (trimmed === '') {
    return { status: 'empty', value: null }
  }

  let canonical: string | null = null
  if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+,\d+$/.test(trimmed)) {
    canonical = trimmed.replace(/\./g, '').replace(',', '.')
  } else if (/^[+-]?[1-9]\d{0,2}(\s+\d{3})+(,\d+)?$/.test(trimmed)) {
    canonical = trimmed.replace(/\s+/g, '').replace(',', '.')
  } else if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+$/.test(trimmed)) {
    canonical = trimmed.replace(/\./g, '')
  } else if (/^[+-]?(\d+([.,]\d+)?|[.,]\d+)$/.test(trimmed)) {
    canonical = trimmed.replace(',', '.')
  }

  if (canonical === null) {
    return { status: 'invalid_input', value: null }
  }

  const parsed = Number(canonical)
  if (!Number.isFinite(parsed)) {
    return { status: 'invalid_input', value: null }
  }

  return { status: 'valid', value: parsed }
}

export interface ConvertedAreaResult {
  sqm: number
  ha: number
  congNho: number
  congLon: number
}

export interface AreaConversionOutcome {
  status: ValidationStatus
  data: ConvertedAreaResult | null
  errorMessage: string | null
}

/**
 * Evaluate and convert a Southern Vietnam area measurement without imposing arbitrary agronomic ceilings.
 * Only rejects mathematical invalidity (empty, non-finite, <= 0, or JS overflow).
 */
export function evaluateSouthernArea(
  rawValue: string | number | null | undefined,
  fromUnit: SouthernAreaUnit
): AreaConversionOutcome {
  const parsed = parseViDecimalInput(rawValue)
  if (parsed.status === 'empty') {
    return { status: 'empty', data: null, errorMessage: null }
  }
  if (parsed.status === 'invalid_input' || parsed.value === null) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá trị diện tích không hợp lệ. Vui lòng nhập số dương.',
    }
  }
  if (parsed.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Diện tích phải lớn hơn 0.',
    }
  }

  const sqm = parsed.value * SQM_PER_UNIT[fromUnit]
  if (!Number.isFinite(sqm) || sqm <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá trị diện tích vượt ngoài phạm vi tính toán số học.',
    }
  }

  return {
    status: 'valid',
    data: {
      sqm,
      ha: sqm / SQM_PER_UNIT.ha,
      congNho: sqm / SQM_PER_UNIT.cong_nho,
      congLon: sqm / SQM_PER_UNIT.cong_lon,
    },
    errorMessage: null,
  }
}

/**
 * Backward-compatible area converter used by existing FarmingToolsPage.
 */
export function convertSouthernArea(value: number, fromUnit: SouthernAreaUnit): ConvertedAreaResult | null {
  const outcome = evaluateSouthernArea(value, fromUnit)
  return outcome.status === 'valid' ? outcome.data : null
}

/**
 * Format small or large area numbers adaptively so small areas (e.g. 50 m² = 0.005 ha)
 * NEVER round down to "0,00 ha".
 */
export function formatAreaValueVi(value: number, unit: SouthernAreaUnit): string {
  if (!Number.isFinite(value)) return '0'
  if (value === 0) return '0'

  if (unit === 'm2') {
    const digits = value < 10 ? 2 : value < 100 ? 1 : 0
    return value.toLocaleString('vi-VN', { maximumFractionDigits: digits })
  }

  const absVal = Math.abs(value)
  if (absVal < 0.0001) {
    return value.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
  }
  if (absVal < 0.01) {
    return value.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
  }
  if (absVal < 1) {
    return value.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
  }
  return value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
}

export interface ProductionAreaPrefillParams {
  area_value: string
  area_unit: 'm2' | 'ha'
}

/**
 * Build URL prefill parameters for /farmer/production-areas/new (Bug #8 fix).
 * Uses m² when area < 100 m² so small plots are never rounded to 0.00 ha.
 */
export function buildProductionAreaPrefillParams(areaSqm: number): ProductionAreaPrefillParams | null {
  if (!Number.isFinite(areaSqm) || areaSqm <= 0) return null

  if (areaSqm < 100) {
    const roundedM2 = Number(areaSqm.toFixed(2))
    return {
      area_value: String(roundedM2),
      area_unit: 'm2',
    }
  }

  const ha = areaSqm / SQM_PER_UNIT.ha
  const roundedHa = Number(ha.toFixed(4))
  return {
    area_value: String(roundedHa),
    area_unit: 'ha',
  }
}

// ---------------------------------------------------------------------------
// Module 1: Planting Design (Orchard & Rice) + 2D SVG Data Model
// ---------------------------------------------------------------------------

export interface PlantingModeSwitchState {
  mode: PlantingMode
  canalLossPercent: string
  lastOrchardCanalLossPercent: string
}

/**
 * Pure helper for switching between orchard and rice modes (Bug #6).
 * Switching to rice defaults canal loss to 0% while remembering the previous orchard canal loss.
 */
export function switchPlantingModeState(
  current: PlantingModeSwitchState,
  nextMode: PlantingMode
): PlantingModeSwitchState {
  if (current.mode === nextMode) return current

  if (nextMode === 'rice') {
    return {
      mode: 'rice',
      canalLossPercent: '0',
      lastOrchardCanalLossPercent: current.canalLossPercent || current.lastOrchardCanalLossPercent || '20',
    }
  }

  return {
    mode: 'orchard',
    canalLossPercent: current.lastOrchardCanalLossPercent || '20',
    lastOrchardCanalLossPercent: current.lastOrchardCanalLossPercent || '20',
  }
}

export interface OrchardSeedInput {
  areaSqm: number
  rowSpacingM: number
  plantSpacingM: number
  canalLossPercent: number
  reservePercent: number
}

export interface OrchardSeedResult {
  effectiveAreaSqm: number
  effectiveAreaHa: number
  spacingAreaSqm: number
  usableRatio: number
  basePlants: number
  reservePlants: number
  totalPlants: number
  plantsPerHa: number
  plantsPerCongLon: number
  plantsPerCongNho: number
  isZeroPlantResult: boolean
}

export interface OrchardDesignOutcome {
  status: ValidationStatus
  data: OrchardSeedResult | null
  errors: Record<string, string>
}

export function evaluateOrchardDesign(input: {
  areaSqm: string | number | null | undefined
  rowSpacingM: string | number | null | undefined
  plantSpacingM: string | number | null | undefined
  canalLossPercent: string | number | null | undefined
  reservePercent: string | number | null | undefined
}): OrchardDesignOutcome {
  const errors: Record<string, string> = {}

  const area = parseNumericInput(input.areaSqm)
  const row = parseNumericInput(input.rowSpacingM)
  const plant = parseNumericInput(input.plantSpacingM)
  const canal = parseNumericInput(input.canalLossPercent)
  const reserve = parseNumericInput(input.reservePercent)

  if (area.status === 'empty' && row.status === 'empty' && plant.status === 'empty') {
    return { status: 'empty', data: null, errors }
  }

  if (area.status !== 'valid' || area.value === null || area.value <= 0) {
    errors.areaSqm = 'Diện tích phải là số dương lớn hơn 0.'
  }
  if (row.status !== 'valid' || row.value === null || row.value <= 0) {
    errors.rowSpacingM = 'Khoảng cách hàng phải lớn hơn 0 m.'
  }
  if (plant.status !== 'valid' || plant.value === null || plant.value <= 0) {
    errors.plantSpacingM = 'Khoảng cách cây phải lớn hơn 0 m.'
  }

  // Empty canal loss or reserve defaults cleanly to 0%; negative or >=100% canal loss is mathematically invalid
  const canalVal = canal.status === 'empty' ? 0 : canal.value
  if (canal.status === 'invalid_input' || canalVal === null || canalVal < 0 || canalVal >= 100) {
    errors.canalLossPercent = 'Tỷ lệ trừ mương/lối đi phải từ 0% đến dưới 100%.'
  }

  const reserveVal = reserve.status === 'empty' ? 0 : reserve.value
  if (reserve.status === 'invalid_input' || reserveVal === null || reserveVal < 0) {
    errors.reservePercent = 'Tỷ lệ giống dự phòng không được nhỏ hơn 0%.'
  }

  if (Object.keys(errors).length > 0) {
    return { status: 'invalid_input', data: null, errors }
  }

  const areaSqm = area.value as number
  const rowSpacingM = row.value as number
  const plantSpacingM = plant.value as number
  const safeCanal = canalVal as number
  const safeReserve = reserveVal as number

  const usableRatio = 1 - safeCanal / 100
  const effectiveAreaSqm = Number((areaSqm * usableRatio).toFixed(9))
  const effectiveAreaHa = effectiveAreaSqm / SQM_PER_UNIT.ha
  const spacingAreaSqm = Number((rowSpacingM * plantSpacingM).toFixed(9))
  if (!Number.isFinite(effectiveAreaSqm) || !Number.isFinite(spacingAreaSqm) || spacingAreaSqm <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errors: {
        rowSpacingM: 'Giá trị vượt ngoài phạm vi tính toán số học.',
      },
    }
  }
  const basePlants = Math.floor(Number((effectiveAreaSqm / spacingAreaSqm).toFixed(9)))
  const totalPlants =
    basePlants === 0 ? 0 : Math.ceil(Number((basePlants * (1 + safeReserve / 100)).toFixed(9)))
  if (
    !Number.isFinite(basePlants) ||
    !Number.isFinite(totalPlants) ||
    totalPlants > Number.MAX_SAFE_INTEGER
  ) {
    return {
      status: 'invalid_input',
      data: null,
      errors: {
        areaSqm: 'Kết quả vượt ngoài phạm vi tính toán số học an toàn.',
      },
    }
  }
  const reservePlants = Math.max(0, totalPlants - basePlants)
  const plantsPerHa = Math.floor(Number(((SQM_PER_UNIT.ha * usableRatio) / spacingAreaSqm).toFixed(9)))
  const plantsPerCongLon = Math.floor(
    Number(((SQM_PER_UNIT.cong_lon * usableRatio) / spacingAreaSqm).toFixed(9))
  )
  const plantsPerCongNho = Math.floor(
    Number(((SQM_PER_UNIT.cong_nho * usableRatio) / spacingAreaSqm).toFixed(9))
  )

  return {
    status: 'valid',
    data: {
      effectiveAreaSqm,
      effectiveAreaHa,
      spacingAreaSqm,
      usableRatio,
      basePlants,
      reservePlants,
      totalPlants,
      plantsPerHa,
      plantsPerCongLon,
      plantsPerCongNho,
      isZeroPlantResult: basePlants === 0,
    },
    errors: {},
  }
}

/**
 * Backward-compatible orchard seed calculator.
 */
export function calculateOrchardSeeds(input: OrchardSeedInput): OrchardSeedResult | null {
  const outcome = evaluateOrchardDesign(input)
  return outcome.status === 'valid' ? outcome.data : null
}

export interface RiceSeedResult {
  areaSqm: number
  effectiveAreaSqm: number
  areaHa: number
  effectiveAreaHa: number
  usableRatio: number
  baseKg: number
  reserveKg: number
  totalKg: number
  kgPerCongLon: number
  kgPerCongNho: number
}

export interface RiceDesignOutcome {
  status: ValidationStatus
  data: RiceSeedResult | null
  errors: Record<string, string>
}

export function evaluateRiceDesign(input: {
  areaSqm: string | number | null | undefined
  seedRateKgPerHa: string | number | null | undefined
  reservePercent: string | number | null | undefined
  canalLossPercent?: string | number | null | undefined
}): RiceDesignOutcome {
  const errors: Record<string, string> = {}

  const area = parseNumericInput(input.areaSqm)
  const rate = parseNumericInput(input.seedRateKgPerHa)
  const reserve = parseNumericInput(input.reservePercent)
  const canal = parseNumericInput(input.canalLossPercent ?? 0)

  if (area.status === 'empty' && rate.status === 'empty') {
    return { status: 'empty', data: null, errors }
  }

  if (area.status !== 'valid' || area.value === null || area.value <= 0) {
    errors.areaSqm = 'Diện tích phải là số dương lớn hơn 0.'
  }
  if (rate.status !== 'valid' || rate.value === null || rate.value <= 0) {
    errors.seedRateKgPerHa = 'Lượng giống gieo sạ (kg/ha) phải lớn hơn 0.'
  }

  const canalVal = canal.status === 'empty' ? 0 : canal.value
  if (canal.status === 'invalid_input' || canalVal === null || canalVal < 0 || canalVal >= 100) {
    errors.canalLossPercent = 'Tỷ lệ trừ bờ/mương phải từ 0% đến dưới 100%.'
  }

  const reserveVal = reserve.status === 'empty' ? 0 : reserve.value
  if (reserve.status === 'invalid_input' || reserveVal === null || reserveVal < 0) {
    errors.reservePercent = 'Tỷ lệ giống dự phòng không được nhỏ hơn 0%.'
  }

  if (Object.keys(errors).length > 0) {
    return { status: 'invalid_input', data: null, errors }
  }

  const areaSqm = area.value as number
  const seedRateKgPerHa = rate.value as number
  const safeCanal = canalVal as number
  const safeReserve = reserveVal as number

  const usableRatio = 1 - safeCanal / 100
  const areaHa = areaSqm / SQM_PER_UNIT.ha
  const effectiveAreaSqm = areaSqm * usableRatio
  const effectiveAreaHa = effectiveAreaSqm / SQM_PER_UNIT.ha
  const baseKg = effectiveAreaHa * seedRateKgPerHa
  const totalKg = baseKg * (1 + safeReserve / 100)
  const reserveKg = Math.max(0, totalKg - baseKg)
  const kgPerCongLon = (seedRateKgPerHa * usableRatio * SQM_PER_UNIT.cong_lon) / SQM_PER_UNIT.ha
  const kgPerCongNho = (seedRateKgPerHa * usableRatio * SQM_PER_UNIT.cong_nho) / SQM_PER_UNIT.ha

  return {
    status: 'valid',
    data: {
      areaSqm,
      effectiveAreaSqm,
      areaHa,
      effectiveAreaHa,
      usableRatio,
      baseKg,
      reserveKg,
      totalKg,
      kgPerCongLon,
      kgPerCongNho,
    },
    errors: {},
  }
}

/**
 * Backward-compatible rice seed calculator (defaults canalLossPercent to 0%).
 */
export function calculateRiceSeeds(
  areaSqm: number,
  seedRateKgPerHa: number,
  reservePercent: number,
  canalLossPercent = 0
): RiceSeedResult | null {
  const outcome = evaluateRiceDesign({
    areaSqm,
    seedRateKgPerHa,
    reservePercent,
    canalLossPercent,
  })
  return outcome.status === 'valid' ? outcome.data : null
}

export interface Planting2DPlantPoint {
  id: string
  rowIndex: number
  colIndex: number
  xPercent: number
  yPercent: number
}

export interface Planting2DSvgModel {
  status: 'empty' | 'invalid' | 'zero_plants' | 'ready'
  mode: PlantingMode
  showPlants: boolean
  canalBandRatio: number
  rows: number
  cols: number
  displayedPlants: number
  actualTotalPlants: number
  isRepresentativeSample: boolean
  plants: Planting2DPlantPoint[]
  riceStripCount: number
  rowSpacingM: number | null
  plantSpacingM: number | null
  seedRateKgPerHa: number | null
  statusMessage: string
}

const MAX_SVG_PREVIEW_ROWS = 6
const MAX_SVG_PREVIEW_COLS = 8

/**
 * Prepare reactive 2D SVG diagram data for GĐ7.3.
 * Guarantees ZERO fake plants when result is 0 plants or input is empty/invalid.
 */
export function buildPlanting2DModel(params: {
  mode: PlantingMode
  orchardOutcome?: OrchardDesignOutcome | null
  riceOutcome?: RiceDesignOutcome | null
  rowSpacingM?: number | null
  plantSpacingM?: number | null
  seedRateKgPerHa?: number | null
}): Planting2DSvgModel {
  const { mode } = params

  if (mode === 'orchard') {
    const outcome = params.orchardOutcome
    if (!outcome || outcome.status === 'empty') {
      return {
        status: 'empty',
        mode,
        showPlants: false,
        canalBandRatio: 0,
        rows: 0,
        cols: 0,
        displayedPlants: 0,
        actualTotalPlants: 0,
        isRepresentativeSample: false,
        plants: [],
        riceStripCount: 0,
        rowSpacingM: null,
        plantSpacingM: null,
        seedRateKgPerHa: null,
        statusMessage: 'Nhập diện tích và khoảng cách trồng để hiển thị sơ đồ minh họa 2D.',
      }
    }

    if (outcome.status === 'invalid_input' || !outcome.data) {
      return {
        status: 'invalid',
        mode,
        showPlants: false,
        canalBandRatio: 0,
        rows: 0,
        cols: 0,
        displayedPlants: 0,
        actualTotalPlants: 0,
        isRepresentativeSample: false,
        plants: [],
        riceStripCount: 0,
        rowSpacingM: null,
        plantSpacingM: null,
        seedRateKgPerHa: null,
        statusMessage: 'Thông số chưa hợp lệ — không tạo sơ đồ cây trồng.',
      }
    }

    const { basePlants, totalPlants, usableRatio, effectiveAreaSqm, spacingAreaSqm } = outcome.data
    const canalBandRatio = Number((1 - usableRatio).toFixed(4))

    if (basePlants <= 0 || totalPlants <= 0) {
      return {
        status: 'zero_plants',
        mode,
        showPlants: false,
        canalBandRatio,
        rows: 0,
        cols: 0,
        displayedPlants: 0,
        actualTotalPlants: 0,
        isRepresentativeSample: false,
        plants: [],
        riceStripCount: 0,
        rowSpacingM: params.rowSpacingM ?? null,
        plantSpacingM: params.plantSpacingM ?? null,
        seedRateKgPerHa: null,
        statusMessage: `Diện tích hữu dụng (${formatAreaValueVi(effectiveAreaSqm, 'm2')} m²) nhỏ hơn 1 ô trồng (${formatViNumber(spacingAreaSqm, 2)} m²), kết quả bằng 0 cây.`,
      }
    }

    const rowSpacing = params.rowSpacingM && params.rowSpacingM > 0 ? params.rowSpacingM : Math.sqrt(spacingAreaSqm)
    const plantSpacing = params.plantSpacingM && params.plantSpacingM > 0 ? params.plantSpacingM : Math.sqrt(spacingAreaSqm)
    const sideLength = Math.sqrt(effectiveAreaSqm)
    const estimatedRows = Math.max(1, Math.round(sideLength / rowSpacing))
    const estimatedCols = Math.max(1, Math.round(sideLength / plantSpacing))

    const previewRows = Math.min(MAX_SVG_PREVIEW_ROWS, estimatedRows)
    const previewCols = Math.min(MAX_SVG_PREVIEW_COLS, estimatedCols)
    const maxCells = previewRows * previewCols
    const targetCount = Math.min(basePlants, maxCells)

    const plants: Planting2DPlantPoint[] = []
    for (let r = 0; r < previewRows && plants.length < targetCount; r += 1) {
      for (let c = 0; c < previewCols && plants.length < targetCount; c += 1) {
        plants.push({
          id: `plant-${r}-${c}`,
          rowIndex: r,
          colIndex: c,
          xPercent: Number((((c + 0.5) / previewCols) * 100).toFixed(2)),
          yPercent: Number((((r + 0.5) / previewRows) * 100).toFixed(2)),
        })
      }
    }

    const isRepresentativeSample = basePlants > plants.length
    return {
      status: 'ready',
      mode,
      showPlants: true,
      canalBandRatio,
      rows: previewRows,
      cols: previewCols,
      displayedPlants: plants.length,
      actualTotalPlants: totalPlants,
      isRepresentativeSample,
      plants,
      riceStripCount: 0,
      rowSpacingM: rowSpacing,
      plantSpacingM: plantSpacing,
      seedRateKgPerHa: null,
      statusMessage: isRepresentativeSample
        ? `Minh họa tỷ lệ lưới trồng (${plants.length} điểm đại diện cho ${formatViNumber(basePlants, 0)} cây chính / ${formatViNumber(totalPlants, 0)} cây gồm dự phòng).`
        : `Hiển thị đúng ${plants.length} vị trí cây theo diện tích hữu dụng hiện tại.`,
    }
  }

  // Rice mode (sowing strips, zero orchard dots)
  const riceOutcome = params.riceOutcome
  if (!riceOutcome || riceOutcome.status === 'empty') {
    return {
      status: 'empty',
      mode: 'rice',
      showPlants: false,
      canalBandRatio: 0,
      rows: 0,
      cols: 0,
      displayedPlants: 0,
      actualTotalPlants: 0,
      isRepresentativeSample: false,
      plants: [],
      riceStripCount: 0,
      rowSpacingM: null,
      plantSpacingM: null,
      seedRateKgPerHa: null,
      statusMessage: 'Nhập diện tích và lượng giống gieo sạ (kg/ha) để minh họa mặt ruộng lúa.',
    }
  }

  if (riceOutcome.status === 'invalid_input' || !riceOutcome.data) {
    return {
      status: 'invalid',
      mode: 'rice',
      showPlants: false,
      canalBandRatio: 0,
      rows: 0,
      cols: 0,
      displayedPlants: 0,
      actualTotalPlants: 0,
      isRepresentativeSample: false,
      plants: [],
      riceStripCount: 0,
      rowSpacingM: null,
      plantSpacingM: null,
      seedRateKgPerHa: null,
      statusMessage: 'Thông số ruộng lúa chưa hợp lệ.',
    }
  }

  const canalBandRatio = Number((1 - riceOutcome.data.usableRatio).toFixed(4))
  const rate = params.seedRateKgPerHa ?? 0
  const riceStripCount = rate > 0 ? Math.min(12, Math.max(4, Math.round(rate / 15))) : 6

  return {
    status: 'ready',
    mode: 'rice',
    showPlants: false,
    canalBandRatio,
    rows: riceStripCount,
    cols: 1,
    displayedPlants: 0,
    actualTotalPlants: 0,
    isRepresentativeSample: true,
    plants: [],
    riceStripCount,
    rowSpacingM: null,
    plantSpacingM: null,
    seedRateKgPerHa: rate > 0 ? rate : null,
    statusMessage: `Minh họa luống sạ hàng lúa nước (${formatViNumber(riceOutcome.data.totalKg, 1)} kg giống trên ${formatAreaValueVi(riceOutcome.data.effectiveAreaHa, 'ha')} ha hữu dụng).`,
  }
}

// ---------------------------------------------------------------------------
// Date Utilities & Validation
// ---------------------------------------------------------------------------

export function isValidIsoDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return false
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function addDaysToIso(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate) || !Number.isFinite(days)) return ''
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + Math.round(days))
  const yyyy = dt.getUTCFullYear()
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function diffDaysBetweenIso(fromIso: string, toIso: string): number | null {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) return null
  const [y1, m1, d1] = fromIso.split('-').map(Number)
  const [y2, m2, d2] = toIso.split('-').map(Number)
  const t1 = Date.UTC(y1, m1 - 1, d1)
  const t2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((t2 - t1) / 86400000)
}

export function formatIsoToViDate(isoDate: string): string {
  if (!isoDate) return '—'
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export interface SeasonDateOrderValidation {
  valid: boolean
  errors: Record<string, string>
}

/**
 * Validate StoreCropSeasonRequest date ordering: start_date <= expected_harvest_start <= expected_harvest_end.
 */
export function validateSeasonDateOrder(
  startDateIso: string,
  expectedHarvestStartIso: string,
  expectedHarvestEndIso: string
): SeasonDateOrderValidation {
  const errors: Record<string, string> = {}

  if (!isValidIsoDate(startDateIso)) {
    errors.startDate = 'Ngày bắt đầu mùa vụ không hợp lệ.'
  }
  if (!isValidIsoDate(expectedHarvestStartIso)) {
    errors.expectedHarvestStart = 'Ngày dự kiến bắt đầu thu hoạch không hợp lệ.'
  }
  if (!isValidIsoDate(expectedHarvestEndIso)) {
    errors.expectedHarvestEnd = 'Ngày dự kiến kết thúc thu hoạch không hợp lệ.'
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors }
  }

  if (expectedHarvestStartIso < startDateIso) {
    errors.expectedHarvestStart = 'Ngày bắt đầu thu hoạch phải bằng hoặc sau ngày bắt đầu mùa vụ.'
  }
  if (expectedHarvestEndIso < expectedHarvestStartIso) {
    errors.expectedHarvestEnd = 'Ngày kết thúc thu hoạch phải bằng hoặc sau ngày bắt đầu thu hoạch.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  }
}

// ---------------------------------------------------------------------------
// Module 2: Season Planner (MySQL growth_stages, cycleMode, Custom Crop, Checklist)
// ---------------------------------------------------------------------------

export interface CropCycleMetadata {
  slug: string
  isPerennial: boolean
  defaultCycleMode: SeasonCycleMode
  /** Stage order_index in MySQL crop_growth_stages where the flowering/fruiting season begins. */
  flowerStartOrderIndex: number
  fullCycleNote: string
  flowerCycleNote: string
}

/**
 * Verified cycle mode mapping aligned 1-to-1 with the 10 published MySQL crops & crop_growth_stages.
 */
export const CROP_CYCLE_METADATA: Record<string, CropCycleMetadata> = {
  'lua-nuoc': {
    slug: 'lua-nuoc',
    isPerennial: false,
    defaultCycleMode: 'short_cycle',
    flowerStartOrderIndex: 1,
    fullCycleNote: 'Chu kỳ ngắn ngày theo mốc ngày sau sạ (QĐ 145/QĐ-TT-CLT).',
    flowerCycleNote: 'Chu kỳ ngắn ngày theo mốc ngày sau sạ (QĐ 145/QĐ-TT-CLT).',
  },
  xoai: {
    slug: 'xoai',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 3,
    fullCycleNote: 'Toàn chu kỳ vụ năm từ phục hồi sau thu hoạch/tạo tán đến chín thu hoạch (QĐ 115/QĐ-TT-VPPN). Với vườn trồng mới kiến thiết, nhà vườn tự điều chỉnh thời điểm bắt đầu mang trái theo tuổi vườn.',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ giai đoạn Phân hóa mầm hoa & Trổ bông (QĐ 115/QĐ-TT-VPPN).',
  },
  'sau-rieng': {
    slug: 'sau-rieng',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 3,
    fullCycleNote: 'Toàn chu kỳ chăm sóc từ phục hồi vườn/ra cơi đọt đến thu hoạch (QĐ 116/QĐ-TT-VPPN). Số ngày từng giai đoạn phụ thuộc giống và sức cây.',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ Phân hóa mầm hoa, Ra hoa & Tỉa hoa (QĐ 116 & QĐ 362).',
  },
  'buoi-da-xanh': {
    slug: 'buoi-da-xanh',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 3,
    fullCycleNote: 'Toàn chu kỳ chăm sóc vườn Bưởi da xanh từ phục hồi sau thu hoạch đến thu hoạch (SOFRI).',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ Ra hoa, Đậu trái & Tuyển trái (SOFRI).',
  },
  'chom-chom': {
    slug: 'chom-chom',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 2,
    fullCycleNote: 'Toàn chu kỳ chăm sóc vườn Chôm chôm từ tỉa cành nuôi đọt đến thu hoạch (SOFRI).',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ Xiết nước phân hóa mầm hoa & Trổ bông (20–30 ngày theo SOFRI).',
  },
  'mit-thai': {
    slug: 'mit-thai',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 2,
    fullCycleNote: 'Toàn chu kỳ chăm sóc vườn Mít Thái từ phục hồi sau thu hoạch đến thu hoạch (SOFRI).',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ Ra bông & Tuyển trái (SOFRI).',
  },
  nhan: {
    slug: 'nhan',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 2,
    fullCycleNote: 'Toàn chu kỳ chăm sóc vườn Nhãn từ tỉa cành nuôi đọt đến thu hoạch (SOFRI).',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ Xử lý ra hoa & Trổ bông (SOFRI).',
  },
  'thanh-long': {
    slug: 'thanh-long',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 2,
    fullCycleNote: 'Toàn chu kỳ chăm sóc Thanh long từ vệ sinh vườn/tỉa cành đến thu hoạch (QĐ 304/QĐ-TT-CCN).',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ Ra nụ, Xử lý trái vụ & Thụ phấn (giai đoạn nuôi trái 28–35 ngày sau nở hoa theo SOFRI).',
  },
  'dua-xiem': {
    slug: 'dua-xiem',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 3,
    fullCycleNote: 'Toàn chu kỳ chăm sóc vườn Dừa xiêm (bồi bùn, quản lý sinh học và thu hoạch định kỳ theo NAEC & SOFRI).',
    flowerCycleNote: 'Chu kỳ thu hoạch định kỳ tập trung vào giai đoạn Nuôi buồng & Thu hoạch dừa uống nước (20–30 ngày/lứa buồng).',
  },
  'cam-sanh': {
    slug: 'cam-sanh',
    isPerennial: true,
    defaultCycleMode: 'orchard_flower',
    flowerStartOrderIndex: 3,
    fullCycleNote: 'Toàn chu kỳ chăm sóc vườn Cam sành từ phục hồi bộ rễ đến thu hoạch (SOFRI).',
    flowerCycleNote: 'Chu kỳ ra hoa – nuôi trái bắt đầu từ Ra hoa, Đậu trái & Nuôi trái (SOFRI).',
  },
}

export function getCropCycleMetadata(cropSlug: string): CropCycleMetadata | null {
  return CROP_CYCLE_METADATA[cropSlug] ?? null
}

export function getSupportedCycleModes(cropSlug: string): SeasonCycleMode[] {
  if (cropSlug === CUSTOM_CROP_SLUG) {
    return ['short_cycle']
  }
  const meta = CROP_CYCLE_METADATA[cropSlug]
  if (!meta) return ['short_cycle']
  return meta.isPerennial ? ['orchard_flower', 'orchard_full'] : ['short_cycle']
}

export type ParsedStageDurationRule =
  | {
      kind: 'days_after_sowing'
      startOffsetDays: number
      endOffsetDays: number
      rawText: string
    }
  | {
      kind: 'duration_days'
      minDays: number
      maxDays: number
      midpointDays: number
      rawText: string
    }
  | {
      kind: 'qualitative_reference'
      rawText: string
    }

/**
 * Parse real MySQL `crop_growth_stages.approximate_duration_days` text truthfully.
 * Never fabricates numeric day counts from qualitative phrases like "Theo sức cây từng vườn".
 */
export function parseStageDurationRule(rawText?: string | null): ParsedStageDurationRule {
  const cleaned = (rawText ?? '').trim()
  if (!cleaned) {
    return { kind: 'qualitative_reference', rawText: 'Theo giống và điều kiện vườn' }
  }

  // Case 1: "Trước sạ - 10 ngày sau sạ"
  const preSowMatch = cleaned.match(/trước\s*sạ\s*[-–]\s*(\d+)\s*ngày\s*sau\s*sạ/i)
  if (preSowMatch) {
    return {
      kind: 'days_after_sowing',
      startOffsetDays: 0,
      endOffsetDays: Number(preSowMatch[1]),
      rawText: cleaned,
    }
  }

  // Case 2: "15 - 40 ngày sau sạ"
  const dasMatch = cleaned.match(/(\d+)\s*[-–]\s*(\d+)\s*ngày\s*sau\s*sạ/i)
  if (dasMatch) {
    return {
      kind: 'days_after_sowing',
      startOffsetDays: Number(dasMatch[1]),
      endOffsetDays: Number(dasMatch[2]),
      rawText: cleaned,
    }
  }

  // Case 3: Exclude recurring multi-month intervals or vague phrases that mention months/years
  if (/(tháng|năm)/i.test(cleaned)) {
    return { kind: 'qualitative_reference', rawText: cleaned }
  }

  // Case 4: Verified day-range durations (e.g. "30 - 45 ngày", "20 - 30 ngày (tùy giống và đất)", "28 - 35 ngày sau nở hoa", "20 - 30 ngày/lứa buồng")
  const dayRangeMatch = cleaned.match(/(\d+)\s*[-–]\s*(\d+)\s*ngày/i)
  if (dayRangeMatch) {
    const minDays = Number(dayRangeMatch[1])
    const maxDays = Number(dayRangeMatch[2])
    if (Number.isFinite(minDays) && Number.isFinite(maxDays) && minDays > 0 && maxDays >= minDays) {
      return {
        kind: 'duration_days',
        minDays,
        maxDays,
        midpointDays: Math.round((minDays + maxDays) / 2),
        rawText: cleaned,
      }
    }
  }

  return { kind: 'qualitative_reference', rawText: cleaned }
}

export interface StageInputLike {
  order_index: number
  stage_name: string
  approximate_duration_days?: string | null
  key_care_tasks?: string[]
  sensitive_issues?: string[]
}

export type MilestoneDateBasis =
  | 'anchor_start'
  | 'verified_source'
  | 'reference_unscheduled'
  | 'reference_harvest_anchor'
  | 'platform_recommendation'
  | 'user_custom'

export interface VerifiedSeasonMilestone {
  key: string
  orderIndex: number
  stageName: string
  durationNote: string
  dateIso: string | null
  minOffsetDays: number | null
  maxOffsetDays: number | null
  dateBasis: MilestoneDateBasis
  isVerifiedTiming: boolean
  needsUserDate: boolean
  keyCareTasks: string[]
  sensitiveIssues: string[]
  isCustomTask: boolean
}

export interface CustomSeasonTaskInput {
  key: string
  title: string
  dateIso: string
  note?: string
}

export interface VerifiedSeasonPlanInput {
  cropSlug: string
  cycleMode: SeasonCycleMode
  startDateIso: string
  expectedHarvestStartIso?: string | null
  expectedHarvestEndIso?: string | null
  stages: StageInputLike[]
  customDateOverrides?: Record<string, string>
  customTasks?: CustomSeasonTaskInput[]
}

export interface VerifiedSeasonPlanResult {
  status: 'invalid_input' | 'ready'
  cropSlug: string
  cycleMode: SeasonCycleMode
  isCustomCrop: boolean
  startDateIso: string
  expectedHarvestStartIso: string | null
  expectedHarvestEndIso: string | null
  harvestTimingBasis: 'verified_source' | 'user_custom' | 'reference_unset'
  listingRecommendStartIso: string | null
  listingRecommendEndIso: string | null
  cycleNote: string
  milestones: VerifiedSeasonMilestone[]
  dateErrors: Record<string, string>
}

/**
 * Build a grounded season timeline from actual MySQL growth_stages and cycleMode (Bug #1 & Bug #2 fix).
 * - NEVER evenly divides totalCycleDays across arbitrary qualitative stages.
 * - Explicitly separates verified source timing vs reference/unscheduled milestones vs user custom dates.
 * - Supports "Cây trồng khác" (custom crop) with user-defined tasks.
 */
export function buildVerifiedSeasonPlan(input: VerifiedSeasonPlanInput): VerifiedSeasonPlanResult {
  const { cropSlug, startDateIso, stages } = input
  const isCustomCrop = cropSlug === CUSTOM_CROP_SLUG
  const meta = getCropCycleMetadata(cropSlug)
  const supportedModes = getSupportedCycleModes(cropSlug)
  const effectiveCycleMode: SeasonCycleMode = supportedModes.includes(input.cycleMode)
    ? input.cycleMode
    : supportedModes[0]

  const overrides = input.customDateOverrides ?? {}

  if (!isValidIsoDate(startDateIso)) {
    return {
      status: 'invalid_input',
      cropSlug,
      cycleMode: effectiveCycleMode,
      isCustomCrop,
      startDateIso,
      expectedHarvestStartIso: null,
      expectedHarvestEndIso: null,
      harvestTimingBasis: 'reference_unset',
      listingRecommendStartIso: null,
      listingRecommendEndIso: null,
      cycleNote: '',
      milestones: [],
      dateErrors: { startDate: 'Ngày bắt đầu mùa vụ không hợp lệ.' },
    }
  }

  // Custom crop ("Cây trồng khác"): purely user-managed tasks, never fabricated
  if (isCustomCrop) {
    const customTasks = input.customTasks ?? []
    const milestones: VerifiedSeasonMilestone[] = customTasks.map((task, idx) => {
      const overridden = overrides[task.key] ?? task.dateIso
      const validDate = isValidIsoDate(overridden) ? overridden : null
      return {
        key: task.key,
        orderIndex: idx + 1,
        stageName: task.title.trim() || `Đầu việc ${idx + 1}`,
        durationNote: task.note?.trim() || 'Đầu việc tự tạo cho cây trồng khác',
        dateIso: validDate,
        minOffsetDays: validDate ? diffDaysBetweenIso(startDateIso, validDate) : null,
        maxOffsetDays: validDate ? diffDaysBetweenIso(startDateIso, validDate) : null,
        dateBasis: validDate ? 'user_custom' : 'reference_unscheduled',
        isVerifiedTiming: false,
        needsUserDate: validDate === null,
        keyCareTasks: [],
        sensitiveIssues: [],
        isCustomTask: true,
      }
    })

    const harvestStart =
      input.expectedHarvestStartIso && isValidIsoDate(input.expectedHarvestStartIso)
        ? input.expectedHarvestStartIso
        : null
    const harvestEnd =
      input.expectedHarvestEndIso && isValidIsoDate(input.expectedHarvestEndIso)
        ? input.expectedHarvestEndIso
        : harvestStart

    const dateErrors =
      harvestStart && harvestEnd
        ? validateSeasonDateOrder(startDateIso, harvestStart, harvestEnd).errors
        : {}

    const hasValidHarvest = Boolean(harvestStart && harvestEnd && Object.keys(dateErrors).length === 0)

    return {
      status: Object.keys(dateErrors).length > 0 ? 'invalid_input' : 'ready',
      cropSlug,
      cycleMode: 'short_cycle',
      isCustomCrop: true,
      startDateIso,
      expectedHarvestStartIso: harvestStart,
      expectedHarvestEndIso: harvestEnd,
      harvestTimingBasis: harvestStart ? 'user_custom' : 'reference_unset',
      listingRecommendStartIso: hasValidHarvest && harvestStart ? addDaysToIso(harvestStart, -30) : null,
      listingRecommendEndIso: hasValidHarvest && harvestStart ? addDaysToIso(harvestStart, -15) : null,
      cycleNote: 'Cây trồng khác chưa có hồ sơ quy trình trong Thư viện MEKAGREEN; nhà vườn chủ động tạo đầu việc và chọn ngày thực tế.',
      milestones,
      dateErrors,
    }
  }

  // Filter real MySQL stages according to cycleMode (Bug #1)
  const sortedStages = [...stages].sort((a, b) => a.order_index - b.order_index)
  const flowerThreshold = meta?.flowerStartOrderIndex ?? 1
  const activeStages =
    effectiveCycleMode === 'orchard_flower'
      ? sortedStages.filter((s) => s.order_index >= flowerThreshold)
      : sortedStages

  const effectiveStages = activeStages.length > 0 ? activeStages : sortedStages

  // Compute grounded dates from verified MySQL stage durations (never linear idx/count splitting)
  let cumulativeMinDays = 0
  let cumulativeMaxDays = 0
  let cumulativeMidDays = 0
  let chainVerified = true

  const milestones: VerifiedSeasonMilestone[] = effectiveStages.map((stage, idx) => {
    const key = `stage-${stage.order_index}`
    const parsedRule = parseStageDurationRule(stage.approximate_duration_days)
    const manualDate = overrides[key]
    const hasValidManual = Boolean(manualDate && isValidIsoDate(manualDate))

    let computedDate: string | null = null
    let minOffset: number | null = null
    let maxOffset: number | null = null
    let basis: MilestoneDateBasis = 'reference_unscheduled'
    let isVerifiedTiming = false

    if (idx === 0) {
      if (parsedRule.kind === 'days_after_sowing') {
        computedDate = addDaysToIso(startDateIso, parsedRule.startOffsetDays)
        minOffset = parsedRule.startOffsetDays
        maxOffset = parsedRule.endOffsetDays
        basis = 'verified_source'
        isVerifiedTiming = true
      } else {
        computedDate = startDateIso
        minOffset = 0
        maxOffset = parsedRule.kind === 'duration_days' ? parsedRule.maxDays : 0
        basis = parsedRule.kind === 'duration_days' ? 'verified_source' : 'anchor_start'
        isVerifiedTiming = parsedRule.kind === 'duration_days'
      }
    } else if (parsedRule.kind === 'days_after_sowing') {
      computedDate = addDaysToIso(startDateIso, parsedRule.startOffsetDays)
      minOffset = parsedRule.startOffsetDays
      maxOffset = parsedRule.endOffsetDays
      basis = 'verified_source'
      isVerifiedTiming = true
    } else if (chainVerified) {
      computedDate = addDaysToIso(startDateIso, cumulativeMidDays)
      minOffset = cumulativeMinDays
      maxOffset = cumulativeMaxDays
      basis = 'verified_source'
      isVerifiedTiming = true
    } else {
      // Previous stage lacked numeric verified days -> do NOT fabricate evenly spaced dates
      computedDate = null
      minOffset = null
      maxOffset = null
      basis = 'reference_unscheduled'
      isVerifiedTiming = false
    }

    // Advance cumulative offsets ONLY when current stage has verified numeric duration
    if (parsedRule.kind === 'duration_days') {
      cumulativeMinDays += parsedRule.minDays
      cumulativeMaxDays += parsedRule.maxDays
      cumulativeMidDays += parsedRule.midpointDays
    } else if (parsedRule.kind === 'days_after_sowing') {
      cumulativeMinDays = parsedRule.endOffsetDays
      cumulativeMaxDays = parsedRule.endOffsetDays
      cumulativeMidDays = parsedRule.endOffsetDays
    } else {
      chainVerified = false
    }

    const finalDate = hasValidManual ? manualDate : computedDate
    const finalBasis: MilestoneDateBasis = hasValidManual ? 'user_custom' : basis

    return {
      key,
      orderIndex: stage.order_index,
      stageName: stage.stage_name,
      durationNote: parsedRule.rawText,
      dateIso: finalDate,
      minOffsetDays: minOffset,
      maxOffsetDays: maxOffset,
      dateBasis: finalBasis,
      isVerifiedTiming: hasValidManual ? false : isVerifiedTiming,
      needsUserDate: finalDate === null,
      keyCareTasks: Array.isArray(stage.key_care_tasks) ? stage.key_care_tasks : [],
      sensitiveIssues: Array.isArray(stage.sensitive_issues) ? stage.sensitive_issues : [],
      isCustomTask: false,
    }
  })

  // Derive verified harvest window when the last stage has verified timing (e.g. Xoài QĐ 115, Lúa nước QĐ 145)
  let derivedHarvestStart: string | null = null
  let derivedHarvestEnd: string | null = null
  const lastStage = effectiveStages[effectiveStages.length - 1]
  const lastMilestone = milestones[milestones.length - 1]

  if (lastStage && lastMilestone) {
    const lastRule = parseStageDurationRule(lastStage.approximate_duration_days)
    if (lastRule.kind === 'days_after_sowing') {
      derivedHarvestStart = addDaysToIso(startDateIso, lastRule.startOffsetDays)
      derivedHarvestEnd = addDaysToIso(startDateIso, lastRule.endOffsetDays)
    } else if (lastMilestone.isVerifiedTiming && lastMilestone.dateIso) {
      derivedHarvestStart = lastMilestone.dateIso
      const windowLen = lastRule.kind === 'duration_days' ? lastRule.midpointDays : 14
      derivedHarvestEnd = addDaysToIso(derivedHarvestStart, windowLen)
    }
  }

  const userHarvestStart =
    input.expectedHarvestStartIso && isValidIsoDate(input.expectedHarvestStartIso)
      ? input.expectedHarvestStartIso
      : null
  const userHarvestEnd =
    input.expectedHarvestEndIso && isValidIsoDate(input.expectedHarvestEndIso)
      ? input.expectedHarvestEndIso
      : null

  const expectedHarvestStartIso = userHarvestStart ?? derivedHarvestStart
  const expectedHarvestEndIso = userHarvestEnd ?? (userHarvestStart ? userHarvestStart : derivedHarvestEnd)

  // If the last milestone had no verified date but user provided expectedHarvestStartIso, anchor it transparently as reference
  if (
    lastMilestone &&
    lastMilestone.dateIso === null &&
    expectedHarvestStartIso &&
    !overrides[lastMilestone.key]
  ) {
    lastMilestone.dateIso = expectedHarvestStartIso
    lastMilestone.dateBasis = 'reference_harvest_anchor'
    lastMilestone.needsUserDate = false
  }

  const harvestTimingBasis: VerifiedSeasonPlanResult['harvestTimingBasis'] = userHarvestStart
    ? 'user_custom'
    : derivedHarvestStart
      ? 'verified_source'
      : 'reference_unset'

  // Validate date ordering whenever harvest dates are supplied/present
  let dateErrors: Record<string, string> = {}
  if (input.expectedHarvestStartIso || input.expectedHarvestEndIso) {
    const checkStart = input.expectedHarvestStartIso ?? expectedHarvestStartIso ?? ''
    const checkEnd = input.expectedHarvestEndIso ?? expectedHarvestEndIso ?? ''
    dateErrors = validateSeasonDateOrder(startDateIso, checkStart, checkEnd).errors
  } else if (expectedHarvestStartIso && expectedHarvestEndIso) {
    dateErrors = validateSeasonDateOrder(startDateIso, expectedHarvestStartIso, expectedHarvestEndIso).errors
  }

  const hasValidHarvest = Boolean(
    expectedHarvestStartIso && expectedHarvestEndIso && Object.keys(dateErrors).length === 0
  )

  const cycleNote = meta
    ? effectiveCycleMode === 'orchard_full'
      ? meta.fullCycleNote
      : meta.flowerCycleNote
    : 'Lịch mốc tham khảo dựa trên dữ liệu Thư viện cây trồng MEKAGREEN.'

  return {
    status: Object.keys(dateErrors).length > 0 ? 'invalid_input' : 'ready',
    cropSlug,
    cycleMode: effectiveCycleMode,
    isCustomCrop: false,
    startDateIso,
    expectedHarvestStartIso,
    expectedHarvestEndIso,
    harvestTimingBasis,
    listingRecommendStartIso:
      hasValidHarvest && expectedHarvestStartIso ? addDaysToIso(expectedHarvestStartIso, -30) : null,
    listingRecommendEndIso:
      hasValidHarvest && expectedHarvestStartIso ? addDaysToIso(expectedHarvestStartIso, -15) : null,
    cycleNote,
    milestones,
    dateErrors,
  }
}

// ---------------------------------------------------------------------------
// Pure Helpers for Custom Crop Selection, Custom Tasks & Reminder Checklist (Bug #3 & #6)
// ---------------------------------------------------------------------------

/**
 * Resolve crop selection safely when async crop list loads (Bug #3 fix).
 * Never resets CUSTOM_CROP_SLUG ("Cây trồng khác") back to the first published crop.
 */
export function resolveCropSelectionOnLoad(
  currentSlug: string,
  availableSlugs: string[],
  fallbackSlug = 'xoai'
): string {
  if (currentSlug === CUSTOM_CROP_SLUG) {
    return CUSTOM_CROP_SLUG
  }
  if (currentSlug && availableSlugs.includes(currentSlug)) {
    return currentSlug
  }
  if (availableSlugs.includes(fallbackSlug)) {
    return fallbackSlug
  }
  return availableSlugs[0] ?? CUSTOM_CROP_SLUG
}

export interface ReminderChecklistItem {
  key: string
  title: string
  dueDateIso: string | null
  reminderType: 'WATERING' | 'FERTILIZING' | 'PEST_CONTROL' | 'HARVEST' | 'AGREEMENT' | 'OTHER'
  note?: string
}

/**
 * Reconcile selected reminder keys against the current active checklist items (Bug #6 ghost-count fix).
 * Strips stale keys that no longer belong to the current crop/cycle/custom tasks.
 */
export function reconcileReminderSelection(
  selectedKeys: Record<string, boolean>,
  activeItems: ReminderChecklistItem[]
): Record<string, boolean> {
  const validKeySet = new Set(activeItems.map((item) => item.key))
  const next: Record<string, boolean> = {}
  for (const [key, isSelected] of Object.entries(selectedKeys)) {
    if (isSelected && validKeySet.has(key)) {
      next[key] = true
    }
  }
  return next
}

export function toggleReminderItem(
  selectedKeys: Record<string, boolean>,
  key: string,
  activeItems: ReminderChecklistItem[]
): Record<string, boolean> {
  const reconciled = reconcileReminderSelection(selectedKeys, activeItems)
  if (!activeItems.some((item) => item.key === key)) {
    return reconciled
  }
  if (reconciled[key]) {
    const next = { ...reconciled }
    delete next[key]
    return next
  }
  return { ...reconciled, [key]: true }
}

export function getSelectedReminderItems(
  selectedKeys: Record<string, boolean>,
  activeItems: ReminderChecklistItem[]
): {
  selectedItems: ReminderChecklistItem[]
  readyItems: ReminderChecklistItem[]
  missingDateItems: ReminderChecklistItem[]
  selectedCount: number
} {
  const reconciled = reconcileReminderSelection(selectedKeys, activeItems)
  const selectedItems = activeItems.filter((item) => Boolean(reconciled[item.key]))
  const readyItems = selectedItems.filter((item) => Boolean(item.dueDateIso && isValidIsoDate(item.dueDateIso)))
  const missingDateItems = selectedItems.filter(
    (item) => !item.dueDateIso || !isValidIsoDate(item.dueDateIso)
  )

  return {
    selectedItems,
    readyItems,
    missingDateItems,
    selectedCount: selectedItems.length,
  }
}

export function addCustomSeasonTask(
  tasks: CustomSeasonTaskInput[],
  title: string,
  dateIso: string,
  note = ''
): CustomSeasonTaskInput[] {
  const cleanTitle = title.trim()
  if (!cleanTitle) return tasks
  const nextIndex = tasks.length + 1
  const uniqueKey = `custom-task-${Date.now()}-${nextIndex}`
  return [
    ...tasks,
    {
      key: uniqueKey,
      title: cleanTitle,
      dateIso: isValidIsoDate(dateIso) ? dateIso : '',
      note: note.trim(),
    },
  ]
}

export function updateCustomSeasonTask(
  tasks: CustomSeasonTaskInput[],
  key: string,
  patch: Partial<Pick<CustomSeasonTaskInput, 'title' | 'dateIso' | 'note'>>
): CustomSeasonTaskInput[] {
  return tasks.map((item) => {
    if (item.key !== key) return item
    return {
      ...item,
      title: patch.title !== undefined ? patch.title : item.title,
      dateIso: patch.dateIso !== undefined ? patch.dateIso : item.dateIso,
      note: patch.note !== undefined ? patch.note : item.note,
    }
  })
}

export function removeCustomSeasonTask(
  tasks: CustomSeasonTaskInput[],
  key: string
): CustomSeasonTaskInput[] {
  return tasks.filter((item) => item.key !== key)
}

export function updateMilestoneDateOverride(
  overrides: Record<string, string>,
  key: string,
  dateIso: string
): Record<string, string> {
  if (!dateIso.trim()) {
    const next = { ...overrides }
    delete next[key]
    return next
  }
  if (!isValidIsoDate(dateIso)) {
    return overrides
  }
  return { ...overrides, [key]: dateIso }
}

// ---------------------------------------------------------------------------
// Backward-compatible legacy exports for unmodified FarmingToolsPage.tsx (until GĐ7.4)
// ---------------------------------------------------------------------------

export interface PlannedStageMilestone {
  orderIndex: number
  stageName: string
  durationNote: string
  estimatedDateIso: string
  keyCareTasks: string[]
  sensitiveIssues: string[]
}

export interface SeasonPlanResult {
  startDateIso: string
  harvestStartIso: string
  harvestEndIso: string
  listingRecommendStartIso: string
  listingRecommendEndIso: string
  milestones: PlannedStageMilestone[]
}

/**
 * Legacy adapter kept strictly for unmodified FarmingToolsPage.tsx during GĐ7.2.
 * Uses grounded stage offsets when verified, avoiding arbitrary even-splitting where verified offsets exist.
 */
export function buildSeasonPlan(
  startDateIso: string,
  totalCycleDays: number,
  harvestWindowDays: number,
  stages: StageInputLike[]
): SeasonPlanResult | null {
  if (!isValidIsoDate(startDateIso) || !Number.isFinite(totalCycleDays) || totalCycleDays <= 0) return null
  const safeWindow = Math.max(0, Math.round(Number.isFinite(harvestWindowDays) ? harvestWindowDays : 0))
  const harvestStartIso = addDaysToIso(startDateIso, totalCycleDays)
  const harvestEndIso = addDaysToIso(harvestStartIso, safeWindow)
  const listingRecommendStartIso = addDaysToIso(harvestStartIso, -30)
  const listingRecommendEndIso = addDaysToIso(harvestStartIso, -15)

  const sortedStages = [...stages].sort((a, b) => a.order_index - b.order_index)
  let cumulativeMid = 0
  let chainVerified = true

  const milestones: PlannedStageMilestone[] = sortedStages.map((stage, idx) => {
    const parsed = parseStageDurationRule(stage.approximate_duration_days)
    let estimatedDateIso = ''

    if (idx === 0) {
      estimatedDateIso =
        parsed.kind === 'days_after_sowing'
          ? addDaysToIso(startDateIso, parsed.startOffsetDays)
          : startDateIso
    } else if (parsed.kind === 'days_after_sowing') {
      estimatedDateIso = addDaysToIso(startDateIso, parsed.startOffsetDays)
    } else if (chainVerified) {
      estimatedDateIso = addDaysToIso(startDateIso, cumulativeMid)
    } else if (idx === sortedStages.length - 1) {
      estimatedDateIso = harvestStartIso
    } else {
      estimatedDateIso = ''
    }

    if (parsed.kind === 'duration_days') {
      cumulativeMid += parsed.midpointDays
    } else if (parsed.kind === 'days_after_sowing') {
      cumulativeMid = parsed.endOffsetDays
    } else {
      chainVerified = false
    }

    return {
      orderIndex: stage.order_index,
      stageName: stage.stage_name,
      durationNote: parsed.rawText,
      estimatedDateIso,
      keyCareTasks: Array.isArray(stage.key_care_tasks) ? stage.key_care_tasks : [],
      sensitiveIssues: Array.isArray(stage.sensitive_issues) ? stage.sensitive_issues : [],
    }
  })

  return {
    startDateIso,
    harvestStartIso,
    harvestEndIso,
    listingRecommendStartIso,
    listingRecommendEndIso,
    milestones,
  }
}

export function formatViNumber(value: number, maxDigits = 2): string {
  if (!Number.isFinite(value)) return '0'
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: maxDigits }).format(value)
}
