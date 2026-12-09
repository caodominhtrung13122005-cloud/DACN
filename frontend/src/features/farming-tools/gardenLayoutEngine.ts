import {
  SQM_PER_UNIT,
  parseNumericInput,
  type SouthernAreaUnit,
  type ValidationStatus,
} from './calculators.ts'

export type PlantingPattern = 'grid' | 'staggered'

export interface GardenBedBand {
  index: number
  kind: 'bed' | 'canal'
  yStartM: number
  widthM: number
  rowCount: number
  treeCount: number
}

export interface GardenTreePoint {
  id: string
  bedIndex: number
  rowIndex: number
  colIndex: number
  /** Physical X coordinate along plot length (meters, inside usable bed zone after path). */
  xM: number
  /** Physical Y coordinate along plot width (meters). */
  yM: number
}

export interface GardenLayoutInput {
  /** Plot length (meters). */
  lengthM: string | number | null | undefined
  /** Plot width (meters). */
  widthM: string | number | null | undefined
  rowSpacingM: string | number | null | undefined
  plantSpacingM: string | number | null | undefined
  /** Raised bed width (meters). Only used when canalWidthM > 0. */
  bedWidthM: string | number | null | undefined
  /** Irrigation canal width between raised beds (meters). 0 = flat/no internal canals. */
  canalWidthM: string | number | null | undefined
  /** Internal service path width along one edge (meters). 0 = no dedicated path strip. */
  pathWidthM: string | number | null | undefined
  /** Reserve seedling percentage (seedlings bought extra; NOT planted into full-density plot). */
  reservePercent: string | number | null | undefined
  pattern: PlantingPattern
}

export interface GardenLayoutMetrics {
  lengthM: number
  widthM: number
  totalAreaSqm: number
  totalAreaHa: number
  totalAreaCongLon: number
  totalAreaCongNho: number
  pathWidthM: number
  pathAreaSqm: number
  canalWidthM: number
  bedWidthM: number
  canalAreaSqm: number
  nonPlantableAreaSqm: number
  plantableAreaSqm: number
  plantableRatioPercent: number
  usableLengthForBedsM: number
  bedCount: number
  canalCount: number
  pattern: PlantingPattern
  /** Desired row spacing entered by the farmer (meters). */
  rowSpacingM: number
  /** Actual center-to-center distance between primary adjacent tree rows on the diagram (meters). */
  actualRowSpacingM: number
  /** Center-to-center distance between rows inside the same bed (null when each bed holds only 1 row). */
  withinBedRowSpacingM: number | null
  /** Center-to-center distance between the outer row of one bed and first row of next bed across a canal (null when no canal separates beds). */
  acrossCanalRowSpacingM: number | null
  /** Explains whether primary actual row spacing is measured within a bed or across an irrigation canal. */
  rowSpacingRelation: 'within_bed' | 'across_canal'
  /** True when primary row spacing (e.g. 1 row on 6m bed + 2m canal = 8m) differs from desired row spacing (e.g. 5m). */
  hasRowSpacingMismatch: boolean
  /** Concise farmer-friendly explanation when actual row spacing (within bed or across canal) differs from desired row spacing. */
  rowSpacingMismatchNote: string | null
  plantSpacingM: number
  /** Actual trees that physically fit on the beds (never negative, never exceeds capacity). */
  plantedTrees: number
  /** Extra seedlings to prepare (reserve only — NOT added into physical plot placement). */
  reserveTrees: number
  /** Total seedlings to purchase/prepare = plantedTrees + reserveTrees. */
  totalSeedlings: number
  treesPerHa: number
  treesPerCongLon: number
  isZeroTreeResult: boolean
}

export interface GardenSvgPreviewData {
  status: 'empty' | 'invalid' | 'zero_trees' | 'ready'
  lengthM: number
  widthM: number
  pathWidthM: number
  usableLengthForBedsM: number
  /** Rendered length slice (equals lengthM when not downsampled; shows scaled crop window on huge plots). */
  displayLengthM: number
  /** Rendered width slice (equals widthM when not downsampled). */
  displayWidthM: number
  bands: GardenBedBand[]
  trees: GardenTreePoint[]
  renderedTrees: number
  actualPlantedTrees: number
  isRepresentativeSample: boolean
  rowSpacingM: number
  actualRowSpacingM: number
  withinBedRowSpacingM: number | null
  acrossCanalRowSpacingM: number | null
  rowSpacingRelation: 'within_bed' | 'across_canal'
  hasRowSpacingMismatch: boolean
  rowSpacingMismatchNote: string | null
  bedWidthM: number
  canalWidthM: number
  plantSpacingM: number
  pattern: PlantingPattern
  statusMessage: string
}

export interface GardenLayoutOutcome {
  status: ValidationStatus
  metrics: GardenLayoutMetrics | null
  svg: GardenSvgPreviewData
  errors: Record<string, string>
}

const MAX_RENDERED_TREES = 180
const MAX_RENDERED_BEDS = 10
const EPSILON = 1e-9

function roundClean(value: number, digits = 4): number {
  return Number(value.toFixed(digits))
}

/**
 * Derive balanced rectangular dimensions (lengthM x widthM) from an area value when user edits area directly.
 * Preserves aspect ratio (~1.5:1 typical Southern plot) when no prior dimensions exist.
 */
export function deriveDimensionsFromArea(
  areaSqm: number,
  preferredAspectRatio = 1.5
): { lengthM: number; widthM: number } | null {
  if (!Number.isFinite(areaSqm) || areaSqm <= 0) return null
  const safeRatio =
    Number.isFinite(preferredAspectRatio) && preferredAspectRatio >= 0.25 && preferredAspectRatio <= 6
      ? preferredAspectRatio
      : 1.5
  const widthM = Math.sqrt(areaSqm / safeRatio)
  const lengthM = areaSqm / widthM
  return {
    lengthM: roundClean(lengthM, 2),
    widthM: roundClean(widthM, 2),
  }
}

export function areaSqmToUnitValue(areaSqm: number, unit: SouthernAreaUnit): number {
  return areaSqm / SQM_PER_UNIT[unit]
}

/**
 * Partition plot width `W` cleanly into alternating raised beds (`bedWidthM`) and canals (`canalWidthM`).
 * Invariant: sum(bed widths) + sum(canal widths) === W (zero double-counting, zero negative widths).
 */
function buildWidthBands(widthM: number, bedWidthM: number, canalWidthM: number): GardenBedBand[] {
  if (canalWidthM <= EPSILON) {
    return [
      {
        index: 0,
        kind: 'bed',
        yStartM: 0,
        widthM,
        rowCount: 0,
        treeCount: 0,
      },
    ]
  }

  // If bed width is wider than or equal to total plot width, whole plot is 1 bed with 0 internal canals
  if (bedWidthM >= widthM - EPSILON) {
    return [
      {
        index: 0,
        kind: 'bed',
        yStartM: 0,
        widthM,
        rowCount: 0,
        treeCount: 0,
      },
    ]
  }

  const bands: GardenBedBand[] = []
  let cursor = 0
  let idx = 0
  let nextKind: 'bed' | 'canal' = 'bed'

  while (cursor < widthM - EPSILON && idx < 2000) {
    const remaining = widthM - cursor
    if (nextKind === 'bed') {
      const bandW = Math.min(bedWidthM, remaining)
      bands.push({
        index: idx,
        kind: 'bed',
        yStartM: cursor,
        widthM: bandW,
        rowCount: 0,
        treeCount: 0,
      })
      cursor += bandW
      idx += 1
      nextKind = 'canal'
    } else {
      // Only add a canal if there is space for the canal + meaningful remaining bed width (>= 1m)
      if (remaining > canalWidthM + 1) {
        bands.push({
          index: idx,
          kind: 'canal',
          yStartM: cursor,
          widthM: canalWidthM,
          rowCount: 0,
          treeCount: 0,
        })
        cursor += canalWidthM
        idx += 1
        nextKind = 'bed'
      } else {
        // Assign leftover margin as outer canal/drainage ditch along plot edge
        bands.push({
          index: idx,
          kind: 'canal',
          yStartM: cursor,
          widthM: remaining,
          rowCount: 0,
          treeCount: 0,
        })
        cursor = widthM
        idx += 1
      }
    }
  }

  return bands
}

/**
 * Compute exact physical row Y offsets inside a single raised bed and total tree count on that bed.
 */
function computeBedTreePlacement(params: {
  bed: GardenBedBand
  bedOrdinal: number
  usableLengthM: number
  pathWidthM: number
  rowSpacingM: number
  plantSpacingM: number
  canalWidthM: number
  pattern: PlantingPattern
  collectPoints: boolean
}): { rowCount: number; treeCount: number; points: GardenTreePoint[] } {
  const {
    bed,
    bedOrdinal,
    usableLengthM,
    pathWidthM,
    rowSpacingM,
    plantSpacingM,
    canalWidthM,
    pattern,
    collectPoints,
  } = params

  if (usableLengthM < plantSpacingM - EPSILON) {
    return { rowCount: 0, treeCount: 0, points: [] }
  }

  // Row spacing across bed width:
  // - For staggered triangular layout within a multi-row bed, transverse row step is rowSpacing * sqrt(3)/2.
  const effectiveRowStep =
    pattern === 'staggered' ? rowSpacingM * (Math.sqrt(3) / 2) : rowSpacingM

  let rowCount = Math.floor(Number((bed.widthM / effectiveRowStep).toFixed(9)))

  // Mekong Delta raised-bed reality: a single bed (e.g. 5–6m wide) separated by a canal (e.g. 2m)
  // can hold 1 centered tree row if center-to-center distance (bed + canal) >= rowSpacingM and bed >= 1.5m.
  if (
    rowCount === 0 &&
    canalWidthM > EPSILON &&
    bed.widthM >= 1.5 - EPSILON &&
    bed.widthM + canalWidthM >= rowSpacingM - EPSILON
  ) {
    rowCount = 1
  }

  if (rowCount <= 0) {
    return { rowCount: 0, treeCount: 0, points: [] }
  }

  const colsEven = Math.floor(Number((usableLengthM / plantSpacingM).toFixed(9)))
  const colsOddRaw = Math.floor(
    Number(((usableLengthM - 0.5 * plantSpacingM) / plantSpacingM).toFixed(9))
  )
  const colsOdd = Math.max(0, colsOddRaw)

  let treeCount = 0
  const points: GardenTreePoint[] = []

  // Center rows cleanly inside the bed width
  const spanY = (rowCount - 1) * effectiveRowStep
  const firstRowOffsetY = (bed.widthM - spanY) / 2

  for (let r = 0; r < rowCount; r += 1) {
    const isStaggeredRow =
      pattern === 'staggered' &&
      (rowCount === 1 ? bedOrdinal % 2 === 1 : r % 2 === 1)

    const cols = isStaggeredRow ? colsOdd : colsEven
    if (cols <= 0) continue

    treeCount += cols

    if (collectPoints) {
      const yM = bed.yStartM + firstRowOffsetY + r * effectiveRowStep
      const rowSpanX = (cols - 1) * plantSpacingM
      const baseStartX = (usableLengthM - rowSpanX) / 2
      const startX = isStaggeredRow
        ? Math.min(usableLengthM - rowSpanX - plantSpacingM * 0.25, Math.max(plantSpacingM * 0.5, baseStartX))
        : baseStartX

      for (let c = 0; c < cols; c += 1) {
        const xM = pathWidthM + startX + c * plantSpacingM
        points.push({
          id: `t-${bed.index}-${r}-${c}`,
          bedIndex: bed.index,
          rowIndex: r,
          colIndex: c,
          xM: roundClean(xM, 3),
          yM: roundClean(yM, 3),
        })
      }
    }
  }

  return { rowCount, treeCount, points }
}

function buildEmptyOrInvalidSvg(
  status: 'empty' | 'invalid',
  pattern: PlantingPattern,
  message: string
): GardenSvgPreviewData {
  return {
    status,
    lengthM: 0,
    widthM: 0,
    pathWidthM: 0,
    usableLengthForBedsM: 0,
    displayLengthM: 0,
    displayWidthM: 0,
    bands: [],
    trees: [],
    renderedTrees: 0,
    actualPlantedTrees: 0,
    isRepresentativeSample: false,
    rowSpacingM: 0,
    actualRowSpacingM: 0,
    withinBedRowSpacingM: null,
    acrossCanalRowSpacingM: null,
    rowSpacingRelation: 'within_bed',
    hasRowSpacingMismatch: false,
    rowSpacingMismatchNote: null,
    bedWidthM: 0,
    canalWidthM: 0,
    plantSpacingM: 0,
    pattern,
    statusMessage: message,
  }
}

/**
 * Complete geometric orchard layout engine for GĐ7.3b:
 * - Zero double-counting: pathArea + canalArea + plantableArea === totalAreaSqm.
 * - Zero negative trees or over-capacity counts.
 * - Reserve seedlings are explicitly separated from physical tree placement.
 * - Adaptive SVG rendering: exact 1:1 up to 180 trees & 10 beds, or transparent representative window for huge plots.
 */
export function evaluateGardenLayout(input: GardenLayoutInput): GardenLayoutOutcome {
  const errors: Record<string, string> = {}

  const lenP = parseNumericInput(input.lengthM)
  const widP = parseNumericInput(input.widthM)
  const rowP = parseNumericInput(input.rowSpacingM)
  const plantP = parseNumericInput(input.plantSpacingM)
  const bedP = parseNumericInput(input.bedWidthM)
  const canalP = parseNumericInput(input.canalWidthM)
  const pathP = parseNumericInput(input.pathWidthM)
  const reserveP = parseNumericInput(input.reservePercent)

  if (
    (lenP.status === 'empty' && widP.status === 'empty') ||
    (rowP.status === 'empty' && plantP.status === 'empty')
  ) {
    return {
      status: 'empty',
      metrics: null,
      svg: buildEmptyOrInvalidSvg(
        'empty',
        input.pattern,
        rowP.status === 'empty' && plantP.status === 'empty'
          ? 'Nhập khoảng cách hàng và khoảng cách cây bên trái để tính số cây và vẽ sơ đồ 2D.'
          : 'Nhập kích thước khu đất hoặc diện tích để xem sơ đồ bố cục vườn 2D.'
      ),
      errors,
    }
  }

  if (lenP.status !== 'valid' || lenP.value === null || lenP.value <= 0) {
    errors.lengthM = 'Chiều dài khu đất phải lớn hơn 0 m.'
  }
  if (widP.status !== 'valid' || widP.value === null || widP.value <= 0) {
    errors.widthM = 'Chiều rộng khu đất phải lớn hơn 0 m.'
  }
  if (rowP.status !== 'valid' || rowP.value === null || rowP.value <= 0) {
    errors.rowSpacingM = 'Khoảng cách hàng phải lớn hơn 0 m.'
  }
  if (plantP.status !== 'valid' || plantP.value === null || plantP.value <= 0) {
    errors.plantSpacingM = 'Khoảng cách cây phải lớn hơn 0 m.'
  }

  const canalVal = canalP.status === 'empty' ? 0 : canalP.value
  if (canalP.status === 'invalid_input' || canalVal === null || canalVal < 0) {
    errors.canalWidthM = 'Chiều rộng mương tưới không được âm.'
  }

  const bedVal = bedP.status === 'empty' ? 0 : bedP.value
  if (
    bedP.status === 'invalid_input' ||
    bedVal === null ||
    bedVal < 0 ||
    (canalVal !== null && canalVal > 0 && bedVal <= 0)
  ) {
    errors.bedWidthM =
      canalVal !== null && canalVal > 0
        ? 'Khi có mương tưới (> 0 m), chiều rộng liếp trồng phải lớn hơn 0 m.'
        : 'Chiều rộng liếp trồng không được âm.'
  }

  const pathVal = pathP.status === 'empty' ? 0 : pathP.value
  if (pathP.status === 'invalid_input' || pathVal === null || pathVal < 0) {
    errors.pathWidthM = 'Chiều rộng lối đi không được âm.'
  } else if (lenP.value !== null && pathVal >= lenP.value) {
    errors.pathWidthM = 'Chiều rộng lối đi phải nhỏ hơn chiều dài khu đất.'
  }

  const reserveVal = reserveP.status === 'empty' ? 0 : reserveP.value
  if (reserveP.status === 'invalid_input' || reserveVal === null || reserveVal < 0) {
    errors.reservePercent = 'Tỷ lệ giống dự phòng không được âm.'
  }

  if (Object.keys(errors).length > 0) {
    return {
      status: 'invalid_input',
      metrics: null,
      svg: buildEmptyOrInvalidSvg(
        'invalid',
        input.pattern,
        'Một số thông số chưa hợp lệ — vui lòng sửa các ô báo đỏ.'
      ),
      errors,
    }
  }

  const lengthM = lenP.value as number
  const widthM = widP.value as number
  const rowSpacingM = rowP.value as number
  const plantSpacingM = plantP.value as number
  const canalWidthM = canalVal as number
  const bedWidthM = canalWidthM > 0 ? (bedVal as number) : widthM
  const pathWidthM = pathVal as number
  const reservePercent = reserveVal as number

  const totalAreaSqm = roundClean(lengthM * widthM, 4)
  const usableLengthForBedsM = Math.max(0, roundClean(lengthM - pathWidthM, 4))
  const pathAreaSqm = roundClean(widthM * pathWidthM, 4)

  const bands = buildWidthBands(widthM, bedWidthM, canalWidthM)
  let totalBedWidth = 0
  let totalCanalWidth = 0
  let bedCount = 0
  let canalCount = 0
  let plantedTrees = 0

  let bedOrdinal = 0
  for (const band of bands) {
    if (band.kind === 'bed') {
      totalBedWidth += band.widthM
      bedCount += 1
      const placed = computeBedTreePlacement({
        bed: band,
        bedOrdinal,
        usableLengthM: usableLengthForBedsM,
        pathWidthM,
        rowSpacingM,
        plantSpacingM,
        canalWidthM,
        pattern: input.pattern,
        collectPoints: false,
      })
      band.rowCount = placed.rowCount
      band.treeCount = placed.treeCount
      plantedTrees += placed.treeCount
      bedOrdinal += 1
    } else {
      totalCanalWidth += band.widthM
      canalCount += 1
    }
  }

  // Exact area conservation: pathAreaSqm + canalAreaSqm + plantableAreaSqm === totalAreaSqm
  const canalAreaSqm = roundClean(totalCanalWidth * usableLengthForBedsM, 4)
  const plantableAreaSqm = Math.max(0, roundClean(totalAreaSqm - pathAreaSqm - canalAreaSqm, 4))
  const nonPlantableAreaSqm = roundClean(pathAreaSqm + canalAreaSqm, 4)
  const plantableRatioPercent =
    totalAreaSqm > 0 ? roundClean((plantableAreaSqm / totalAreaSqm) * 100, 1) : 0

  // Reserve seedlings are strictly extra supply to buy, NEVER planted into already full beds
  const reserveTrees =
    plantedTrees === 0
      ? 0
      : Math.ceil(Number(((plantedTrees * reservePercent) / 100).toFixed(9)))
  const totalSeedlings = plantedTrees + reserveTrees

  const treesPerHa =
    totalAreaSqm > 0 ? Math.floor(Number(((plantedTrees * SQM_PER_UNIT.ha) / totalAreaSqm).toFixed(9))) : 0
  const treesPerCongLon =
    totalAreaSqm > 0
      ? Math.floor(Number(((plantedTrees * SQM_PER_UNIT.cong_lon) / totalAreaSqm).toFixed(9)))
      : 0

  // Compute exact actual center-to-center row spacing: BOTH within-bed AND across-canal (GĐ7.3c Owner review consistency)
  const bedBands = bands.filter((b) => b.kind === 'bed')
  const fullBedsWithTrees = bedBands.filter((b) => b.rowCount > 0)
  const maxRowsOnAnyBed = bedBands.reduce((max, b) => Math.max(max, b.rowCount), 0)
  const effectiveIntraBedStep =
    input.pattern === 'staggered'
      ? roundClean(rowSpacingM * (Math.sqrt(3) / 2), 2)
      : roundClean(rowSpacingM, 2)

  const withinBedRowSpacingM: number | null =
    maxRowsOnAnyBed >= 2 ? effectiveIntraBedStep : null

  let acrossCanalRowSpacingM: number | null = null
  if (canalWidthM > EPSILON && fullBedsWithTrees.length >= 2) {
    // Exact center-to-center distance from last row of Bed 0 to first row of Bed 1 across the canal
    const b0 = fullBedsWithTrees[0]
    const b1 = fullBedsWithTrees[1]
    const b0Span = (b0.rowCount - 1) * effectiveIntraBedStep
    const b0LastRowY = b0.yStartM + (b0.widthM - b0Span) / 2 + b0Span
    const b1Span = (b1.rowCount - 1) * effectiveIntraBedStep
    const b1FirstRowY = b1.yStartM + (b1.widthM - b1Span) / 2
    acrossCanalRowSpacingM = roundClean(b1FirstRowY - b0LastRowY, 2)
  }

  let actualRowSpacingM = effectiveIntraBedStep
  let rowSpacingRelation: 'within_bed' | 'across_canal' = 'within_bed'

  if (withinBedRowSpacingM === null && acrossCanalRowSpacingM !== null) {
    // 1 centered row per bed -> only adjacent row spacing is across the canal
    actualRowSpacingM = acrossCanalRowSpacingM
    rowSpacingRelation = 'across_canal'
  }

  const hasRowSpacingMismatch = Math.abs(actualRowSpacingM - rowSpacingM) >= 0.1
  const hasAcrossCanalDifference =
    withinBedRowSpacingM !== null &&
    acrossCanalRowSpacingM !== null &&
    Math.abs(acrossCanalRowSpacingM - withinBedRowSpacingM) >= 0.1

  let rowSpacingMismatchNote: string | null = null
  if (hasRowSpacingMismatch) {
    if (rowSpacingRelation === 'across_canal') {
      const twoRowBedMin = roundClean(rowSpacingM * 2, 1)
      rowSpacingMismatchNote = `Mỗi liếp rộng ${bedWidthM} m chỉ trồng 1 hàng giữa liếp nên 2 hàng qua mương cách nhau thực tế ${actualRowSpacingM} m (khác mức ${rowSpacingM} m bạn nhập). Muốn gần ${rowSpacingM} m hơn, tăng rộng liếp lên từ ${twoRowBedMin} m để trồng 2 hàng/liếp hoặc giảm rộng liếp/mương.`
    } else if (input.pattern === 'staggered') {
      rowSpacingMismatchNote = `Bố trí so le thu khoảng cách giữa hai đường hàng song song trong liếp còn ${actualRowSpacingM} m để giữ khoảng cách chéo giữa các cây là ${rowSpacingM} m.${
        acrossCanalRowSpacingM !== null
          ? ` Riêng hai hàng qua mương cách nhau ${acrossCanalRowSpacingM} m.`
          : ''
      }`
    }
  } else if (hasAcrossCanalDifference && acrossCanalRowSpacingM !== null) {
    rowSpacingMismatchNote = `Các hàng trong cùng một liếp cách nhau đúng ${withinBedRowSpacingM} m; riêng hai hàng nằm hai bên mương tưới cách nhau thực tế ${acrossCanalRowSpacingM} m (gồm bề rộng mương ${canalWidthM} m và phần bờ liếp hai bên).`
  }

  const metrics: GardenLayoutMetrics = {
    lengthM,
    widthM,
    totalAreaSqm,
    totalAreaHa: totalAreaSqm / SQM_PER_UNIT.ha,
    totalAreaCongLon: totalAreaSqm / SQM_PER_UNIT.cong_lon,
    totalAreaCongNho: totalAreaSqm / SQM_PER_UNIT.cong_nho,
    pathWidthM,
    pathAreaSqm,
    canalWidthM,
    bedWidthM,
    canalAreaSqm,
    nonPlantableAreaSqm,
    plantableAreaSqm,
    plantableRatioPercent,
    usableLengthForBedsM,
    bedCount,
    canalCount,
    pattern: input.pattern,
    rowSpacingM,
    actualRowSpacingM,
    withinBedRowSpacingM,
    acrossCanalRowSpacingM,
    rowSpacingRelation,
    hasRowSpacingMismatch,
    rowSpacingMismatchNote,
    plantSpacingM,
    plantedTrees,
    reserveTrees,
    totalSeedlings,
    treesPerHa,
    treesPerCongLon,
    isZeroTreeResult: plantedTrees === 0,
  }

  if (plantedTrees === 0) {
    return {
      status: 'valid',
      metrics,
      svg: {
        status: 'zero_trees',
        lengthM,
        widthM,
        pathWidthM,
        usableLengthForBedsM,
        displayLengthM: lengthM,
        displayWidthM: widthM,
        bands: bands.slice(0, MAX_RENDERED_BEDS * 2),
        trees: [],
        renderedTrees: 0,
        actualPlantedTrees: 0,
        isRepresentativeSample: false,
        rowSpacingM,
        actualRowSpacingM,
        withinBedRowSpacingM,
        acrossCanalRowSpacingM,
        rowSpacingRelation,
        hasRowSpacingMismatch,
        rowSpacingMismatchNote,
        bedWidthM,
        canalWidthM,
        plantSpacingM,
        pattern: input.pattern,
        statusMessage: `Khu đất ${lengthM} m × ${widthM} m không đủ khoảng trống bố trí cây với khoảng cách ${rowSpacingM} m × ${plantSpacingM} m (0 cây).`,
      },
      errors: {},
    }
  }

  // Build SVG preview: exact 1:1 when small/medium; representative scaled window when huge (never renders thousands of SVG nodes)
  const needsDownsample = plantedTrees > MAX_RENDERED_TREES || bedCount > MAX_RENDERED_BEDS

  let displayLengthM = lengthM
  let displayWidthM = widthM
  let previewBands = bands

  if (needsDownsample) {
    // Take a clean corner sample window preserving exact bed/canal proportions and spacing geometry
    const sampleBedTarget = Math.min(bedCount, canalWidthM > 0 ? 4 : 1)
    const sampleWidthCap =
      canalWidthM > 0
        ? Math.min(widthM, sampleBedTarget * bedWidthM + Math.max(0, sampleBedTarget - 1) * canalWidthM)
        : Math.min(widthM, rowSpacingM * 6)

    displayWidthM = Math.max(Math.min(widthM, sampleWidthCap), Math.min(widthM, rowSpacingM * 2))
    previewBands = buildWidthBands(displayWidthM, bedWidthM, canalWidthM)

    const bedsInWindow = previewBands.filter((b) => b.kind === 'bed')
    const estRowsInWindow = Math.max(
      1,
      bedsInWindow.reduce((sum, b) => {
        const effStep = input.pattern === 'staggered' ? rowSpacingM * (Math.sqrt(3) / 2) : rowSpacingM
        const r = Math.max(1, Math.floor(b.widthM / effStep))
        return sum + r
      }, 0)
    )
    const maxColsInWindow = Math.max(3, Math.min(12, Math.floor(MAX_RENDERED_TREES / estRowsInWindow)))
    const sampleUsableLen = Math.min(usableLengthForBedsM, maxColsInWindow * plantSpacingM)
    displayLengthM = roundClean(pathWidthM + sampleUsableLen, 2)
  }

  const previewUsableLen = Math.max(0, roundClean(displayLengthM - pathWidthM, 4))
  const trees: GardenTreePoint[] = []
  let previewBedOrd = 0

  for (const band of previewBands) {
    if (band.kind !== 'bed') continue
    const placed = computeBedTreePlacement({
      bed: band,
      bedOrdinal: previewBedOrd,
      usableLengthM: previewUsableLen,
      pathWidthM,
      rowSpacingM,
      plantSpacingM,
      canalWidthM,
      pattern: input.pattern,
      collectPoints: true,
    })
    band.rowCount = placed.rowCount
    band.treeCount = placed.treeCount
    for (const pt of placed.points) {
      if (trees.length < MAX_RENDERED_TREES) {
        trees.push(pt)
      }
    }
    previewBedOrd += 1
  }

  const isRepresentativeSample = needsDownsample || trees.length < plantedTrees

  return {
    status: 'valid',
    metrics,
    svg: {
      status: 'ready',
      lengthM,
      widthM,
      pathWidthM,
      usableLengthForBedsM,
      displayLengthM,
      displayWidthM,
      bands: previewBands,
      trees,
      renderedTrees: trees.length,
      actualPlantedTrees: plantedTrees,
      isRepresentativeSample,
      rowSpacingM,
      actualRowSpacingM,
      withinBedRowSpacingM,
      acrossCanalRowSpacingM,
      rowSpacingRelation,
      hasRowSpacingMismatch,
      rowSpacingMismatchNote,
      bedWidthM,
      canalWidthM,
      plantSpacingM,
      pattern: input.pattern,
      statusMessage: isRepresentativeSample
        ? `Minh họa đại diện góc vườn ${displayLengthM} m × ${displayWidthM} m (${trees.length} / ${plantedTrees.toLocaleString('vi-VN')} cây bố trí) nhằm giữ sơ đồ mượt trên mọi thiết bị.`
        : `Hiển thị đúng tỷ lệ toàn bộ ${trees.length.toLocaleString('vi-VN')} cây bố trí trên khu đất ${lengthM} m × ${widthM} m.`,
    },
    errors: {},
  }
}
