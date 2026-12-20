import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateEconomicEfficiency,
  calculateFertilizerAmount,
  calculateHarvestYield,
  calculateIrrigationWater,
  convertAgriculturalArea,
  convertAgriculturalWeight,
} from '../../src/features/farming-tools/publicCalculators.ts'
import {
  parseNumericInput,
  parseViDecimalInput,
  parseViIntegerInput,
} from '../../src/features/farming-tools/calculators.ts'
import {
  buildWorkspaceMekaAiPrompt,
  createInitialWorkspaceState,
  deriveWorkspaceOverview,
  formatSalinityUnitLabel,
  updateWorkspaceCondition,
} from '../../src/features/farming-tools/workspaceState.ts'
import { buildUnifiedCropDirectory } from '../../src/features/farming-tools/cropDirectoryBridge.ts'
import {
  CANONICAL_SOUTHERN_PROVINCES,
  LEGACY_WEATHER_LOCATION_KEYS,
  WEATHER_LOCATION_STORAGE_KEY,
  buildCoordinateCacheKey,
  buildOpenMeteoForecastUrl,
  buildSelectedLocationFromProvince,
  describeWmoWeatherCode,
  normalizeOpenMeteoResponse,
  readCachedWeatherByCoords,
  readPersistedWeatherLocation,
  resolveCanonicalProvinceFromLegacyInput,
  resolveIsDayForTimestamp,
  searchCanonicalProvinces,
  writeCachedWeatherByCoords,
} from '../../src/features/farming-tools/openMeteoWeatherService.ts'

test('Public Calculator 1 (Irrigation): 120 cây × 15 lít = 1.800 lít, 600 lít/giờ = 3 giờ & zero div-by-0', () => {
  const exact = calculateIrrigationWater({
    plantCountRaw: '120',
    litersPerPlantRaw: '15',
    flowRateLitersPerHourRaw: '600',
  })
  assert.equal(exact.status, 'valid')
  assert.equal(exact.data?.totalLiters, 1800)
  assert.equal(exact.data?.totalCubicMeters, 1.8)
  assert.equal(exact.data?.durationHours, 3)
  assert.equal(exact.data?.durationHoursWhole, 3)
  assert.equal(exact.data?.durationRemainingMinutes, 0)

  // Vietnamese comma decimal support
  const decimal = calculateIrrigationWater({
    plantCountRaw: '100',
    litersPerPlantRaw: '12,5',
    flowRateLitersPerHourRaw: '',
  })
  assert.equal(decimal.status, 'valid')
  assert.equal(decimal.data?.totalLiters, 1250)
  assert.equal(decimal.data?.durationHours, null)

  // Division by zero MUST be rejected cleanly
  const divZero = calculateIrrigationWater({
    plantCountRaw: '120',
    litersPerPlantRaw: '15',
    flowRateLitersPerHourRaw: '0',
  })
  assert.equal(divZero.status, 'invalid_input')
  assert.equal(divZero.data, null)
  assert.ok(divZero.errorMessage?.includes('chia cho 0'))

  // Empty inputs return empty status
  const empty = calculateIrrigationWater({ plantCountRaw: '', litersPerPlantRaw: '' })
  assert.equal(empty.status, 'empty')
})

test('Public Calculator 2 (Fertilizer): 120 cây × 250g = 30 kg, bao 10 kg = 3 bao, rounds up partial bags & rejects 0 bag weight', () => {
  const exact = calculateFertilizerAmount({
    plantCountRaw: '120',
    gramsPerPlantRaw: '250',
    bagWeightKgRaw: '10',
  })
  assert.equal(exact.status, 'valid')
  assert.equal(exact.data?.totalKg, 30)
  assert.equal(exact.data?.bagsNeeded, 3)

  // Rounds UP when remainder exists (30.25 kg / 10 kg = 4 bags)
  const partial = calculateFertilizerAmount({
    plantCountRaw: '121',
    gramsPerPlantRaw: '250',
    bagWeightKgRaw: '10',
  })
  assert.equal(partial.status, 'valid')
  assert.equal(partial.data?.totalKg, 30.25)
  assert.equal(partial.data?.bagsNeeded, 4)

  // Zero bag weight rejected
  const zeroBag = calculateFertilizerAmount({
    plantCountRaw: '120',
    gramsPerPlantRaw: '250',
    bagWeightKgRaw: '0',
  })
  assert.equal(zeroBag.status, 'invalid_input')
  assert.equal(zeroBag.data, null)
})

test('Public Calculator 3 (Harvest Yield): 6.000 m² × 2.000 kg/ha ÷ 10.000 = 1.200 kg', () => {
  const sqmCase = calculateHarvestYield({
    areaValueRaw: '6000',
    areaUnit: 'm2',
    yieldKgPerHaRaw: '2000',
  })
  assert.equal(sqmCase.status, 'valid')
  assert.equal(sqmCase.data?.areaHa, 0.6)
  assert.equal(sqmCase.data?.totalKg, 1200)
  assert.equal(sqmCase.data?.totalTa, 12)
  assert.equal(sqmCase.data?.totalTons, 1.2)

  // Cong lon (1296 m²)
  const congCase = calculateHarvestYield({
    areaValueRaw: '5',
    areaUnit: 'cong_lon',
    yieldKgPerHaRaw: '10000',
  })
  assert.equal(congCase.status, 'valid')
  assert.equal(congCase.data?.areaSqm, 6480)
  assert.equal(Math.round(congCase.data!.totalKg), 6480)

  // Negative yield rejected
  const badYield = calculateHarvestYield({
    areaValueRaw: '1',
    areaUnit: 'ha',
    yieldKgPerHaRaw: '-500',
  })
  assert.equal(badYield.status, 'invalid_input')
})

test('Public Calculator 4 (Economic Efficiency): 1.200 kg × 28.000 − 8.500.000 = 25.100.000 đ, break-even & ROI', () => {
  const res = calculateEconomicEfficiency({
    yieldKgRaw: '1200',
    pricePerKgVndRaw: '28000',
    totalCostVndRaw: '8500000',
  })
  assert.equal(res.status, 'valid')
  assert.equal(res.data?.revenueVnd, 33600000)
  assert.equal(res.data?.profitVnd, 25100000)
  assert.equal(Math.round(res.data!.breakEvenPriceVnd), 7083)
  assert.equal(res.data?.isProfitable, true)
  assert.ok(res.data!.roiPercent !== null && Math.round(res.data!.roiPercent) === 295)

  // Zero cost: allowed, break-even = 0, ROI = null (no division by 0!)
  const zeroCost = calculateEconomicEfficiency({
    yieldKgRaw: '500',
    pricePerKgVndRaw: '20000',
    totalCostVndRaw: '0',
  })
  assert.equal(zeroCost.status, 'valid')
  assert.equal(zeroCost.data?.breakEvenPriceVnd, 0)
  assert.equal(zeroCost.data?.roiPercent, null)

  // Zero yield MUST be rejected (prevents division by 0 in break-even)
  const zeroYield = calculateEconomicEfficiency({
    yieldKgRaw: '0',
    pricePerKgVndRaw: '28000',
    totalCostVndRaw: '8500000',
  })
  assert.equal(zeroYield.status, 'invalid_input')
  assert.equal(zeroYield.data, null)
})

test('Public Calculator 5 (Unit Converter): 1 ha = 10.000 m², cong 1.000 vs 1.296 m², and weight gram/kg/ta/tan', () => {
  const ha1000 = convertAgriculturalArea({
    rawValue: '1',
    inputUnit: 'ha',
    congConventionSqm: 1000,
  })
  assert.equal(ha1000.status, 'valid')
  assert.equal(ha1000.data?.sqm, 10000)
  assert.equal(ha1000.data?.congSelected, 10)
  assert.ok(ha1000.data?.factorNote.includes('1.000'))

  const cong1296 = convertAgriculturalArea({
    rawValue: '2',
    inputUnit: 'cong',
    congConventionSqm: 1296,
  })
  assert.equal(cong1296.status, 'valid')
  assert.equal(cong1296.data?.sqm, 2592)
  assert.equal(cong1296.data?.ha, 0.2592)
  assert.ok(cong1296.data?.factorNote.includes('1.296'))

  const weight = convertAgriculturalWeight({ rawValue: '1,5', inputUnit: 'tan' })
  assert.equal(weight.status, 'valid')
  assert.equal(weight.data?.kg, 1500)
  assert.equal(weight.data?.ta, 15)
  assert.equal(weight.data?.gram, 1500000)

  const invalidWeight = convertAgriculturalWeight({ rawValue: '0', inputUnit: 'kg' })
  assert.equal(invalidWeight.status, 'invalid_input')
})

test('Vietnamese Number Parsing (Cách A) & Calculator Safety Regression: 28.000, 8.500.000, 6.000, 1.250,5, 0.125, integer plants, overflow, and g/L labels', () => {
  // 1. Integer & VND parser
  assert.deepEqual(parseViIntegerInput('28000'), { status: 'valid', value: 28000 })
  assert.deepEqual(parseViIntegerInput('28.000'), { status: 'valid', value: 28000 })
  assert.deepEqual(parseViIntegerInput('28 000'), { status: 'valid', value: 28000 })
  assert.deepEqual(parseViIntegerInput('8.500.000'), { status: 'valid', value: 8500000 })
  assert.deepEqual(parseViIntegerInput('6.000'), { status: 'valid', value: 6000 })
  assert.equal(parseViIntegerInput('12,5').status, 'invalid_input')
  assert.equal(parseViIntegerInput('12.5').status, 'invalid_input')
  assert.equal(parseViIntegerInput('0.125').status, 'invalid_input')
  assert.equal(parseViIntegerInput('28.00').status, 'invalid_input')
  assert.equal(parseViIntegerInput(NaN).status, 'invalid_input')
  assert.equal(parseViIntegerInput(Infinity).status, 'invalid_input')
  assert.equal(parseViIntegerInput('9'.repeat(20)).status, 'invalid_input')

  // 2. Decimal parser (Cách A) — 0.125 MUST remain 0.125, never 125!
  assert.deepEqual(parseViDecimalInput('1,5'), { status: 'valid', value: 1.5 })
  assert.deepEqual(parseViDecimalInput('1.5'), { status: 'valid', value: 1.5 })
  assert.deepEqual(parseViDecimalInput('1.250,5'), { status: 'valid', value: 1250.5 })
  assert.deepEqual(parseViDecimalInput('6.000'), { status: 'valid', value: 6000 })
  assert.deepEqual(parseViDecimalInput('2.000'), { status: 'valid', value: 2000 })
  assert.deepEqual(parseViDecimalInput('0.125'), { status: 'valid', value: 0.125 })
  assert.deepEqual(parseViDecimalInput('0,125'), { status: 'valid', value: 0.125 })
  assert.deepEqual(parseViDecimalInput('0.005'), { status: 'valid', value: 0.005 })
  assert.equal(parseViDecimalInput('1.2.3').status, 'invalid_input')
  assert.equal(parseViDecimalInput('abc').status, 'invalid_input')
  assert.equal(parseViDecimalInput(NaN).status, 'invalid_input')
  assert.equal(parseViDecimalInput(Infinity).status, 'invalid_input')

  // Existing pH/salinity parser stays untouched
  assert.deepEqual(parseNumericInput('0,5'), { status: 'valid', value: 0.5 })
  assert.deepEqual(parseNumericInput('0.5'), { status: 'valid', value: 0.5 })

  // 3. Irrigation & Fertilizer reject fractional plants & extreme overflow (zero Infinity/NaN)
  assert.equal(
    calculateIrrigationWater({ plantCountRaw: '12,5', litersPerPlantRaw: '15', flowRateLitersPerHourRaw: '600' }).status,
    'invalid_input'
  )
  assert.equal(
    calculateIrrigationWater({ plantCountRaw: '12.5', litersPerPlantRaw: '15' }).status,
    'invalid_input'
  )
  assert.equal(
    calculateIrrigationWater({
      plantCountRaw: '100',
      litersPerPlantRaw: '9'.repeat(307),
      flowRateLitersPerHourRaw: '1',
    }).status,
    'invalid_input'
  )
  assert.equal(
    calculateFertilizerAmount({ plantCountRaw: '12,5', gramsPerPlantRaw: '250', bagWeightKgRaw: '10' }).status,
    'invalid_input'
  )

  // 4. Harvest yield with Vietnamese grouped inputs & 0.125 ha
  const harvGrouped = calculateHarvestYield({
    areaValueRaw: '6.000',
    areaUnit: 'm2',
    yieldKgPerHaRaw: '2.000',
  })
  assert.equal(harvGrouped.status, 'valid')
  assert.equal(harvGrouped.data?.totalKg, 1200)

  const harvSmallHa = calculateHarvestYield({
    areaValueRaw: '0.125',
    areaUnit: 'ha',
    yieldKgPerHaRaw: '2.000',
  })
  assert.equal(harvSmallHa.status, 'valid')
  assert.equal(harvSmallHa.data?.areaHa, 0.125)
  assert.equal(harvSmallHa.data?.totalKg, 250)

  // 5. Economic efficiency with Vietnamese dot/space formatted VND
  const econDot = calculateEconomicEfficiency({
    yieldKgRaw: '1.200',
    pricePerKgVndRaw: '28.000',
    totalCostVndRaw: '8.500.000',
  })
  assert.equal(econDot.status, 'valid')
  assert.equal(econDot.data?.revenueVnd, 33600000)
  assert.equal(econDot.data?.profitVnd, 25100000)
  assert.ok(econDot.data!.roiPercent !== null && Math.abs(econDot.data!.roiPercent - 295.294) < 0.05)

  const econSpace = calculateEconomicEfficiency({
    yieldKgRaw: '1 200',
    pricePerKgVndRaw: '28 000',
    totalCostVndRaw: '8 500 000',
  })
  assert.equal(econSpace.status, 'valid')
  assert.equal(econSpace.data?.profitVnd, 25100000)

  // 6. Unit converter with 0.125 ha and 1.000 kg
  const areaSmall = convertAgriculturalArea({ rawValue: '0.125', inputUnit: 'ha', congConventionSqm: 1000 })
  assert.equal(areaSmall.status, 'valid')
  assert.equal(areaSmall.data?.sqm, 1250)

  const weightDot = convertAgriculturalWeight({ rawValue: '1.000', inputUnit: 'kg' })
  assert.equal(weightDot.status, 'valid')
  assert.equal(weightDot.data?.tan, 1)

  // 7. Workspace salinity unit labels (ppt -> ‰, g_per_l -> g/L, ec_ms_cm -> mS/cm)
  assert.equal(formatSalinityUnitLabel('ppt'), '‰')
  assert.equal(formatSalinityUnitLabel('g_per_l'), 'g/L')
  assert.equal(formatSalinityUnitLabel('ec_ms_cm'), 'mS/cm')
  assert.equal(formatSalinityUnitLabel('ec_ms_cm', true), 'mS/cm (EC)')

  const dir = buildUnifiedCropDirectory()
  const baseWs = createInitialWorkspaceState(dir)
  const gPerLWs = updateWorkspaceCondition(baseWs, { salinityInput: '0,4', salinityUnit: 'g_per_l' })
  const overview = deriveWorkspaceOverview(gPerLWs)
  assert.ok(overview.condition.shortLabel.includes('g/L'))
  assert.ok(overview.condition.bannerMessage?.includes('g/L'))
  assert.ok(!overview.condition.bannerMessage?.includes('mS/cm'))
  assert.ok(buildWorkspaceMekaAiPrompt(gPerLWs, 'condition').includes('g/L'))
})

test('Open-Meteo Weather Normalizer parses hourly (+0h..+12h) & 7-day forecast cleanly and rejects malformed payload', () => {
  const vinhLong = buildSelectedLocationFromProvince('86')
  const parsed = normalizeOpenMeteoResponse(
    {
      current: {
        time: '2026-12-16T13:00',
        temperature_2m: 31.4,
        relative_humidity_2m: 72,
        precipitation_probability: 45,
        wind_speed_10m: 11.2,
        weather_code: 2,
      },
      hourly: {
        time: Array.from({ length: 16 }, (_, h) => `2026-12-16T${String(10 + h).padStart(2, '0')}:00`),
        temperature_2m: Array.from({ length: 16 }, (_, h) => 27 + (h % 6)),
        weather_code: Array.from({ length: 16 }, (_, h) => (h % 2 === 0 ? 2 : 61)),
        precipitation_probability: Array.from({ length: 16 }, (_, h) => 20 + h * 3),
      },
      daily: {
        time: ['2026-12-16', '2026-12-17'],
        weather_code: [2, 61],
        temperature_2m_max: [33, 31],
        temperature_2m_min: [25, 24],
        precipitation_probability_max: [50, 80],
        precipitation_sum: [1.2, 14.5],
        wind_speed_10m_max: [15, 18],
      },
    },
    vinhLong,
    '2026-12-16T06:00:00Z'
  )

  assert.ok(parsed)
  assert.equal(parsed.locationLabel, 'Vĩnh Long')
  assert.equal(parsed.current.temperatureC, 31.4)
  assert.equal(parsed.current.tempMinTodayC, 25)
  assert.equal(parsed.current.tempMaxTodayC, 33)
  assert.equal(parsed.hourlySlots.length, 5)
  assert.deepEqual(
    parsed.hourlySlots.map((s) => s.label),
    ['Bây giờ', '+3h', '+6h', '+9h', '+12h']
  )
  assert.equal(parsed.daily.length, 2)
  assert.equal(parsed.daily[1].iconKind, 'rain')
  assert.equal(parsed.sourceName, 'Open-Meteo.com (CC BY 4.0)')

  // Malformed payload -> null (never fabricates fallback weather numbers)
  assert.equal(normalizeOpenMeteoResponse({}, vinhLong), null)
  assert.equal(normalizeOpenMeteoResponse(null, vinhLong), null)
  assert.equal(describeWmoWeatherCode(95).iconKind, 'storm')
})

test('V5 Administrative Boundaries: strictly 8 post-2025 Southern provinces, legacy search & localStorage migration', () => {
  assert.equal(CANONICAL_SOUTHERN_PROVINCES.length, 8)
  const codes = CANONICAL_SOUTHERN_PROVINCES.map((p) => p.code)
  assert.deepEqual(codes.sort(), ['75', '79', '80', '82', '86', '91', '92', '96'])

  // Historical province names resolve to canonical post-2025 provinces
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Bến Tre')?.code, '86') // Vĩnh Long
  assert.equal(resolveCanonicalProvinceFromLegacyInput('ben-tre')?.code, '86')
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Tiền Giang')?.code, '82') // Đồng Tháp
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Long An')?.code, '80') // Tây Ninh
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Hậu Giang')?.code, '92') // Cần Thơ
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Sóc Trăng')?.code, '92') // Cần Thơ
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Kiên Giang')?.code, '91') // An Giang
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Bạc Liêu')?.code, '96') // Cà Mau
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Bình Phước')?.code, '75') // TP. Đồng Nai
  assert.equal(resolveCanonicalProvinceFromLegacyInput('Bà Rịa - Vũng Tàu')?.code, '79') // TP.HCM

  // Accent-insensitive search finds merged provinces via former names
  const benTreSearch = searchCanonicalProvinces('ben tre')
  assert.equal(benTreSearch.length, 1)
  assert.equal(benTreSearch[0].code, '86')

  // Legacy localStorage migration replaces old "tien-giang" with canonical Đồng Tháp + canonical coords
  const memMap = new Map<string, string>([[LEGACY_WEATHER_LOCATION_KEYS[0], 'tien-giang']])
  const mockStore = {
    getItem: (k: string) => memMap.get(k) ?? null,
    setItem: (k: string, v: string) => { memMap.set(k, v) },
    removeItem: (k: string) => { memMap.delete(k) },
  }
  const migrated = readPersistedWeatherLocation(mockStore)
  assert.equal(migrated.provinceCode, '82')
  assert.equal(migrated.provinceName, 'Đồng Tháp')
  assert.equal(memMap.has(WEATHER_LOCATION_STORAGE_KEY), true)
  assert.equal(memMap.has(LEGACY_WEATHER_LOCATION_KEYS[0]), false)

  // Commune centroid overrides province center when exact coordinates exist
  const withCommune = buildSelectedLocationFromProvince('86', {
    code: '86001',
    name: 'Xã Chợ Lách',
    centroid_latitude: 10.2642,
    centroid_longitude: 106.1285,
  })
  assert.equal(withCommune.displayLabel, 'Xã Chợ Lách, Vĩnh Long')
  assert.equal(withCommune.latitude, 10.2642)
  assert.ok(buildOpenMeteoForecastUrl(withCommune.latitude, withCommune.longitude).includes('latitude=10.2642'))
})

test('V5 Weather Cache strictly keys by exact coordinates so different locations never collide', () => {
  const vinhLong = buildSelectedLocationFromProvince('86')
  const caMau = buildSelectedLocationFromProvince('96')
  assert.notEqual(
    buildCoordinateCacheKey(vinhLong.latitude, vinhLong.longitude),
    buildCoordinateCacheKey(caMau.latitude, caMau.longitude)
  )

  const storeMap = new Map<string, string>()
  const mockSession = {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => { storeMap.set(k, v) },
  }

  const fakeData = normalizeOpenMeteoResponse(
    {
      current: { time: '2026-12-16T13:00', temperature_2m: 32, weather_code: 0 },
      daily: { time: ['2026-12-16'], weather_code: [0], temperature_2m_max: [33], temperature_2m_min: [25] },
    },
    vinhLong
  )!

  const now = 1_700_000_000_000
  writeCachedWeatherByCoords(fakeData, now, mockSession)

  // Exact same coords hit cache
  const hit = readCachedWeatherByCoords(vinhLong.latitude, vinhLong.longitude, now + 1000, mockSession)
  assert.equal(hit?.current.temperatureC, 32)

  // Different coords (Cà Mau) MUST miss cache (never serve Vĩnh Long weather under Cà Mau!)
  const miss = readCachedWeatherByCoords(caMau.latitude, caMau.longitude, now + 1000, mockSession)
  assert.equal(miss, null)

  // Expired TTL misses cache
  const expired = readCachedWeatherByCoords(
    vinhLong.latitude,
    vinhLong.longitude,
    now + 16 * 60 * 1000,
    mockSession
  )
  assert.equal(expired, null)
})

test('V6 Weather Day/Night Icon Logic: explicit is_day, sunrise/sunset fallback across 00:00, and per-slot independence', () => {
  const sunWindows = [
    { dateIso: '2026-12-16', sunriseIso: '2026-12-16T06:04', sunsetIso: '2026-12-16T17:38' },
    { dateIso: '2026-12-17', sunriseIso: '2026-12-17T06:05', sunsetIso: '2026-12-17T17:39' },
  ]

  // 1) Explicit is_day wins
  assert.equal(resolveIsDayForTimestamp('2026-12-16T14:00', 0, sunWindows), false)
  assert.equal(resolveIsDayForTimestamp('2026-12-16T22:00', 1, sunWindows), true)

  // 2) Missing is_day falls back to matching date sunrise/sunset (including crossing 00:00)
  assert.equal(resolveIsDayForTimestamp('2026-12-16T17:30', undefined, sunWindows), true)
  assert.equal(resolveIsDayForTimestamp('2026-12-16T17:45', undefined, sunWindows), false)
  assert.equal(resolveIsDayForTimestamp('2026-12-16T22:00', undefined, sunWindows), false)
  assert.equal(resolveIsDayForTimestamp('2026-12-17T01:00', undefined, sunWindows), false)
  assert.equal(resolveIsDayForTimestamp('2026-12-17T05:59', undefined, sunWindows), false)
  assert.equal(resolveIsDayForTimestamp('2026-12-17T08:00', undefined, sunWindows), true)

  // 3) Local hour fallback when sun windows absent
  assert.equal(resolveIsDayForTimestamp('2026-12-18T21:00', undefined, []), false)
  assert.equal(resolveIsDayForTimestamp('2026-12-18T03:00', undefined, []), false)
  assert.equal(resolveIsDayForTimestamp('2026-12-18T10:00', undefined, []), true)

  // 4) WMO code day vs night icon mapping (never sun icon at night)
  assert.equal(describeWmoWeatherCode(0, true).iconKind, 'sun')
  assert.equal(describeWmoWeatherCode(0, false).iconKind, 'moon')
  assert.equal(describeWmoWeatherCode(2, true).iconKind, 'partly-cloudy')
  assert.equal(describeWmoWeatherCode(2, false).iconKind, 'partly-cloudy-night')
  assert.equal(describeWmoWeatherCode(61, true).iconKind, 'rain')
  assert.equal(describeWmoWeatherCode(61, false).iconKind, 'rain-night')

  // 5) Open-Meteo URL includes is_day (current & hourly) and sunrise,sunset (daily)
  const url = buildOpenMeteoForecastUrl(10.25, 105.97)
  assert.ok(url.includes('is_day'))
  assert.ok(url.includes('sunrise'))
  assert.ok(url.includes('sunset'))

  // 6) Per-slot independence across sunset and midnight (16:00 day -> +3h 19:00, +6h 22:00, +9h 01:00, +12h 04:00 night)
  const vinhLong = buildSelectedLocationFromProvince('86')
  const times48: string[] = []
  const temps48: number[] = []
  const codes48: number[] = []
  const probs48: number[] = []
  const isDays48: number[] = []

  for (let i = 0; i < 48; i++) {
    const dayStr = i < 24 ? '2026-12-16' : '2026-12-17'
    const hour = i % 24
    times48.push(`${dayStr}T${String(hour).padStart(2, '0')}:00`)
    temps48.push(hour >= 6 && hour < 18 ? 31 : 25)
    // Vary weather codes across night slots: 19:00 -> 0 (clear), 22:00 -> 2 (partly cloudy), 01:00 -> 61 (rain), 04:00 -> 0 (clear)
    codes48.push(hour === 1 ? 61 : hour === 22 ? 2 : hour === 16 ? 1 : 0)
    probs48.push(hour === 1 ? 65 : 15)
    isDays48.push(hour >= 6 && hour < 18 ? 1 : 0)
  }

  const parsed = normalizeOpenMeteoResponse(
    {
      current: {
        time: '2026-12-16T16:00',
        temperature_2m: 31,
        relative_humidity_2m: 70,
        precipitation_probability: 20,
        wind_speed_10m: 9.5,
        weather_code: 1,
        is_day: 1,
      },
      hourly: {
        time: times48,
        temperature_2m: temps48,
        weather_code: codes48,
        precipitation_probability: probs48,
        is_day: isDays48,
      },
      daily: {
        time: ['2026-12-16', '2026-12-17'],
        weather_code: [1, 61],
        temperature_2m_max: [33, 30],
        temperature_2m_min: [24, 24],
        precipitation_probability_max: [30, 75],
        precipitation_sum: [0.4, 8.2],
        wind_speed_10m_max: [14, 16],
        sunrise: ['2026-12-16T06:04', '2026-12-17T06:05'],
        sunset: ['2026-12-16T17:38', '2026-12-17T17:39'],
      },
    },
    vinhLong,
    '2026-12-16T09:00:00Z'
  )

  assert.ok(parsed)
  assert.equal(parsed.current.isDay, true)
  assert.equal(parsed.current.iconKind, 'partly-cloudy')
  assert.equal(parsed.hourlySlots.length, 5)

  // +0h (16:00) is daytime
  assert.equal(parsed.hourlySlots[0].isDay, true)
  assert.equal(parsed.hourlySlots[0].iconKind, 'partly-cloudy')

  // +3h (19:00) clear night -> moon
  assert.equal(parsed.hourlySlots[1].timeIso, '2026-12-16T19:00')
  assert.equal(parsed.hourlySlots[1].isDay, false)
  assert.equal(parsed.hourlySlots[1].iconKind, 'moon')

  // +6h (22:00) partly cloudy night -> partly-cloudy-night
  assert.equal(parsed.hourlySlots[2].timeIso, '2026-12-16T22:00')
  assert.equal(parsed.hourlySlots[2].isDay, false)
  assert.equal(parsed.hourlySlots[2].iconKind, 'partly-cloudy-night')

  // +9h (01:00 next day!) rain night -> rain-night
  assert.equal(parsed.hourlySlots[3].timeIso, '2026-12-17T01:00')
  assert.equal(parsed.hourlySlots[3].isDay, false)
  assert.equal(parsed.hourlySlots[3].iconKind, 'rain-night')

  // +12h (04:00 next day!) clear night -> moon (NEVER sun!)
  assert.equal(parsed.hourlySlots[4].timeIso, '2026-12-17T04:00')
  assert.equal(parsed.hourlySlots[4].isDay, false)
  assert.equal(parsed.hourlySlots[4].iconKind, 'moon')
})
