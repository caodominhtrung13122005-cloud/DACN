import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_VERIFIED_PUBLISHED_SLUGS,
  buildUnifiedCropDirectory,
  filterUnifiedCropDirectory,
  findUnifiedCropBySlug,
} from '../../src/features/farming-tools/cropDirectoryBridge.ts'
import {
  findMergedCropBySlug,
  mergeCatalogWithPublishedCrops,
  resolveCatalogSlug,
  resolveFarmingPortalCard,
  resolvePublishedSlug,
} from '../../src/data/farming/cropCatalog.ts'
import { evaluateGardenLayout } from '../../src/features/farming-tools/gardenLayoutEngine.ts'
import {
  FARMING_TOOLS_CROP_STORAGE_KEY,
  buildWorkspaceMekaAiPrompt,
  createInitialWorkspaceState,
  deriveWorkspaceOverview,
  readPersistedCropSlug,
  reevaluateWorkspaceCondition,
  resolvePreferredCropSlug,
  selectWorkspaceCrop,
  switchWorkspaceAreaUnit,
  switchWorkspaceProductionArea,
  updateWorkspaceArea,
  updateWorkspaceCondition,
  updateWorkspaceDimensions,
  updateWorkspaceSeasonDraft,
  updateWorkspaceSpacing,
  writePersistedCropSlug,
  type WorkspaceConditionAreaSnapshot,
} from '../../src/features/farming-tools/workspaceState.ts'

test('GĐ7.3b Directory: Reuses exact 52 Southern crops, splits 10 verified vs 42 reference, supports Vietnamese search with & without diacritics', () => {
  const dir = buildUnifiedCropDirectory()
  assert.equal(dir.length, 52, 'Must expose all 52 crops directly from SOUTHERN_CROP_CATALOG')

  const verified = dir.filter((c) => c.hasVerifiedProfile)
  const reference = dir.filter((c) => !c.hasVerifiedProfile)
  assert.equal(verified.length, 10, 'Exactly 10 verified published crops')
  assert.equal(reference.length, 42, 'Exactly 42 reference crops')

  // Verify buoi <-> buoi-da-xanh canonical bridge
  const pomelo = findUnifiedCropBySlug(dir, 'buoi')
  assert.ok(pomelo)
  assert.equal(pomelo.publishedSlug, 'buoi-da-xanh')
  assert.equal(pomelo.hasVerifiedProfile, true)
  assert.equal(pomelo.verifiedPlantingDefaults?.rowSpacingM, '5')
  assert.equal(pomelo.verifiedPlantingDefaults?.plantSpacingM, '4')

  // Vietnamese search with diacritics & without diacritics
  const noDiacritics = filterUnifiedCropDirectory(dir, { query: 'sau rieng' })
  assert.ok(noDiacritics.some((c) => c.catalogSlug === 'sau-rieng'))

  const withDiacritics = filterUnifiedCropDirectory(dir, { query: 'Sầu riêng' })
  assert.ok(withDiacritics.some((c) => c.catalogSlug === 'sau-rieng'))

  const byAlias = filterUnifiedCropDirectory(dir, { query: 'st25' })
  assert.ok(byAlias.some((c) => c.catalogSlug === 'lua-nuoc'))

  // Category filter
  const legumes = filterUnifiedCropDirectory(dir, { categoryKey: 'legume' })
  assert.equal(legumes.length, 8)
})

test('GĐ7.3b Shared Workspace State: Switching crops resets dependent fields & never leaks spacing/condition thresholds', () => {
  const dir = buildUnifiedCropDirectory()
  let state = createInitialWorkspaceState(dir)

  // Initial state starts on verified Bưởi da xanh (5x4m SOFRI)
  assert.equal(state.publishedCropSlug, 'buoi-da-xanh')
  assert.equal(state.spacingOrigin, 'verified_source')
  assert.equal(state.rowSpacingM, '5')
  assert.equal(state.plantSpacingM, '4')

  // Attach condition summary & custom land dimensions
  state = updateWorkspaceArea(state, '5', 'cong_lon') // 6480 m²
  state = {
    ...state,
    conditionSummary: {
      cropSlug: 'buoi-da-xanh',
      salinityStatus: 'evaluated',
      salinityLevelLabel: 'An toàn',
      salinityValue: '0.5',
      salinityUnit: 'ppt',
      soilPhStatus: 'evaluated',
      soilPhLevelLabel: 'Phù hợp',
      soilPhValue: '6.0',
    },
  }

  // Switch to reference crop lacking verified spacing/thresholds (Măng cụt)
  const mangosteenState = selectWorkspaceCrop(state, 'mang-cut', dir)
  assert.equal(mangosteenState.catalogCropSlug, 'mang-cut')
  assert.equal(mangosteenState.hasVerifiedProfile, false)
  // Land area MUST persist across crop switch (belongs to farmer's land)
  assert.equal(mangosteenState.areaInput, '5')
  assert.equal(mangosteenState.areaUnit, 'cong_lon')
  // Dependent crop data MUST reset (zero leak!)
  assert.equal(mangosteenState.conditionSummary, null)
  assert.equal(mangosteenState.rowSpacingM, '')
  assert.equal(mangosteenState.plantSpacingM, '')
  assert.equal(mangosteenState.spacingOrigin, 'user_input')

  // Switch to verified Dừa xiêm -> auto-fills ONLY verified NAEC/SOFRI spacing (6x6m)
  const coconutState = selectWorkspaceCrop(mangosteenState, 'dua-xiem', dir)
  assert.equal(coconutState.rowSpacingM, '6')
  assert.equal(coconutState.plantSpacingM, '6')
  assert.equal(coconutState.spacingOrigin, 'verified_source')

  // Manual edit immediately flips provenance to user_input
  const edited = updateWorkspaceSpacing(coconutState, { rowSpacingM: '7' })
  assert.equal(edited.spacingOrigin, 'user_input')

  // Switch to Lúa nước -> switches to rice mode and sets canal = 0
  const riceState = selectWorkspaceCrop(edited, 'lua-nuoc', dir)
  assert.equal(riceState.mode, 'rice')
  assert.equal(riceState.riceCanalLossPercent, '0')
  assert.equal(riceState.canalWidthM, '0')

  // Dimensions <-> Area two-way sync
  const resized = updateWorkspaceDimensions(coconutState, '80', '50')
  assert.equal(resized.lengthM, '80')
  assert.equal(resized.widthM, '50')
  // 4000 m² in cong_lon (1296) ≈ 3.0864
  assert.ok(Math.abs(Number(resized.areaInput) - 4000 / 1296) < 0.001)
})

test('GĐ7.3b Garden Geometry: Zero area double-counting, grid vs staggered, reserve does NOT alter placement, and SVG matches counts', () => {
  // Case 1: Standard Mekong raised-bed orchard (60m x 40m = 2400 m², bed 6m, canal 2m, path 2m, 5m x 4m, grid, 5% reserve)
  const gridRes = evaluateGardenLayout({
    lengthM: 60,
    widthM: 40,
    rowSpacingM: 5,
    plantSpacingM: 4,
    bedWidthM: 6,
    canalWidthM: 2,
    pathWidthM: 2,
    reservePercent: 5,
    pattern: 'grid',
  })
  assert.equal(gridRes.status, 'valid')
  assert.ok(gridRes.metrics)

  // Strict conservation law: path + canal + plantable === totalAreaSqm (ZERO double-counting!)
  const m = gridRes.metrics
  assert.equal(m.totalAreaSqm, 2400)
  assert.ok(
    Math.abs(m.pathAreaSqm + m.canalAreaSqm + m.plantableAreaSqm - m.totalAreaSqm) < 1e-6,
    'Area breakdown must conserve totalAreaSqm with zero overlap'
  )
  assert.equal(m.nonPlantableAreaSqm, Number((m.pathAreaSqm + m.canalAreaSqm).toFixed(4)))
  assert.ok(m.plantedTrees > 0)
  assert.equal(m.totalSeedlings, m.plantedTrees + m.reserveTrees)

  // Small/medium plot (< 180 trees): SVG renders EXACT 1:1 count matching plantedTrees!
  assert.equal(gridRes.svg.status, 'ready')
  assert.equal(gridRes.svg.isRepresentativeSample, false)
  assert.equal(gridRes.svg.renderedTrees, m.plantedTrees)
  assert.equal(gridRes.svg.trees.length, m.plantedTrees)

  // Reserve percentage MUST NOT change plantedTrees or SVG renderedTrees!
  const highReserve = evaluateGardenLayout({
    lengthM: 60,
    widthM: 40,
    rowSpacingM: 5,
    plantSpacingM: 4,
    bedWidthM: 6,
    canalWidthM: 2,
    pathWidthM: 2,
    reservePercent: 25,
    pattern: 'grid',
  })
  assert.equal(highReserve.metrics?.plantedTrees, m.plantedTrees)
  assert.equal(highReserve.svg.renderedTrees, m.plantedTrees)
  assert.ok((highReserve.metrics?.reserveTrees ?? 0) > m.reserveTrees)
  assert.equal(
    highReserve.metrics?.totalSeedlings,
    (highReserve.metrics?.plantedTrees ?? 0) + (highReserve.metrics?.reserveTrees ?? 0)
  )

  // Case 2: Staggered layout vs Grid on flat field (no internal canal, 50m x 30m, 5m x 5m)
  const flatGrid = evaluateGardenLayout({
    lengthM: 50,
    widthM: 30,
    rowSpacingM: 5,
    plantSpacingM: 5,
    bedWidthM: 30,
    canalWidthM: 0,
    pathWidthM: 0,
    reservePercent: 0,
    pattern: 'grid',
  })
  const flatStaggered = evaluateGardenLayout({
    lengthM: 50,
    widthM: 30,
    rowSpacingM: 5,
    plantSpacingM: 5,
    bedWidthM: 30,
    canalWidthM: 0,
    pathWidthM: 0,
    reservePercent: 0,
    pattern: 'staggered',
  })
  assert.equal(flatGrid.metrics?.plantedTrees, 60) // 6 rows x 10 cols
  assert.ok((flatStaggered.metrics?.plantedTrees ?? 0) > 0)
  assert.equal(flatStaggered.svg.renderedTrees, flatStaggered.metrics?.plantedTrees)
  // Verify staggered trees remain strictly inside physical plot bounds [0..lengthM, 0..widthM]
  for (const pt of flatStaggered.svg.trees) {
    assert.ok(pt.xM >= 0 && pt.xM <= 50, `Tree X out of bounds: ${pt.xM}`)
    assert.ok(pt.yM >= 0 && pt.yM <= 30, `Tree Y out of bounds: ${pt.yM}`)
  }

  // Case 3: Huge plot (10 ha = 400m x 250m) -> SVG downsamples cleanly (<= 180 nodes) and flags representative sample
  const hugePlot = evaluateGardenLayout({
    lengthM: 400,
    widthM: 250,
    rowSpacingM: 5,
    plantSpacingM: 4,
    bedWidthM: 6,
    canalWidthM: 2,
    pathWidthM: 3,
    reservePercent: 5,
    pattern: 'grid',
  })
  assert.equal(hugePlot.status, 'valid')
  assert.ok((hugePlot.metrics?.plantedTrees ?? 0) > 2000)
  assert.equal(hugePlot.svg.isRepresentativeSample, true)
  assert.ok(hugePlot.svg.renderedTrees > 0 && hugePlot.svg.renderedTrees <= 180)
  assert.equal(hugePlot.svg.actualPlantedTrees, hugePlot.metrics?.plantedTrees)

  // Case 4: Zero-tree tiny plot (4m x 3m with 6m x 6m spacing) -> 0 trees, 0 SVG nodes
  const zeroPlot = evaluateGardenLayout({
    lengthM: 4,
    widthM: 3,
    rowSpacingM: 6,
    plantSpacingM: 6,
    bedWidthM: 3,
    canalWidthM: 0,
    pathWidthM: 0,
    reservePercent: 10,
    pattern: 'grid',
  })
  assert.equal(zeroPlot.status, 'valid')
  assert.equal(zeroPlot.metrics?.plantedTrees, 0)
  assert.equal(zeroPlot.metrics?.reserveTrees, 0)
  assert.equal(zeroPlot.metrics?.totalSeedlings, 0)
  assert.equal(zeroPlot.svg.status, 'zero_trees')
  assert.equal(zeroPlot.svg.trees.length, 0)

  // Case 5: Invalid inputs (path >= length, canal > 0 with bed = 0, negative spacing) -> invalid_input & 0 SVG nodes
  const badPath = evaluateGardenLayout({
    lengthM: 10,
    widthM: 10,
    rowSpacingM: 5,
    plantSpacingM: 5,
    bedWidthM: 6,
    canalWidthM: 2,
    pathWidthM: 10,
    reservePercent: 5,
    pattern: 'grid',
  })
  assert.equal(badPath.status, 'invalid_input')
  assert.equal(badPath.svg.trees.length, 0)

  const badBed = evaluateGardenLayout({
    lengthM: 50,
    widthM: 30,
    rowSpacingM: 5,
    plantSpacingM: 5,
    bedWidthM: 0,
    canalWidthM: 2,
    pathWidthM: 0,
    reservePercent: 5,
    pattern: 'grid',
  })
  assert.equal(badBed.status, 'invalid_input')
  assert.equal(badBed.svg.trees.length, 0)
})

test('GĐ7.3c 52-Crop Calculation Classification & Per-Field Data Honesty', () => {
  const dir = buildUnifiedCropDirectory()
  assert.equal(dir.length, 52)

  const byMethod = {
    row_spacing: dir.filter((c) => c.calculationMethod === 'row_spacing'),
    rice_kg_ha: dir.filter((c) => c.calculationMethod === 'rice_kg_ha'),
    area_only: dir.filter((c) => c.calculationMethod === 'area_only'),
  }
  assert.equal(byMethod.rice_kg_ha.length, 1, 'Only Lúa nước uses rice_kg_ha')
  assert.equal(byMethod.rice_kg_ha[0].catalogSlug, 'lua-nuoc')
  assert.equal(byMethod.area_only.length, 11, '11 dense leafy/broadcast/aquatic crops use area_only')
  assert.equal(byMethod.row_spacing.length, 40, '40 orchard/row/trellis crops use row_spacing')

  for (const slug of ['cai-xanh', 'rau-muong', 'dau-xanh', 'hoa-sung']) {
    const crop = findUnifiedCropBySlug(dir, slug)
    assert.ok(crop, `Expected crop ${slug}`)
    assert.equal(crop.calculationMethod, 'area_only')
  }

  // Per-field availability honesty: never conflate verified crop profile with verified numeric spacing
  const pomelo = findUnifiedCropBySlug(dir, 'buoi')
  assert.ok(pomelo)
  assert.equal(pomelo.fieldAvailability.hasVerifiedSpacing, true)
  assert.equal(pomelo.fieldAvailability.hasVerifiedSalinity, true)
  assert.equal(pomelo.fieldAvailability.hasVerifiedSoilPh, true)

  const mango = findUnifiedCropBySlug(dir, 'xoai')
  assert.ok(mango)
  assert.equal(mango.hasVerifiedProfile, true)
  assert.equal(mango.fieldAvailability.hasVerifiedSpacing, false)
  assert.equal(mango.fieldAvailability.hasVerifiedBedOrCanal, true)

  const durian = findUnifiedCropBySlug(dir, 'sau-rieng')
  assert.ok(durian)
  assert.equal(durian.hasVerifiedProfile, true)
  assert.equal(durian.fieldAvailability.hasVerifiedSpacing, false)
  assert.equal(durian.fieldAvailability.hasVerifiedBedOrCanal, true)
  assert.equal(durian.fieldAvailability.hasVerifiedSalinity, true)
  assert.equal(durian.fieldAvailability.hasVerifiedSoilPh, true)

  const mangosteen = findUnifiedCropBySlug(dir, 'mang-cut')
  assert.ok(mangosteen)
  assert.equal(mangosteen.fieldAvailability.hasVerifiedSpacing, false)
  assert.equal(mangosteen.fieldAvailability.hasVerifiedBedOrCanal, false)
  assert.equal(mangosteen.fieldAvailability.hasVerifiedSalinity, false)
  assert.equal(mangosteen.fieldAvailability.hasVerifiedSoilPh, false)

  // Workspace defaults to 'quick' sub-mode and syncs calculationMethod cleanly
  const initial = createInitialWorkspaceState(dir)
  assert.equal(initial.designSubMode, 'quick')
  assert.equal(initial.calculationMethod, 'row_spacing')

  const leafyState = selectWorkspaceCrop(initial, 'cai-xanh', dir)
  assert.equal(leafyState.calculationMethod, 'area_only')
  assert.equal(leafyState.mode, 'orchard')

  const riceState = selectWorkspaceCrop(leafyState, 'lua-nuoc', dir)
  assert.equal(riceState.calculationMethod, 'rice_kg_ha')
  assert.equal(riceState.mode, 'rice')
})

test('GĐ7.3c 2D SVG Geometric Consistency: Real center-to-center row spacing across canals vs within beds', () => {
  // 1 row per 6m bed + 2m canal -> real center-to-center distance between rows is 8m (NOT 5m!)
  const acrossCanal = evaluateGardenLayout({
    lengthM: 60,
    widthM: 40,
    rowSpacingM: 5,
    plantSpacingM: 4,
    bedWidthM: 6,
    canalWidthM: 2,
    pathWidthM: 2,
    reservePercent: 5,
    pattern: 'grid',
  })
  assert.equal(acrossCanal.status, 'valid')
  assert.ok(acrossCanal.metrics)
  assert.equal(acrossCanal.metrics.actualRowSpacingM, 8)
  assert.equal(acrossCanal.metrics.rowSpacingRelation, 'across_canal')
  assert.equal(acrossCanal.metrics.hasRowSpacingMismatch, true)
  assert.ok(acrossCanal.metrics.rowSpacingMismatchNote?.includes('8 m'))
  assert.ok(acrossCanal.metrics.rowSpacingMismatchNote?.includes('5 m'))
  assert.equal(acrossCanal.svg.actualRowSpacingM, 8)
  assert.equal(acrossCanal.svg.hasRowSpacingMismatch, true)

  // 2 rows per 12m bed + 2m canal -> within-bed is exact 5m, across-canal is exact 9m (not hidden!)
  const withinBed = evaluateGardenLayout({
    lengthM: 60,
    widthM: 40,
    rowSpacingM: 5,
    plantSpacingM: 4,
    bedWidthM: 12,
    canalWidthM: 2,
    pathWidthM: 2,
    reservePercent: 5,
    pattern: 'grid',
  })
  assert.equal(withinBed.status, 'valid')
  assert.ok(withinBed.metrics)
  assert.equal(withinBed.metrics.actualRowSpacingM, 5)
  assert.equal(withinBed.metrics.withinBedRowSpacingM, 5)
  assert.equal(withinBed.metrics.acrossCanalRowSpacingM, 9)
  assert.equal(withinBed.metrics.rowSpacingRelation, 'within_bed')
  assert.equal(withinBed.metrics.hasRowSpacingMismatch, false)
  assert.ok(withinBed.metrics.rowSpacingMismatchNote?.includes('5 m'))
  assert.ok(withinBed.metrics.rowSpacingMismatchNote?.includes('9 m'))
  assert.equal(withinBed.svg.withinBedRowSpacingM, 5)
  assert.equal(withinBed.svg.acrossCanalRowSpacingM, 9)

  // Flat field without canal (canal = 0) -> no across-canal distance, zero note
  const flatNoCanal = evaluateGardenLayout({
    lengthM: 60,
    widthM: 40,
    rowSpacingM: 5,
    plantSpacingM: 4,
    bedWidthM: 40,
    canalWidthM: 0,
    pathWidthM: 0,
    reservePercent: 5,
    pattern: 'grid',
  })
  assert.equal(flatNoCanal.metrics?.withinBedRowSpacingM, 5)
  assert.equal(flatNoCanal.metrics?.acrossCanalRowSpacingM, null)
  assert.equal(flatNoCanal.metrics?.rowSpacingMismatchNote, null)
})

test('GĐ7.3c Owner Review #1: Switching area unit converts equivalent area & never inflates land or seedlings', () => {
  const dir = buildUnifiedCropDirectory()
  const initial = createInitialWorkspaceState(dir)
  // Initial: 2400 m² (60 x 40 m)
  assert.equal(initial.areaInput, '2400')
  assert.equal(initial.areaUnit, 'm2')
  assert.equal(initial.lengthM, '60')
  assert.equal(initial.widthM, '40')

  // Switch m² -> ha: MUST convert 2400 -> 0.24 (NEVER 2400 ha!)
  const asHa = switchWorkspaceAreaUnit(initial, 'ha')
  assert.equal(asHa.areaUnit, 'ha')
  assert.equal(asHa.areaInput, '0.24')
  assert.equal(asHa.lengthM, '60')
  assert.equal(asHa.widthM, '40')

  // Switch ha -> cong_nho: 0.24 ha = 2.4 công nhỏ
  const asCongNho = switchWorkspaceAreaUnit(asHa, 'cong_nho')
  assert.equal(asCongNho.areaUnit, 'cong_nho')
  assert.equal(asCongNho.areaInput, '2.4')

  // Switch cong_nho -> cong_lon: 2400 / 1296 = 1.8519 công lớn
  const asCongLon = switchWorkspaceAreaUnit(asCongNho, 'cong_lon')
  assert.equal(asCongLon.areaUnit, 'cong_lon')
  assert.ok(Math.abs(Number(asCongLon.areaInput) - 2400 / 1296) < 0.001)

  // Switch back to m² -> still ~2400 m² and dimensions unchanged
  const backToM2 = switchWorkspaceAreaUnit(asCongLon, 'm2')
  assert.equal(backToM2.areaUnit, 'm2')
  assert.ok(Math.abs(Number(backToM2.areaInput) - 2400) < 0.2)
  assert.equal(backToM2.lengthM, '60')
  assert.equal(backToM2.widthM, '40')
})

test('Farming Solutions & Tools Unified 52-Crop Merge: Zero 52/53 Pomelo duplicate, real IDs only, honest slug resolution', () => {
  const simulatedMySqlPublished = DEFAULT_VERIFIED_PUBLISHED_SLUGS.map((slug, idx) => ({
    id: idx + 1,
    slug,
    commonName: slug === 'buoi-da-xanh' ? 'Bưởi da xanh' : slug,
    categoryKey: (slug === 'lua-nuoc' ? 'food_crop' : slug === 'dua-xiem' ? 'industrial' : 'fruit') as
      | 'fruit'
      | 'food_crop'
      | 'industrial',
  }))

  const merged = mergeCatalogWithPublishedCrops(simulatedMySqlPublished)
  assert.equal(merged.length, 52, 'Merging 10 MySQL published crops MUST keep total at exact 52 (never 53)')

  const pomeloMatches = merged.filter((c) => c.catalogSlug === 'buoi' || c.slug.includes('buoi'))
  assert.equal(pomeloMatches.length, 1, 'Pomelo (`buoi` + `buoi-da-xanh`) MUST appear exactly once')
  assert.equal(pomeloMatches[0].slug, 'buoi-da-xanh')
  assert.equal(pomeloMatches[0].catalogSlug, 'buoi')
  assert.equal(pomeloMatches[0].isPublished, true)
  assert.ok(pomeloMatches[0].publishedCropId, 'Published crop carries real DB ID')

  // Lookup works identically for both `buoi` and `buoi-da-xanh`
  assert.equal(resolvePublishedSlug('buoi'), 'buoi-da-xanh')
  assert.equal(resolveCatalogSlug('buoi-da-xanh'), 'buoi')
  assert.equal(findMergedCropBySlug(merged, 'buoi')?.slug, 'buoi-da-xanh')
  assert.equal(findMergedCropBySlug(merged, 'buoi-da-xanh')?.catalogSlug, 'buoi')

  // Reference crops NEVER fabricate DB IDs
  const refCrop = findMergedCropBySlug(merged, 'oi')
  assert.ok(refCrop)
  assert.equal(refCrop.isPublished, false)
  assert.equal(refCrop.publishedCropId, null)

  // Verify Guest / FARMER / BUYER role handling for Cổng Nông dân card
  const guestCard = resolveFarmingPortalCard(false, null)
  assert.equal(guestCard.roleKey, 'GUEST')
  assert.equal(guestCard.targetPath, '/login?redirect=%2Ffarmer%2Fproduction-areas')

  const farmerCard = resolveFarmingPortalCard(true, 'FARMER')
  assert.equal(farmerCard.roleKey, 'FARMER')
  assert.equal(farmerCard.targetPath, '/farmer/production-areas')

  const buyerCard = resolveFarmingPortalCard(true, 'BUYER')
  assert.equal(buyerCard.roleKey, 'BUYER')
  assert.equal(buyerCard.targetPath, '/buyer/demands')
})

test('Cross-Tool Workspace Linking: persists inputs, invalidates stale evaluations on crop/area change, keeps EC honest, and gates Meka AI context', () => {
  const dir = buildUnifiedCropDirectory()
  let state = createInitialWorkspaceState(dir)
  let cache: Record<string, WorkspaceConditionAreaSnapshot> = {}

  // 1. Measure high salinity (2.5‰) on Bưởi da xanh -> danger alert across tools + valid for Meka AI
  state = updateWorkspaceCondition(state, { salinityInput: '2.5', salinityUnit: 'ppt', soilPhInput: '6.0' })
  assert.equal(state.conditionNeedsRecheck, false)
  let overview = deriveWorkspaceOverview(state)
  assert.equal(overview.condition.tone, 'danger')
  assert.equal(overview.condition.isValidForAi, true)
  assert.ok(overview.condition.bannerTitle?.includes('Bưởi da xanh'))
  const promptWithDanger = buildWorkspaceMekaAiPrompt(state, 'design')
  assert.ok(promptWithDanger.includes('2.5 ‰'))
  assert.ok(promptWithDanger.includes('126 cây'))

  // 2. Switch crop (Bưởi -> Sầu riêng) within SAME orchard:
  //    MUST keep raw measurements (2.5 & 6.0), MUST clear old evaluation, MUST flag recheck, MUST NOT send stale evaluation to Meka AI
  state = selectWorkspaceCrop(state, 'sau-rieng', dir)
  assert.equal(state.conditionInput.salinityInput, '2.5')
  assert.equal(state.conditionInput.soilPhInput, '6.0')
  assert.equal(state.conditionSummary, null)
  assert.equal(state.conditionNeedsRecheck, true)
  overview = deriveWorkspaceOverview(state)
  assert.equal(overview.condition.tone, 'recheck')
  assert.equal(overview.condition.isValidForAi, false)
  const stalePrompt = buildWorkspaceMekaAiPrompt(state, 'season')
  assert.equal(stalePrompt.includes('2.5 ‰'), false, 'Meka AI MUST NOT receive stale condition evaluation')

  // 3. Explicitly re-evaluate for Sầu riêng -> fresh conclusion & recheck cleared
  state = reevaluateWorkspaceCondition(state)
  assert.equal(state.conditionNeedsRecheck, false)
  assert.equal(state.conditionSummary?.cropSlug, 'sau-rieng')
  overview = deriveWorkspaceOverview(state)
  assert.equal(overview.condition.tone, 'danger')
  assert.equal(overview.condition.isValidForAi, true)

  // 4. Switch Farmer production area (Area 1 -> Area 2 -> back to Area 1):
  //    Area 2 MUST NOT inherit Area 1's soil/water readings; switching back to Area 1 restores Area 1's own readings!
  const stepA1 = switchWorkspaceProductionArea(state, '101', 'Vườn A', cache, { areaInput: '1', areaUnit: 'ha' })
  state = stepA1.nextState
  cache = stepA1.nextCache
  assert.equal(state.conditionInput.salinityInput, '', 'New area 101 must start clean, never inherit unattached readings')
  state = updateWorkspaceCondition(state, { salinityInput: '0.4', salinityUnit: 'ppt', soilPhInput: '6.2' })
  state = updateWorkspaceSeasonDraft(state, {
    startDateIso: '2026-12-15',
    expectedHarvestStartIso: '2027-04-01',
  })

  // Switch to Area 202 -> Area 202 must NOT inherit Area 101's 0.4‰!
  const stepA2 = switchWorkspaceProductionArea(state, '202', 'Vườn B', cache, { areaInput: '2', areaUnit: 'ha' })
  state = stepA2.nextState
  cache = stepA2.nextCache
  assert.equal(state.conditionInput.salinityInput, '', 'Area 202 must never inherit Area 101 measurements')
  assert.equal(state.conditionSummary, null)
  // Changing area dimensions preserves seasonDraft!
  assert.equal(state.seasonDraft.startDateIso, '2026-12-15')
  assert.equal(state.seasonDraft.expectedHarvestStartIso, '2027-04-01')

  // Switch back to Area 101 -> restores Area 101's 0.4‰ & 6.2 pH!
  const stepBackA1 = switchWorkspaceProductionArea(state, '101', 'Vườn A', cache)
  state = stepBackA1.nextState
  cache = stepBackA1.nextCache
  assert.equal(state.conditionInput.salinityInput, '0.4')
  assert.equal(state.conditionInput.soilPhInput, '6.2')
  assert.equal(state.conditionNeedsRecheck, false)

  // 5. EC (mS/cm) MUST remain honest insufficient_data (never safe, never danger)
  state = updateWorkspaceCondition(state, { salinityInput: '12', salinityUnit: 'ec_ms_cm', soilPhInput: '' })
  overview = deriveWorkspaceOverview(state)
  assert.equal(overview.condition.tone, 'insufficient')
  assert.ok(overview.condition.bannerMessage?.includes('mS/cm (EC)'))

  // 6. Changing area size recalculates planting count while preserving seasonDraft
  state = updateWorkspaceSpacing(state, { rowSpacingM: '8', plantSpacingM: '8' })
  const beforeTrees = deriveWorkspaceOverview(state).planting.shortLabel
  state = updateWorkspaceArea(state, '4800', 'm2')
  const afterTrees = deriveWorkspaceOverview(state).planting.shortLabel
  assert.notEqual(beforeTrees, 'Chưa tính')
  assert.notEqual(beforeTrees, afterTrees)
  assert.equal(state.seasonDraft.startDateIso, '2026-12-15')
})

test('GĐ3 Hub Crop Persistence: strict priority (?crop= > localStorage > default), alias resolution & safe storage handling', () => {
  const dir = buildUnifiedCropDirectory()

  // 1. URL `?crop=` ALWAYS beats localStorage
  assert.equal(resolvePreferredCropSlug(dir, 'sau-rieng', 'xoai'), 'sau-rieng')
  assert.equal(resolvePreferredCropSlug(dir, 'buoi-da-xanh', 'xoai'), 'buoi')

  // 2. Falls back to valid localStorage slug when URL `?crop=` is absent or invalid
  assert.equal(resolvePreferredCropSlug(dir, null, 'xoai'), 'xoai')
  assert.equal(resolvePreferredCropSlug(dir, 'invalid-crop-xyz', 'oi'), 'oi')
  assert.equal(resolvePreferredCropSlug(dir, '   ', 'lua-nuoc'), 'lua-nuoc')

  // 3. Returns null (default crop fallback) when both URL and localStorage are empty/invalid
  assert.equal(resolvePreferredCropSlug(dir, null, null), null)
  assert.equal(resolvePreferredCropSlug(dir, 'non-existent', 'also-invalid'), null)

  // 4. Read/write persistence with in-memory storage
  const store = new Map<string, string>()
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v)
    },
  }
  assert.equal(readPersistedCropSlug(mockStorage), null)
  writePersistedCropSlug('Sau-Rieng', mockStorage)
  assert.equal(store.get(FARMING_TOOLS_CROP_STORAGE_KEY), 'sau-rieng')
  assert.equal(readPersistedCropSlug(mockStorage), 'sau-rieng')

  // 5. Throwing storage (private browsing / quota exceeded) never crashes
  const brokenStorage = {
    getItem: () => {
      throw new Error('SecurityError')
    },
    setItem: () => {
      throw new Error('QuotaExceededError')
    },
  }
  assert.doesNotThrow(() => writePersistedCropSlug('xoai', brokenStorage))
  assert.equal(readPersistedCropSlug(brokenStorage), null)
})
