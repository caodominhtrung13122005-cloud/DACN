import {
  SQM_PER_UNIT,
  evaluateSouthernArea,
  formatViNumber,
  parseViDecimalInput,
  parseViIntegerInput,
  type SouthernAreaUnit,
  type ValidationStatus,
} from './calculators.ts'

export interface CalculatorOutcome<T> {
  status: ValidationStatus
  data: T | null
  errorMessage: string | null
}

// ============================================================================
// 1. TÍNH LƯỢNG NƯỚC TƯỚI (Irrigation Water Calculator)
// ============================================================================
export interface IrrigationWaterResult {
  plantCount: number
  litersPerPlant: number
  totalLiters: number
  totalCubicMeters: number
  flowRateLitersPerHour: number | null
  durationHours: number | null
  durationHoursWhole: number | null
  durationRemainingMinutes: number | null
  formulaSummary: string
  copyText: string
}

export function calculateIrrigationWater(params: {
  plantCountRaw: string | number
  litersPerPlantRaw: string | number
  flowRateLitersPerHourRaw?: string | number
}): CalculatorOutcome<IrrigationWaterResult> {
  const plants = parseViIntegerInput(params.plantCountRaw)
  const liters = parseViDecimalInput(params.litersPerPlantRaw)
  const flow = parseViDecimalInput(params.flowRateLitersPerHourRaw)

  if (plants.status === 'empty' && liters.status === 'empty' && flow.status === 'empty') {
    return { status: 'empty', data: null, errorMessage: null }
  }
  if (plants.status !== 'valid' || plants.value === null || plants.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Số cây cần tưới phải là số nguyên dương (lớn hơn 0, không nhập số lẻ).',
    }
  }
  if (liters.status !== 'valid' || liters.value === null || liters.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Lượng nước mỗi cây (lít/cây) phải lớn hơn 0.',
    }
  }

  let flowRate: number | null = null
  if (flow.status !== 'empty') {
    if (flow.status !== 'valid' || flow.value === null || flow.value <= 0) {
      return {
        status: 'invalid_input',
        data: null,
        errorMessage: 'Lưu lượng bơm/tưới (lít/giờ) phải lớn hơn 0 (không thể chia cho 0).',
      }
    }
    flowRate = flow.value
  }

  const totalLiters = plants.value * liters.value
  const totalCubicMeters = totalLiters / 1000
  if (!Number.isFinite(totalLiters) || !Number.isFinite(totalCubicMeters)) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá trị nhập vượt quá giới hạn tính toán.',
    }
  }

  let durationHours: number | null = null
  let durationHoursWhole: number | null = null
  let durationRemainingMinutes: number | null = null

  if (flowRate !== null) {
    durationHours = totalLiters / flowRate
    const rawMinutes = durationHours * 60
    const totalMinutes = Math.round(rawMinutes)
    if (
      !Number.isFinite(durationHours) ||
      !Number.isFinite(rawMinutes) ||
      !Number.isFinite(totalMinutes) ||
      totalMinutes > Number.MAX_SAFE_INTEGER
    ) {
      return {
        status: 'invalid_input',
        data: null,
        errorMessage: 'Giá trị tính thời gian tưới vượt quá giới hạn số học an toàn.',
      }
    }
    durationHoursWhole = Math.floor(totalMinutes / 60)
    durationRemainingMinutes = totalMinutes % 60
  }

  const totalLitersStr = formatViNumber(totalLiters, Number.isInteger(totalLiters) ? 0 : 1)
  const totalM3Str = formatViNumber(totalCubicMeters, 2)
  const plantsStr = formatViNumber(plants.value, 0)
  const litersStr = formatViNumber(liters.value, Number.isInteger(liters.value) ? 0 : 1)

  const formulaParts = [`${plantsStr} cây × ${litersStr} lít/cây = ${totalLitersStr} lít (${totalM3Str} m³)`]
  if (flowRate !== null && durationHours !== null) {
    const flowStr = formatViNumber(flowRate, Number.isInteger(flowRate) ? 0 : 1)
    const hoursStr = formatViNumber(durationHours, Number.isInteger(durationHours) ? 0 : 2)
    formulaParts.push(`${totalLitersStr} lít ÷ ${flowStr} lít/giờ = ${hoursStr} giờ`)
  }

  const formulaSummary = formulaParts.join(' · ')
  const copyText = [
    'Kết quả tính lượng nước tưới (MEKAGREEN):',
    `- Tổng lượng nước: ${totalLitersStr} lít (${totalM3Str} m³)`,
    durationHours !== null && durationHoursWhole !== null && durationRemainingMinutes !== null
      ? `- Thời gian tưới dự kiến: ${formatViNumber(durationHours, Number.isInteger(durationHours) ? 0 : 2)} giờ (${formatViNumber(durationHoursWhole, 0)} giờ ${durationRemainingMinutes} phút)`
      : null,
    `- Cách tính: ${formulaSummary}`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    status: 'valid',
    data: {
      plantCount: plants.value,
      litersPerPlant: liters.value,
      totalLiters,
      totalCubicMeters,
      flowRateLitersPerHour: flowRate,
      durationHours,
      durationHoursWhole,
      durationRemainingMinutes,
      formulaSummary,
      copyText,
    },
    errorMessage: null,
  }
}

// ============================================================================
// 2. TÍNH LƯỢNG PHÂN BÓN (Fertilizer Quantity Calculator)
// ============================================================================
export interface FertilizerAmountResult {
  plantCount: number
  gramsPerPlant: number
  totalGrams: number
  totalKg: number
  bagWeightKg: number | null
  bagsNeeded: number | null
  formulaSummary: string
  copyText: string
}

export function calculateFertilizerAmount(params: {
  plantCountRaw: string | number
  gramsPerPlantRaw: string | number
  bagWeightKgRaw?: string | number
}): CalculatorOutcome<FertilizerAmountResult> {
  const plants = parseViIntegerInput(params.plantCountRaw)
  const grams = parseViDecimalInput(params.gramsPerPlantRaw)
  const bag = parseViDecimalInput(params.bagWeightKgRaw)

  if (plants.status === 'empty' && grams.status === 'empty' && bag.status === 'empty') {
    return { status: 'empty', data: null, errorMessage: null }
  }
  if (plants.status !== 'valid' || plants.value === null || plants.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Số cây cần bón phải là số nguyên dương (lớn hơn 0, không nhập số lẻ).',
    }
  }
  if (grams.status !== 'valid' || grams.value === null || grams.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Định mức phân mỗi cây (gram/cây) phải lớn hơn 0.',
    }
  }

  let bagWeightKg: number | null = null
  if (bag.status !== 'empty') {
    if (bag.status !== 'valid' || bag.value === null || bag.value <= 0) {
      return {
        status: 'invalid_input',
        data: null,
        errorMessage: 'Khối lượng mỗi bao (kg/bao) phải lớn hơn 0 (không thể chia cho 0).',
      }
    }
    bagWeightKg = bag.value
  }

  const totalGrams = plants.value * grams.value
  const totalKg = totalGrams / 1000
  if (!Number.isFinite(totalGrams) || !Number.isFinite(totalKg)) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá trị nhập vượt quá giới hạn tính toán.',
    }
  }

  let bagsNeeded: number | null = null
  if (bagWeightKg !== null) {
    const rawBags = totalKg / bagWeightKg
    const ceilBags = Math.ceil(rawBags - 1e-12)
    if (!Number.isFinite(rawBags) || !Number.isFinite(ceilBags) || !Number.isSafeInteger(ceilBags)) {
      return {
        status: 'invalid_input',
        data: null,
        errorMessage: 'Giá trị tính số bao phân vượt quá giới hạn số học an toàn.',
      }
    }
    // Epsilon guards exact division like 30 / 10 from floating-point overshoot to 4
    bagsNeeded = ceilBags
  }

  const plantsStr = formatViNumber(plants.value, 0)
  const gramsStr = formatViNumber(grams.value, Number.isInteger(grams.value) ? 0 : 1)
  const totalKgStr = formatViNumber(totalKg, Number.isInteger(totalKg) ? 0 : 2)

  const formulaParts = [`${plantsStr} cây × ${gramsStr} g/cây ÷ 1.000 = ${totalKgStr} kg`]
  if (bagWeightKg !== null && bagsNeeded !== null) {
    const bagStr = formatViNumber(bagWeightKg, Number.isInteger(bagWeightKg) ? 0 : 1)
    formulaParts.push(`Làm tròn lên (${totalKgStr} kg ÷ ${bagStr} kg/bao) = ${formatViNumber(bagsNeeded, 0)} bao`)
  }

  const formulaSummary = formulaParts.join(' · ')
  const copyText = [
    'Kết quả tính lượng phân bón (MEKAGREEN):',
    `- Tổng lượng phân: ${totalKgStr} kg (${formatViNumber(totalGrams, 0)} gram)`,
    bagsNeeded !== null && bagWeightKg !== null
      ? `- Số bao cần chuẩn bị (loại ${formatViNumber(bagWeightKg, Number.isInteger(bagWeightKg) ? 0 : 1)} kg/bao): ${formatViNumber(bagsNeeded, 0)} bao`
      : null,
    `- Cách tính: ${formulaSummary}`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    status: 'valid',
    data: {
      plantCount: plants.value,
      gramsPerPlant: grams.value,
      totalGrams,
      totalKg,
      bagWeightKg,
      bagsNeeded,
      formulaSummary,
      copyText,
    },
    errorMessage: null,
  }
}

// ============================================================================
// 3. DỰ TÍNH SẢN LƯỢNG THU HOẠCH (Harvest Yield Estimator)
// ============================================================================
export interface HarvestYieldResult {
  areaSqm: number
  areaHa: number
  yieldKgPerHa: number
  totalKg: number
  totalTa: number
  totalTons: number
  formulaSummary: string
  copyText: string
}

export function calculateHarvestYield(params: {
  areaValueRaw: string | number
  areaUnit: SouthernAreaUnit
  yieldKgPerHaRaw: string | number
}): CalculatorOutcome<HarvestYieldResult> {
  const areaCheck = evaluateSouthernArea(params.areaValueRaw, params.areaUnit)
  const yieldCheck = parseViDecimalInput(params.yieldKgPerHaRaw)

  if (areaCheck.status === 'empty' && yieldCheck.status === 'empty') {
    return { status: 'empty', data: null, errorMessage: null }
  }
  if (areaCheck.status !== 'valid' || !areaCheck.data) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: areaCheck.errorMessage || 'Vui lòng nhập diện tích lớn hơn 0.',
    }
  }
  if (yieldCheck.status !== 'valid' || yieldCheck.value === null || yieldCheck.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Năng suất dự kiến (kg/ha) phải lớn hơn 0.',
    }
  }

  const areaHa = areaCheck.data.ha
  const areaSqm = areaCheck.data.sqm
  const totalKg = areaHa * yieldCheck.value
  const totalTa = totalKg / 100
  const totalTons = totalKg / 1000

  if (!Number.isFinite(totalKg) || !Number.isFinite(totalTa) || !Number.isFinite(totalTons)) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá trị nhập vượt quá giới hạn tính toán.',
    }
  }

  const totalKgStr = formatViNumber(totalKg, Number.isInteger(totalKg) ? 0 : 1)
  const totalTonsStr = formatViNumber(totalTons, 2)
  const totalTaStr = formatViNumber(totalTa, 2)
  const yieldStr = formatViNumber(yieldCheck.value, Number.isInteger(yieldCheck.value) ? 0 : 1)
  const areaSqmStr = formatViNumber(areaSqm, Number.isInteger(areaSqm) ? 0 : 1)
  const areaHaStr = formatViNumber(areaHa, 4)

  const formulaSummary =
    params.areaUnit === 'm2'
      ? `${areaSqmStr} m² × ${yieldStr} kg/ha ÷ 10.000 = ${totalKgStr} kg`
      : `${areaHaStr} ha × ${yieldStr} kg/ha = ${totalKgStr} kg`

  const copyText = [
    'Kết quả dự tính sản lượng thu hoạch (MEKAGREEN):',
    `- Diện tích quy đổi: ${areaHaStr} ha (${areaSqmStr} m²)`,
    `- Sản lượng dự kiến: ${totalKgStr} kg (${totalTaStr} tạ · ${totalTonsStr} tấn)`,
    `- Cách tính: ${formulaSummary}`,
  ].join('\n')

  return {
    status: 'valid',
    data: {
      areaSqm,
      areaHa,
      yieldKgPerHa: yieldCheck.value,
      totalKg,
      totalTa,
      totalTons,
      formulaSummary,
      copyText,
    },
    errorMessage: null,
  }
}

// ============================================================================
// 4. TÍNH HIỆU QUẢ KINH TẾ MÙA VỤ (Economic Efficiency & Break-even Calculator)
// ============================================================================
export interface EconomicEfficiencyResult {
  yieldKg: number
  pricePerKgVnd: number
  totalCostVnd: number
  revenueVnd: number
  profitVnd: number
  breakEvenPriceVnd: number
  roiPercent: number | null
  isProfitable: boolean
  formulaSummary: string
  copyText: string
}

export function calculateEconomicEfficiency(params: {
  yieldKgRaw: string | number
  pricePerKgVndRaw: string | number
  totalCostVndRaw: string | number
}): CalculatorOutcome<EconomicEfficiencyResult> {
  const yieldParsed = parseViDecimalInput(params.yieldKgRaw)
  const priceParsed = parseViIntegerInput(params.pricePerKgVndRaw)
  const costParsed = parseViIntegerInput(params.totalCostVndRaw)

  if (
    yieldParsed.status === 'empty' &&
    priceParsed.status === 'empty' &&
    costParsed.status === 'empty'
  ) {
    return { status: 'empty', data: null, errorMessage: null }
  }
  if (yieldParsed.status !== 'valid' || yieldParsed.value === null || yieldParsed.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Sản lượng thu hoạch (kg) phải lớn hơn 0 (không thể chia cho 0 khi tính giá hòa vốn).',
    }
  }
  if (priceParsed.status !== 'valid' || priceParsed.value === null || priceParsed.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá bán dự kiến (đ/kg) phải là số tiền nguyên dương (ví dụ: 28000 hoặc 28.000).',
    }
  }
  if (costParsed.status !== 'valid' || costParsed.value === null || costParsed.value < 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Tổng chi phí đầu tư (đồng) phải là số tiền nguyên không âm (ví dụ: 0 hoặc 8.500.000).',
    }
  }

  const revenueVnd = yieldParsed.value * priceParsed.value
  const profitVnd = revenueVnd - costParsed.value
  const breakEvenPriceVnd = costParsed.value / yieldParsed.value
  const roiPercent = costParsed.value > 0 ? (profitVnd / costParsed.value) * 100 : null

  if (
    !Number.isFinite(revenueVnd) ||
    !Number.isFinite(profitVnd) ||
    !Number.isFinite(breakEvenPriceVnd) ||
    (roiPercent !== null && !Number.isFinite(roiPercent))
  ) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá trị nhập vượt quá giới hạn tính toán.',
    }
  }

  const yieldStr = formatViNumber(yieldParsed.value, Number.isInteger(yieldParsed.value) ? 0 : 1)
  const priceStr = formatViNumber(priceParsed.value, 0)
  const costStr = formatViNumber(costParsed.value, 0)
  const revStr = formatViNumber(revenueVnd, 0)
  const profitStr = formatViNumber(profitVnd, 0)
  const breakEvenStr = formatViNumber(breakEvenPriceVnd, 0)

  const formulaSummary = `${yieldStr} kg × ${priceStr} đ/kg − ${costStr} đ = ${profitStr} đ`
  const copyText = [
    'Kết quả ước tính hiệu quả kinh tế mùa vụ (MEKAGREEN — chỉ dùng tham khảo, không tự ghi sổ):',
    `- Doanh thu dự kiến: ${revStr} đ`,
    `- Tổng chi phí: ${costStr} đ`,
    `- Lợi nhuận dự kiến: ${profitStr} đ`,
    `- Giá bán hòa vốn: ${breakEvenStr} đ/kg`,
    roiPercent !== null ? `- Tỷ suất lợi nhuận / chi phí: ${formatViNumber(roiPercent, 1)}%` : null,
    `- Cách tính: ${formulaSummary}`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    status: 'valid',
    data: {
      yieldKg: yieldParsed.value,
      pricePerKgVnd: priceParsed.value,
      totalCostVnd: costParsed.value,
      revenueVnd,
      profitVnd,
      breakEvenPriceVnd,
      roiPercent,
      isProfitable: profitVnd >= 0,
      formulaSummary,
      copyText,
    },
    errorMessage: null,
  }
}

// ============================================================================
// 5. CHUYỂN ĐỔI ĐƠN VỊ NÔNG NGHIỆP (Area & Weight Unit Converter)
// ============================================================================
export type CongConventionSqm = 1000 | 1296
export type AgriculturalAreaInputUnit = 'ha' | 'm2' | 'cong'
export type AgriculturalWeightUnit = 'gram' | 'kg' | 'ta' | 'tan'

export interface AreaUnitConversionResult {
  inputValue: number
  inputUnit: AgriculturalAreaInputUnit
  congConventionSqm: CongConventionSqm
  sqm: number
  ha: number
  congSelected: number
  congNho: number
  congLon: number
  factorNote: string
  copyText: string
}

export function convertAgriculturalArea(params: {
  rawValue: string | number
  inputUnit: AgriculturalAreaInputUnit
  congConventionSqm: CongConventionSqm
}): CalculatorOutcome<AreaUnitConversionResult> {
  const mappedUnit: SouthernAreaUnit =
    params.inputUnit === 'cong'
      ? params.congConventionSqm === 1296
        ? 'cong_lon'
        : 'cong_nho'
      : params.inputUnit

  const base = evaluateSouthernArea(params.rawValue, mappedUnit)
  if (base.status !== 'valid' || !base.data) {
    return { status: base.status, data: null, errorMessage: base.errorMessage }
  }

  const parsedInput = parseViDecimalInput(params.rawValue).value!
  const congSelected = params.congConventionSqm === 1296 ? base.data.congLon : base.data.congNho
  const factorNote = `Quy ước đang chọn: 1 ha = 10.000 m² · 1 công = ${formatViNumber(params.congConventionSqm, 0)} m²`

  const copyText = [
    'Kết quả chuyển đổi diện tích (MEKAGREEN):',
    `- ${factorNote}`,
    `- Mét vuông: ${formatViNumber(base.data.sqm, Number.isInteger(base.data.sqm) ? 0 : 2)} m²`,
    `- Hecta: ${formatViNumber(base.data.ha, 4)} ha`,
    `- Công (${formatViNumber(params.congConventionSqm, 0)} m²): ${formatViNumber(congSelected, 2)} công`,
  ].join('\n')

  return {
    status: 'valid',
    data: {
      inputValue: parsedInput,
      inputUnit: params.inputUnit,
      congConventionSqm: params.congConventionSqm,
      sqm: base.data.sqm,
      ha: base.data.ha,
      congSelected,
      congNho: base.data.congNho,
      congLon: base.data.congLon,
      factorNote,
      copyText,
    },
    errorMessage: null,
  }
}

const GRAMS_PER_WEIGHT_UNIT: Record<AgriculturalWeightUnit, number> = {
  gram: 1,
  kg: 1000,
  ta: 100_000,
  tan: 1_000_000,
}

export interface WeightUnitConversionResult {
  inputValue: number
  inputUnit: AgriculturalWeightUnit
  gram: number
  kg: number
  ta: number
  tan: number
  factorNote: string
  copyText: string
}

export function convertAgriculturalWeight(params: {
  rawValue: string | number
  inputUnit: AgriculturalWeightUnit
}): CalculatorOutcome<WeightUnitConversionResult> {
  const parsed = parseViDecimalInput(params.rawValue)
  if (parsed.status === 'empty') {
    return { status: 'empty', data: null, errorMessage: null }
  }
  if (parsed.status !== 'valid' || parsed.value === null || parsed.value <= 0) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Khối lượng cần quy đổi phải là số dương lớn hơn 0.',
    }
  }

  const gram = parsed.value * GRAMS_PER_WEIGHT_UNIT[params.inputUnit]
  const kg = gram / 1000
  const ta = kg / 100
  const tan = kg / 1000

  if (
    !Number.isFinite(gram) ||
    !Number.isFinite(kg) ||
    !Number.isFinite(ta) ||
    !Number.isFinite(tan)
  ) {
    return {
      status: 'invalid_input',
      data: null,
      errorMessage: 'Giá trị khối lượng vượt quá giới hạn tính toán.',
    }
  }

  const factorNote = 'Hệ số chuẩn: 1 tấn = 10 tạ = 1.000 kg = 1.000.000 g'
  const copyText = [
    'Kết quả chuyển đổi khối lượng (MEKAGREEN):',
    `- ${factorNote}`,
    `- Gram: ${formatViNumber(gram, Number.isInteger(gram) ? 0 : 2)} g`,
    `- Kilogram: ${formatViNumber(kg, Number.isInteger(kg) ? 0 : 3)} kg`,
    `- Tạ: ${formatViNumber(ta, Number.isInteger(ta) ? 0 : 3)} tạ`,
    `- Tấn: ${formatViNumber(tan, Number.isInteger(tan) ? 0 : 4)} tấn`,
  ].join('\n')

  return {
    status: 'valid',
    data: {
      inputValue: parsed.value,
      inputUnit: params.inputUnit,
      gram,
      kg,
      ta,
      tan,
      factorNote,
      copyText,
    },
    errorMessage: null,
  }
}

export { SQM_PER_UNIT }
