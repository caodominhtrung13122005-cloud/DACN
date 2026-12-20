import test from 'node:test'
import assert from 'node:assert/strict'

import {
  CUSTOM_CROP_SLUG,
  addCustomSeasonTask,
  buildPlanting2DModel,
  buildProductionAreaPrefillParams,
  buildVerifiedSeasonPlan,
  calculateOrchardSeeds,
  calculateRiceSeeds,
  convertSouthernArea,
  evaluateOrchardDesign,
  evaluateRiceDesign,
  evaluateSouthernArea,
  formatAreaValueVi,
  getSelectedReminderItems,
  getSupportedCycleModes,
  parseStageDurationRule,
  reconcileReminderSelection,
  removeCustomSeasonTask,
  resolveCropSelectionOnLoad,
  switchPlantingModeState,
  toggleReminderItem,
  updateCustomSeasonTask,
  updateMilestoneDateOverride,
  validateSeasonDateOrder,
  type StageInputLike,
} from '../../src/features/farming-tools/calculators.ts'
import {
  CROP_SALINITY_PROFILES,
  evaluateSalinity,
  evaluateSalinityCondition,
} from '../../src/features/farming-tools/salinityThresholds.ts'
import {
  CROP_SOIL_PH_PROFILES,
  evaluateSoilPhCondition,
} from '../../src/features/farming-tools/soilPhThresholds.ts'

// Exact 10 published MySQL crops & 40 real growth_stages mirrored from local DB for deterministic testing
const MYSQL_PUBLISHED_STAGES: Record<string, StageInputLike[]> = {
  xoai: [
    { order_index: 1, stage_name: 'Sau thu hoạch & Tỉa cành tạo tán', approximate_duration_days: '30 - 45 ngày' },
    { order_index: 2, stage_name: 'Ra đọt non & Phát triển tán lá', approximate_duration_days: '40 - 60 ngày' },
    { order_index: 3, stage_name: 'Phân hóa mầm hoa & Trổ bông', approximate_duration_days: '20 - 30 ngày' },
    { order_index: 4, stage_name: 'Đậu trái & Phát triển quả non', approximate_duration_days: '60 - 75 ngày' },
    { order_index: 5, stage_name: 'Chín & Thu hoạch', approximate_duration_days: '10 - 15 ngày' },
  ],
  'sau-rieng': [
    { order_index: 1, stage_name: 'Phục hồi sau thu hoạch & Vệ sinh vườn', approximate_duration_days: 'Theo sức cây từng vườn' },
    { order_index: 2, stage_name: 'Ra cơi đọt & Phát triển bộ lá', approximate_duration_days: 'Theo chu kỳ cơi đọt' },
    { order_index: 3, stage_name: 'Phân hóa mầm hoa, Ra hoa & Tỉa hoa', approximate_duration_days: 'Theo thời tiết và giống' },
    { order_index: 4, stage_name: 'Đậu trái, Tỉa trái & Thu hoạch', approximate_duration_days: 'Theo giống canh tác' },
  ],
  'lua-nuoc': [
    { order_index: 1, stage_name: 'Chuẩn bị đất & Gieo sạ đồng loạt', approximate_duration_days: 'Trước sạ - 10 ngày sau sạ' },
    { order_index: 2, stage_name: 'Đẻ nhánh & Quản lý nước ướt - khô xen kẽ (AWD)', approximate_duration_days: '15 - 40 ngày sau sạ' },
    { order_index: 3, stage_name: 'Làm đòng & Trỗ bông', approximate_duration_days: '45 - 75 ngày sau sạ' },
    { order_index: 4, stage_name: 'Chín, Thu hoạch & Quản lý rơm rạ', approximate_duration_days: '75 - 100 ngày sau sạ' },
  ],
  'buoi-da-xanh': [
    { order_index: 1, stage_name: 'Sau thu hoạch, Tỉa cành & Phục hồi rễ', approximate_duration_days: 'Theo sức cây sau thu hoạch' },
    { order_index: 2, stage_name: 'Ra đọt non đồng loạt & Quản lý rầy chổng cánh', approximate_duration_days: 'Theo chu kỳ đợt đọt non' },
    { order_index: 3, stage_name: 'Ra hoa, Đậu trái & Tuyển trái', approximate_duration_days: 'Theo thời tiết và giống canh tác' },
    { order_index: 4, stage_name: 'Bao trái, Nuôi trái & Thu hoạch', approximate_duration_days: 'Theo giống và yêu cầu thu mua' },
  ],
  'chom-chom': [
    { order_index: 1, stage_name: 'Tỉa cành sau thu hoạch & Nuôi đọt non', approximate_duration_days: 'Theo sức cây (2 - 3 đợt đọt)' },
    { order_index: 2, stage_name: 'Xiết nước phân hóa mầm hoa & Trổ bông', approximate_duration_days: '20 - 30 ngày (tùy giống và đất)' },
    { order_index: 3, stage_name: 'Đậu trái, Nuôi trái & Phòng nứt trái', approximate_duration_days: 'Theo giống (Nhãn, Java, Thái)' },
    { order_index: 4, stage_name: 'Thu hoạch & Bảo quản sau thu hoạch', approximate_duration_days: 'Theo nhiều đợt chín của chùm quả' },
  ],
  'mit-thai': [
    { order_index: 1, stage_name: 'Phục hồi sau thu hoạch & Tỉa cành tạo tán', approximate_duration_days: 'Theo sức cây từng vườn' },
    { order_index: 2, stage_name: 'Ra bông & Tuyển trái', approximate_duration_days: 'Theo giống và điều kiện thời tiết' },
    { order_index: 3, stage_name: 'Bao trái & Nuôi trái phát triển múi', approximate_duration_days: 'Theo giống và mùa vụ' },
    { order_index: 4, stage_name: 'Thu hoạch đúng độ già thương phẩm', approximate_duration_days: 'Theo giống và yêu cầu thu mua' },
  ],
  nhan: [
    { order_index: 1, stage_name: 'Tỉa cành sau thu hoạch & Nuôi đọt đồng loạt', approximate_duration_days: 'Theo chu kỳ 2 - 3 đợt đọt non' },
    { order_index: 2, stage_name: 'Xử lý ra hoa & Trổ bông', approximate_duration_days: 'Theo giống và điều kiện thời tiết' },
    { order_index: 3, stage_name: 'Đậu trái, Nuôi trái & Phòng rụng trái', approximate_duration_days: 'Theo giống canh tác' },
    { order_index: 4, stage_name: 'Thu hoạch & Phân loại chùm quả', approximate_duration_days: 'Theo độ chín từng giống' },
  ],
  'thanh-long': [
    { order_index: 1, stage_name: 'Vệ sinh vườn, Tỉa cành & Bón hữu cơ', approximate_duration_days: 'Định kỳ sau mỗi đợt thu hoạch' },
    { order_index: 2, stage_name: 'Ra nụ, Xử lý trái vụ & Thụ phấn', approximate_duration_days: 'Theo vụ thuận hoặc lịch thắp đèn trái vụ' },
    { order_index: 3, stage_name: 'Bao trái & Nuôi trái lớn', approximate_duration_days: '28 - 35 ngày sau nở hoa' },
    { order_index: 4, stage_name: 'Thu hoạch & Đóng gói', approximate_duration_days: 'Thu hoạch gọn theo lứa chín' },
  ],
  'dua-xiem': [
    { order_index: 1, stage_name: 'Bồi bùn mương liếp & Bón phân cân đối', approximate_duration_days: 'Định kỳ hằng năm / 2 - 3 tháng' },
    { order_index: 2, stage_name: 'Quản lý sinh học sâu hại đọt và thân', approximate_duration_days: 'Theo dõi liên tục quanh năm' },
    { order_index: 3, stage_name: 'Nuôi buồng & Thu hoạch dừa uống nước', approximate_duration_days: 'Định kỳ 20 - 30 ngày/lứa buồng' },
  ],
  'cam-sanh': [
    { order_index: 1, stage_name: 'Phục hồi sau thu hoạch & Bảo vệ bộ rễ', approximate_duration_days: 'Theo sức cây sau thu hoạch' },
    { order_index: 2, stage_name: 'Ra đọt non đồng loạt & Phòng rầy chổng cánh', approximate_duration_days: 'Theo đợt đọt non' },
    { order_index: 3, stage_name: 'Ra hoa, Đậu trái & Nuôi trái', approximate_duration_days: 'Theo thời tiết và tuổi vườn' },
    { order_index: 4, stage_name: 'Chín & Thu hoạch', approximate_duration_days: 'Khi trái đạt độ ngọt chuẩn' },
  ],
}

// ===========================================================================
// 1. MODULE 1: AREA CONVERSION, PLANTING DESIGN, SMALL PLOTS & SVG 2D MODEL
// ===========================================================================

test('Module 1: Southern area conversion across ha, m2, cong_lon (1296), cong_nho (1000)', () => {
  const fromCongLon = evaluateSouthernArea('5', 'cong_lon')
  assert.equal(fromCongLon.status, 'valid')
  assert.equal(fromCongLon.data?.sqm, 6480)
  assert.equal(fromCongLon.data?.ha, 0.648)
  assert.equal(fromCongLon.data?.congNho, 6.48)
  assert.equal(fromCongLon.data?.congLon, 5)

  const fromHa = evaluateSouthernArea('1,5', 'ha')
  assert.equal(fromHa.status, 'valid')
  assert.equal(fromHa.data?.sqm, 15000)
  assert.equal(fromHa.data?.congNho, 15)
  assert.ok(Math.abs((fromHa.data?.congLon ?? 0) - 15000 / 1296) < 1e-9)

  // Large area should NOT be rejected by arbitrary agronomic caps
  const largePlot = evaluateSouthernArea(25000, 'ha')
  assert.equal(largePlot.status, 'valid')
  assert.equal(largePlot.data?.sqm, 250000000)

  // Empty, zero, negative, non-finite, malformed inputs
  assert.equal(evaluateSouthernArea('', 'ha').status, 'empty')
  assert.equal(evaluateSouthernArea(0, 'm2').status, 'invalid_input')
  assert.equal(evaluateSouthernArea(-5, 'cong_lon').status, 'invalid_input')
  assert.equal(evaluateSouthernArea(Number.NaN, 'ha').status, 'invalid_input')
  assert.equal(evaluateSouthernArea(Number.POSITIVE_INFINITY, 'ha').status, 'invalid_input')
  assert.equal(evaluateSouthernArea('abc', 'm2').status, 'invalid_input')
  assert.equal(convertSouthernArea(0, 'ha'), null)
})

test('Module 1 (Bug #8): Small areas < 100 m2 never round to 0,00 ha and prefill with m2', () => {
  const fiftySqm = evaluateSouthernArea(50, 'm2')
  assert.equal(fiftySqm.status, 'valid')
  assert.equal(fiftySqm.data?.ha, 0.005)
  const formattedHa = formatAreaValueVi(fiftySqm.data!.ha, 'ha')
  assert.notEqual(formattedHa, '0')
  assert.notEqual(formattedHa, '0,00')
  assert.ok(formattedHa.includes('005'), `Expected non-zero precision for 50 m2, got ${formattedHa}`)

  const tenSqmHa = formatAreaValueVi(0.001, 'ha')
  assert.ok(tenSqmHa.includes('001'))

  const prefillSmall = buildProductionAreaPrefillParams(50)
  assert.deepEqual(prefillSmall, { area_value: '50', area_unit: 'm2' })

  const prefillBoundary99 = buildProductionAreaPrefillParams(99.5)
  assert.deepEqual(prefillBoundary99, { area_value: '99.5', area_unit: 'm2' })

  const prefillLarge = buildProductionAreaPrefillParams(6480)
  assert.deepEqual(prefillLarge, { area_value: '0.648', area_unit: 'ha' })

  assert.equal(buildProductionAreaPrefillParams(0), null)
})

test('Module 1: Orchard density, effective area, reserve plants, IEEE-754 precision & no arbitrary caps', () => {
  // 5 công lớn = 6480 m², 6x6m, trừ mương 10%, dự phòng 5%
  const res = evaluateOrchardDesign({
    areaSqm: 6480,
    rowSpacingM: 6,
    plantSpacingM: 6,
    canalLossPercent: 10,
    reservePercent: 5,
  })
  assert.equal(res.status, 'valid')
  assert.equal(res.data?.effectiveAreaSqm, 5832)
  assert.equal(res.data?.basePlants, 162)
  assert.equal(res.data?.totalPlants, 171)
  assert.equal(res.data?.reservePlants, 9)
  assert.equal(res.data?.isZeroPlantResult, false)

  // Floating-point edge case: 100 base plants + 10% reserve MUST be 110 (not 111!)
  const exactTenPct = calculateOrchardSeeds({
    areaSqm: 1000,
    rowSpacingM: 5,
    plantSpacingM: 2,
    canalLossPercent: 0,
    reservePercent: 10,
  })
  assert.equal(exactTenPct?.basePlants, 100)
  assert.equal(exactTenPct?.totalPlants, 110)
  assert.equal(exactTenPct?.reservePlants, 10)

  // No arbitrary agronomic clamping on canalLoss (e.g. 70% is mathematically valid < 100%)
  const highCanal = evaluateOrchardDesign({
    areaSqm: 1000,
    rowSpacingM: 5,
    plantSpacingM: 5,
    canalLossPercent: 70,
    reservePercent: 0,
  })
  assert.equal(highCanal.status, 'valid')
  assert.equal(highCanal.data?.effectiveAreaSqm, 300)
  assert.equal(highCanal.data?.basePlants, 12)

  // Invalid mathematical inputs rejected cleanly
  assert.equal(
    evaluateOrchardDesign({ areaSqm: 1000, rowSpacingM: 6, plantSpacingM: 6, canalLossPercent: 100, reservePercent: 0 }).status,
    'invalid_input'
  )
  assert.equal(
    evaluateOrchardDesign({ areaSqm: 1000, rowSpacingM: 6, plantSpacingM: 6, canalLossPercent: -5, reservePercent: 0 }).status,
    'invalid_input'
  )
  assert.equal(
    evaluateOrchardDesign({ areaSqm: 1000, rowSpacingM: 0, plantSpacingM: 6, canalLossPercent: 10, reservePercent: 5 }).status,
    'invalid_input'
  )
})

test('Module 1 (Bug #6 & SVG 2D): Rice mode defaults canal loss to 0%, zero plants produces ZERO fake SVG plants', () => {
  const switchedToRice = switchPlantingModeState(
    { mode: 'orchard', canalLossPercent: '20', lastOrchardCanalLossPercent: '20' },
    'rice'
  )
  assert.equal(switchedToRice.mode, 'rice')
  assert.equal(switchedToRice.canalLossPercent, '0')
  assert.equal(switchedToRice.lastOrchardCanalLossPercent, '20')

  const switchedBack = switchPlantingModeState(switchedToRice, 'orchard')
  assert.equal(switchedBack.mode, 'orchard')
  assert.equal(switchedBack.canalLossPercent, '20')

  const rice = evaluateRiceDesign({
    areaSqm: 10000,
    seedRateKgPerHa: 80,
    reservePercent: 10,
    canalLossPercent: 0,
  })
  assert.equal(rice.status, 'valid')
  assert.equal(rice.data?.baseKg, 80)
  assert.equal(rice.data?.reserveKg, 8)
  assert.equal(rice.data?.totalKg, 88)
  assert.equal(calculateRiceSeeds(10000, 80, 0)?.totalKg, 80)

  // Zero-plant small plot (20 m² with 6x6 = 36 m²/plant -> 0 plants)
  const zeroPlot = evaluateOrchardDesign({
    areaSqm: 20,
    rowSpacingM: 6,
    plantSpacingM: 6,
    canalLossPercent: 0,
    reservePercent: 10,
  })
  assert.equal(zeroPlot.status, 'valid')
  assert.equal(zeroPlot.data?.basePlants, 0)
  assert.equal(zeroPlot.data?.totalPlants, 0)
  assert.equal(zeroPlot.data?.isZeroPlantResult, true)

  const zeroSvg = buildPlanting2DModel({
    mode: 'orchard',
    orchardOutcome: zeroPlot,
    rowSpacingM: 6,
    plantSpacingM: 6,
  })
  assert.equal(zeroSvg.status, 'zero_plants')
  assert.equal(zeroSvg.showPlants, false)
  assert.equal(zeroSvg.plants.length, 0)

  // Invalid input -> SVG produces zero fake plants
  const invalidSvg = buildPlanting2DModel({
    mode: 'orchard',
    orchardOutcome: evaluateOrchardDesign({ areaSqm: -10, rowSpacingM: 6, plantSpacingM: 6, canalLossPercent: 0, reservePercent: 0 }),
  })
  assert.equal(invalidSvg.status, 'invalid')
  assert.equal(invalidSvg.plants.length, 0)

  // Valid orchard -> SVG ready with bounded representative coordinates
  const validOrchard = evaluateOrchardDesign({ areaSqm: 6480, rowSpacingM: 6, plantSpacingM: 6, canalLossPercent: 10, reservePercent: 5 })
  const readySvg = buildPlanting2DModel({
    mode: 'orchard',
    orchardOutcome: validOrchard,
    rowSpacingM: 6,
    plantSpacingM: 6,
  })
  assert.equal(readySvg.status, 'ready')
  assert.equal(readySvg.showPlants, true)
  assert.ok(readySvg.plants.length > 0)
  assert.equal(readySvg.actualTotalPlants, 171)
  assert.equal(readySvg.canalBandRatio, 0.1)

  // Valid rice -> strip model, zero orchard plant dots
  const riceSvg = buildPlanting2DModel({
    mode: 'rice',
    riceOutcome: rice,
    seedRateKgPerHa: 80,
  })
  assert.equal(riceSvg.status, 'ready')
  assert.equal(riceSvg.plants.length, 0)
  assert.ok(riceSvg.riceStripCount >= 4)
  assert.equal(riceSvg.canalBandRatio, 0)
})

// ===========================================================================
// 2. MODULE 2: SEASON PLANNER (ALL 10 PUBLISHED CROPS + CUSTOM CROP)
// ===========================================================================

test('Module 2: Stage duration parser accurately distinguishes verified NSS, verified day-ranges, and qualitative notes', () => {
  assert.deepEqual(parseStageDurationRule('Trước sạ - 10 ngày sau sạ'), {
    kind: 'days_after_sowing',
    startOffsetDays: 0,
    endOffsetDays: 10,
    rawText: 'Trước sạ - 10 ngày sau sạ',
  })
  assert.deepEqual(parseStageDurationRule('45 - 75 ngày sau sạ'), {
    kind: 'days_after_sowing',
    startOffsetDays: 45,
    endOffsetDays: 75,
    rawText: '45 - 75 ngày sau sạ',
  })
  assert.deepEqual(parseStageDurationRule('30 - 45 ngày'), {
    kind: 'duration_days',
    minDays: 30,
    maxDays: 45,
    midpointDays: 38,
    rawText: '30 - 45 ngày',
  })
  assert.equal(parseStageDurationRule('Theo sức cây từng vườn').kind, 'qualitative_reference')
  assert.equal(parseStageDurationRule('Định kỳ hằng năm / 2 - 3 tháng').kind, 'qualitative_reference')
})

test('Module 2 (Bug #1 & #2): All 10 published MySQL crops across both orchard cycleModes without arbitrary even splitting', () => {
  const startDate = '2026-12-01'

  // 1. Lúa nước (short_cycle, QĐ 145 NSS offsets: 0, +15, +45, +75 -> harvest +75..+100)
  assert.deepEqual(getSupportedCycleModes('lua-nuoc'), ['short_cycle'])
  const ricePlan = buildVerifiedSeasonPlan({
    cropSlug: 'lua-nuoc',
    cycleMode: 'short_cycle',
    startDateIso: startDate,
    stages: MYSQL_PUBLISHED_STAGES['lua-nuoc'],
  })
  assert.equal(ricePlan.status, 'ready')
  assert.equal(ricePlan.milestones.length, 4)
  assert.deepEqual(
    ricePlan.milestones.map((m) => m.dateIso),
    ['2026-12-01', '2026-12-16', '2027-01-15', '2027-02-14']
  )
  assert.ok(ricePlan.milestones.every((m) => m.isVerifiedTiming))
  assert.equal(ricePlan.expectedHarvestStartIso, '2027-02-14')
  assert.equal(ricePlan.expectedHarvestEndIso, '2027-03-11')

  // 2. Xoài (orchard_flower vs orchard_full, verified QĐ 115 durations)
  assert.deepEqual(getSupportedCycleModes('xoai'), ['orchard_flower', 'orchard_full'])
  const mangoFlower = buildVerifiedSeasonPlan({
    cropSlug: 'xoai',
    cycleMode: 'orchard_flower',
    startDateIso: startDate,
    stages: MYSQL_PUBLISHED_STAGES.xoai,
  })
  assert.equal(mangoFlower.milestones.length, 3) // stages [3, 4, 5]
  assert.equal(mangoFlower.milestones[0].orderIndex, 3)
  assert.equal(mangoFlower.milestones[0].dateIso, '2026-12-01')
  assert.equal(mangoFlower.milestones[1].dateIso, '2026-12-26') // +25 (mid 20-30)
  assert.equal(mangoFlower.milestones[2].dateIso, '2027-03-04') // +25+68 = +93
  assert.equal(mangoFlower.harvestTimingBasis, 'verified_source')

  const mangoFull = buildVerifiedSeasonPlan({
    cropSlug: 'xoai',
    cycleMode: 'orchard_full',
    startDateIso: startDate,
    stages: MYSQL_PUBLISHED_STAGES.xoai,
  })
  assert.equal(mangoFull.milestones.length, 5) // stages [1..5]
  assert.equal(mangoFull.milestones[0].orderIndex, 1)
  assert.equal(mangoFull.milestones[4].dateIso, '2027-05-31') // +38+50+25+68 = +181

  // 3. Remaining 8 perennial crops: verify both orchard_flower and orchard_full, and NO arbitrary linear splitting on qualitative stages
  const otherPerennials = ['sau-rieng', 'buoi-da-xanh', 'chom-chom', 'mit-thai', 'nhan', 'thanh-long', 'dua-xiem', 'cam-sanh']
  for (const slug of otherPerennials) {
    assert.deepEqual(getSupportedCycleModes(slug), ['orchard_flower', 'orchard_full'], `Perennial modes for ${slug}`)
    const fullPlan = buildVerifiedSeasonPlan({
      cropSlug: slug,
      cycleMode: 'orchard_full',
      startDateIso: startDate,
      stages: MYSQL_PUBLISHED_STAGES[slug],
    })
    const flowerPlan = buildVerifiedSeasonPlan({
      cropSlug: slug,
      cycleMode: 'orchard_flower',
      startDateIso: startDate,
      stages: MYSQL_PUBLISHED_STAGES[slug],
    })
    assert.equal(fullPlan.status, 'ready', `Full plan ready for ${slug}`)
    assert.equal(flowerPlan.status, 'ready', `Flower plan ready for ${slug}`)
    assert.ok(
      flowerPlan.milestones.length < fullPlan.milestones.length,
      `orchard_flower must trim pre-flowering stages for ${slug}`
    )
    assert.equal(fullPlan.milestones[0].dateIso, startDate)
    assert.equal(flowerPlan.milestones[0].dateIso, startDate)
  }

  // Specifically verify qualitative-only crop (Sầu riêng) does NOT invent evenly spaced middle dates
  const durianFull = buildVerifiedSeasonPlan({
    cropSlug: 'sau-rieng',
    cycleMode: 'orchard_full',
    startDateIso: startDate,
    expectedHarvestStartIso: '2027-05-01',
    expectedHarvestEndIso: '2027-05-20',
    stages: MYSQL_PUBLISHED_STAGES['sau-rieng'],
  })
  assert.equal(durianFull.milestones[0].dateIso, startDate)
  assert.equal(durianFull.milestones[1].dateIso, null)
  assert.equal(durianFull.milestones[1].dateBasis, 'reference_unscheduled')
  assert.equal(durianFull.milestones[2].dateIso, null)
  assert.equal(durianFull.milestones[3].dateIso, '2027-05-01')
  assert.equal(durianFull.milestones[3].dateBasis, 'reference_harvest_anchor')
})

test('Module 2 (Bug #2, #3, #6): Independent date editing, date-order validation, custom crop persistence & ghost-free reminder count', () => {
  // Independent milestone date override
  let overrides = updateMilestoneDateOverride({}, 'stage-2', '2027-01-10')
  const editedDurian = buildVerifiedSeasonPlan({
    cropSlug: 'sau-rieng',
    cycleMode: 'orchard_full',
    startDateIso: '2026-12-01',
    stages: MYSQL_PUBLISHED_STAGES['sau-rieng'],
    customDateOverrides: overrides,
  })
  assert.equal(editedDurian.milestones[1].dateIso, '2027-01-10')
  assert.equal(editedDurian.milestones[1].dateBasis, 'user_custom')
  assert.equal(editedDurian.milestones[2].dateIso, null) // untouched sibling remains independent

  // Date-order validation (start <= harvest_start <= harvest_end + reject fake calendar dates)
  assert.equal(validateSeasonDateOrder('2026-12-01', '2027-03-01', '2027-03-15').valid, true)
  assert.equal(validateSeasonDateOrder('2026-12-01', '2026-11-30', '2027-03-15').valid, false)
  assert.equal(validateSeasonDateOrder('2026-12-01', '2027-03-15', '2027-03-10').valid, false)
  assert.equal(validateSeasonDateOrder('2026-02-30', '2026-04-01', '2026-04-10').valid, false)

  // Bug #3: Choosing "Cây trồng khác" never jumps back when published crop list finishes loading
  assert.equal(resolveCropSelectionOnLoad(CUSTOM_CROP_SLUG, ['xoai', 'sau-rieng']), CUSTOM_CROP_SLUG)
  assert.equal(resolveCropSelectionOnLoad('buoi-da-xanh', ['xoai', 'buoi-da-xanh']), 'buoi-da-xanh')

  // Custom crop tasks CRUD + timeline
  let tasks = addCustomSeasonTask([], 'Cày ải làm đất', '2026-12-05', 'Làm cỏ và bón vôi')
  tasks = addCustomSeasonTask(tasks, 'Bón lót hữu cơ', '2026-12-12')
  assert.equal(tasks.length, 2)
  tasks = updateCustomSeasonTask(tasks, tasks[0].key, { dateIso: '2026-12-07' })
  assert.equal(tasks[0].dateIso, '2026-12-07')

  const customPlan = buildVerifiedSeasonPlan({
    cropSlug: CUSTOM_CROP_SLUG,
    cycleMode: 'short_cycle',
    startDateIso: '2026-12-01',
    expectedHarvestStartIso: '2027-02-20',
    expectedHarvestEndIso: '2027-03-01',
    stages: [],
    customTasks: tasks,
  })
  assert.equal(customPlan.status, 'ready')
  assert.equal(customPlan.isCustomCrop, true)
  assert.equal(customPlan.milestones.length, 2)
  assert.equal(customPlan.milestones[0].dateIso, '2026-12-07')
  assert.equal(customPlan.listingRecommendStartIso, '2027-01-21')

  // Bug #6: Reminder selection reconciles stale/ghost keys after task deletion or crop switch
  const checklist = tasks.map((t) => ({
    key: t.key,
    title: t.title,
    dueDateIso: t.dateIso,
    reminderType: 'OTHER' as const,
  }))
  let selected: Record<string, boolean> = { 'ghost-old-stage': true }
  selected = toggleReminderItem(selected, checklist[0].key, checklist)
  selected = toggleReminderItem(selected, checklist[1].key, checklist)
  assert.equal(getSelectedReminderItems(selected, checklist).selectedCount, 2)
  assert.equal(reconcileReminderSelection(selected, checklist)['ghost-old-stage'], undefined)

  // Remove first task -> counter drops cleanly to 1 (zero ghost count)
  const remainingTasks = removeCustomSeasonTask(tasks, tasks[0].key)
  const remainingChecklist = remainingTasks.map((t) => ({
    key: t.key,
    title: t.title,
    dueDateIso: t.dateIso,
    reminderType: 'OTHER' as const,
  }))
  assert.equal(getSelectedReminderItems(selected, remainingChecklist).selectedCount, 1)
})

// ===========================================================================
// 3. MODULE 3: SALINITY & SOIL pH EVALUATION (BOUNDARIES, UNITS, SOURCES)
// ===========================================================================

test('Module 3 (Salinity): All 9 verified crops, boundaries, Rice growth stages, >35‰ handling & EC/Thanh long insufficient_data', () => {
  assert.equal(CROP_SALINITY_PROFILES.length, 9)

  // Sầu riêng boundaries per QĐ 116 Tr. 3 (< 0.5‰): safe <= 0.3, warning (0.3, 0.5), danger >= 0.5
  const durianSafe0 = evaluateSalinityCondition({ cropSlug: 'sau-rieng', rawValue: '0', unit: 'ppt' })
  assert.equal(durianSafe0.status, 'evaluated')
  assert.equal(durianSafe0.level, 'safe')
  assert.ok(durianSafe0.source?.organization.includes('SOFRI'))

  const durianSafeEdge = evaluateSalinityCondition({ cropSlug: 'sau-rieng', rawValue: '0,3', unit: 'g_per_l' })
  assert.equal(durianSafeEdge.status, 'evaluated')
  assert.equal(durianSafeEdge.level, 'safe')

  const durianWarn49 = evaluateSalinityCondition({ cropSlug: 'sau-rieng', rawValue: '0,49', unit: 'ppt' })
  assert.equal(durianWarn49.status, 'evaluated')
  assert.equal(durianWarn49.level, 'warning')

  const durianDanger50 = evaluateSalinityCondition({ cropSlug: 'sau-rieng', rawValue: 0.5, unit: 'ppt' })
  assert.equal(durianDanger50.status, 'evaluated')
  assert.equal(durianDanger50.level, 'danger')

  const durianDanger51 = evaluateSalinityCondition({ cropSlug: 'sau-rieng', rawValue: 0.51, unit: 'ppt' })
  assert.equal(durianDanger51.status, 'evaluated')
  assert.equal(durianDanger51.level, 'danger')
  assert.equal(durianDanger51.exceedsStandardIrrigationRange, false)

  // Bưởi da xanh keeps standard 0.8‰ safe / 1.5‰ warning (never confused with 8‰ rootstock)
  assert.equal(evaluateSalinityCondition({ cropSlug: 'buoi-da-xanh', rawValue: '0,8', unit: 'ppt' }).level, 'safe')
  assert.equal(evaluateSalinityCondition({ cropSlug: 'buoi-da-xanh', rawValue: '1,5', unit: 'ppt' }).level, 'warning')
  assert.equal(evaluateSalinityCondition({ cropSlug: 'buoi-da-xanh', rawValue: '1,6', unit: 'ppt' }).level, 'danger')

  // Owner directive: > 35‰ is NOT physically impossible -> remains valid `evaluated` + `danger` with clear source-range note
  const hypersaline = evaluateSalinityCondition({ cropSlug: 'xoai', rawValue: 45, unit: 'ppt' })
  assert.equal(hypersaline.status, 'evaluated')
  assert.equal(hypersaline.level, 'danger')
  assert.equal(hypersaline.exceedsStandardIrrigationRange, true)
  assert.ok(hypersaline.rangeContextNote && hypersaline.rangeContextNote.includes('35'))
  assert.ok(hypersaline.source !== null)

  // Only mathematically impossible ppt (> 1000‰) or negative or non-numeric is `invalid_input`
  assert.equal(evaluateSalinityCondition({ cropSlug: 'xoai', rawValue: 1000, unit: 'ppt' }).status, 'evaluated')
  assert.equal(evaluateSalinityCondition({ cropSlug: 'xoai', rawValue: 1000.1, unit: 'ppt' }).status, 'invalid_input')
  assert.equal(evaluateSalinityCondition({ cropSlug: 'xoai', rawValue: -0.1, unit: 'ppt' }).status, 'invalid_input')
  assert.equal(evaluateSalinityCondition({ cropSlug: 'xoai', rawValue: 'không biết', unit: 'ppt' }).status, 'invalid_input')
  assert.equal(evaluateSalinityCondition({ cropSlug: 'xoai', rawValue: '', unit: 'ppt' }).status, 'empty')

  // Lúa nước stage-specific thresholds: 0.9‰ is warning in ma-lam-dong (0.8..1.0) vs safe in de-nhanh (<= 1.0)
  const riceSeedling = evaluateSalinityCondition({ cropSlug: 'lua-nuoc', rawValue: 0.9, unit: 'ppt', stageKey: 'ma-lam-dong' })
  assert.equal(riceSeedling.status, 'evaluated')
  assert.equal(riceSeedling.level, 'warning')
  assert.ok(riceSeedling.source?.organization.includes('CLRRI'))

  const riceTillering = evaluateSalinityCondition({ cropSlug: 'lua-nuoc', rawValue: 0.9, unit: 'ppt', stageKey: 'de-nhanh' })
  assert.equal(riceTillering.status, 'evaluated')
  assert.equal(riceTillering.level, 'safe')

  const riceSeedlingDanger = evaluateSalinityCondition({ cropSlug: 'lua-nuoc', rawValue: 1.2, unit: 'ppt', stageKey: 'ma-lam-dong' })
  assert.equal(riceSeedlingDanger.level, 'danger')

  const riceTilleringWarn = evaluateSalinityCondition({ cropSlug: 'lua-nuoc', rawValue: 1.2, unit: 'ppt', stageKey: 'de-nhanh' })
  assert.equal(riceTilleringWarn.level, 'warning')

  // EC (mS/cm) MUST return insufficient_data (never fabricate EC-to-ppt conversion)
  const ecValid = evaluateSalinityCondition({ cropSlug: 'sau-rieng', rawValue: 1.2, unit: 'ec_ms_cm' })
  assert.equal(ecValid.status, 'insufficient_data')
  assert.equal(ecValid.source, null)

  // Negative EC is still invalid_input (input validation runs before source lookup)
  assert.equal(evaluateSalinityCondition({ cropSlug: 'sau-rieng', rawValue: -1, unit: 'ec_ms_cm' }).status, 'invalid_input')

  // Bug #7: Thanh long & Cây trồng khác MUST return insufficient_data (and legacy evaluateSalinity returns null, never Sầu riêng!)
  const dragonFruit = evaluateSalinityCondition({ cropSlug: 'thanh-long', rawValue: 0.5, unit: 'ppt' })
  assert.equal(dragonFruit.status, 'insufficient_data')
  assert.equal(evaluateSalinity('thanh-long', 0.5), null)

  const customCropSal = evaluateSalinityCondition({ cropSlug: CUSTOM_CROP_SLUG, rawValue: 0.5, unit: 'ppt' })
  assert.equal(customCropSal.status, 'insufficient_data')
  assert.equal(evaluateSalinity(CUSTOM_CROP_SLUG, 0.5), null)
})

test('Module 3 (Soil pH): 9 verified crops from MySQL crops.soil_requirements, boundaries & Lúa nước/Custom insufficient_data', () => {
  assert.equal(CROP_SOIL_PH_PROFILES.length, 9)

  // Verify every evaluated profile attaches non-empty source metadata
  for (const profile of CROP_SOIL_PH_PROFILES) {
    const acidic = evaluateSoilPhCondition(profile.id, profile.minPh - 0.1)
    assert.equal(acidic.status, 'evaluated')
    assert.equal(acidic.level, 'too_acidic')
    assert.ok(acidic.source && acidic.source.title.length > 0 && acidic.source.organization.length > 0)

    const minEdge = evaluateSoilPhCondition(profile.id, profile.minPh)
    assert.equal(minEdge.status, 'evaluated')
    assert.equal(minEdge.level, 'suitable')

    const maxEdge = evaluateSoilPhCondition(profile.id, profile.maxPh)
    assert.equal(maxEdge.status, 'evaluated')
    assert.equal(maxEdge.level, 'suitable')

    const alkaline = evaluateSoilPhCondition(profile.id, profile.maxPh + 0.1)
    assert.equal(alkaline.status, 'evaluated')
    assert.equal(alkaline.level, 'too_alkaline')
    assert.ok(alkaline.source !== null)
  }

  // Spot check Dừa xiêm wider verified pH (5.5 - 7.5) & Thanh long verified pH (5.5 - 6.5, QĐ 304)
  assert.equal(evaluateSoilPhCondition('dua-xiem', '7,2').level, 'suitable')
  const dragonPh = evaluateSoilPhCondition('thanh-long', 6.0)
  assert.equal(dragonPh.status, 'evaluated')
  assert.equal(dragonPh.level, 'suitable')
  assert.ok(dragonPh.source?.legalDecisionNo?.includes('304'))

  // Lúa nước & Cây trồng khác MUST return insufficient_data (no verified numeric pH in MySQL)
  const ricePh = evaluateSoilPhCondition('lua-nuoc', 6.0)
  assert.equal(ricePh.status, 'insufficient_data')
  assert.equal(ricePh.source, null)

  const customPh = evaluateSoilPhCondition(CUSTOM_CROP_SLUG, 6.0)
  assert.equal(customPh.status, 'insufficient_data')

  // Validation: empty vs invalid_input (out of 0..14, malformed)
  assert.equal(evaluateSoilPhCondition('xoai', '').status, 'empty')
  assert.equal(evaluateSoilPhCondition('xoai', -0.1).status, 'invalid_input')
  assert.equal(evaluateSoilPhCondition('xoai', 14.1).status, 'invalid_input')
  assert.equal(evaluateSoilPhCondition('xoai', 18).status, 'invalid_input')
  assert.equal(evaluateSoilPhCondition('lua-nuoc', 18).status, 'invalid_input') // invalid checked BEFORE insufficient_data
  assert.equal(evaluateSoilPhCondition('xoai', 'chua').status, 'invalid_input')
  assert.equal(evaluateSoilPhCondition('xoai', 0).status, 'evaluated')
  assert.equal(evaluateSoilPhCondition('xoai', 14).status, 'evaluated')
})
