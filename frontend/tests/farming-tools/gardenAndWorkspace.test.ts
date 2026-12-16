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
import {
  buildTodayAlertModel,
  formatReferencePriceDisplay,
  resolveAreaExactCatalogCrop,
  selectRelevantBuyerDemands,
  selectTopUpcomingReminders,
} from '../../src/features/farming-tools/dashboardHelpers.ts'
import type { ApiBuyerDemand } from '../../src/features/farming/types/apiContract.ts'
import type { FarmerReminder } from '../../src/types/farmerPortal.ts'
import {
  FARMING_TOOLS_CROP_STORAGE_KEY,
  buildWorkspaceMekaAiPrompt,
  createInitialWorkspaceState,
  deriveWorkspaceOverview,
  readPersistedCropSlug,
  reevaluateWorkspaceCondition,
  resolvePreferredCropSlug,
  selectWorkspaceCrop,
  switchWorkspaceProductionArea,
  updateWorkspaceCondition,
  updateWorkspaceSeasonDraft,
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

test('Shared Workspace State (2 Core Tools): Switching crops resets dependent conclusions & resets rice stage key cleanly', () => {
  const dir = buildUnifiedCropDirectory()
  let state = createInitialWorkspaceState(dir)

  assert.equal(state.publishedCropSlug, 'buoi-da-xanh')
  assert.equal(state.hasVerifiedProfile, true)

  // Evaluate salinity & pH on Bưởi da xanh
  state = updateWorkspaceCondition(state, {
    salinityInput: '0.5',
    salinityUnit: 'ppt',
    soilPhInput: '6.0',
  })
  assert.ok(state.conditionSummary)

  // Switch to reference crop lacking verified thresholds (Măng cụt)
  const mangosteenState = selectWorkspaceCrop(state, 'mang-cut', dir)
  assert.equal(mangosteenState.catalogCropSlug, 'mang-cut')
  assert.equal(mangosteenState.hasVerifiedProfile, false)
  // Raw readings persist for same orchard, but old conclusion MUST reset & require recheck
  assert.equal(mangosteenState.conditionInput.salinityInput, '0.5')
  assert.equal(mangosteenState.conditionSummary, null)
  assert.equal(mangosteenState.conditionNeedsRecheck, true)
  assert.equal(mangosteenState.conditionRecheckReason, 'crop_changed')

  // Switch to Lúa nước -> resets salinityStageKey to valid Rice stage
  const riceState = selectWorkspaceCrop(mangosteenState, 'lua-nuoc', dir)
  assert.equal(riceState.publishedCropSlug, 'lua-nuoc')
  assert.notEqual(riceState.conditionInput.salinityStageKey, 'general')

  // Switch back to Dừa xiêm -> Rice stage MUST NOT leak to orchard crop
  const coconutState = selectWorkspaceCrop(riceState, 'dua-xiem', dir)
  assert.equal(coconutState.publishedCropSlug, 'dua-xiem')
  assert.equal(coconutState.conditionInput.salinityStageKey, 'general')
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

test('Cross-Tool Workspace Linking (Condition & Season): persists inputs, invalidates stale evaluations, isolates Farmer areas, keeps EC honest, and gates Meka AI context', () => {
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
  const promptWithDanger = buildWorkspaceMekaAiPrompt(state, 'condition')
  assert.ok(promptWithDanger.includes('2.5 ‰'))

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
  const stepA1 = switchWorkspaceProductionArea(state, '101', 'Vườn A', cache)
  state = stepA1.nextState
  cache = stepA1.nextCache
  assert.equal(state.conditionInput.salinityInput, '', 'New area 101 must start clean, never inherit unattached readings')
  state = updateWorkspaceCondition(state, { salinityInput: '0.4', salinityUnit: 'ppt', soilPhInput: '6.2' })
  state = updateWorkspaceSeasonDraft(state, {
    startDateIso: '2026-12-15',
    expectedHarvestStartIso: '2027-04-01',
  })

  // Switch to Area 202 -> Area 202 must NOT inherit Area 101's 0.4‰!
  const stepA2 = switchWorkspaceProductionArea(state, '202', 'Vườn B', cache)
  state = stepA2.nextState
  cache = stepA2.nextCache
  assert.equal(state.conditionInput.salinityInput, '', 'Area 202 must never inherit Area 101 measurements')
  assert.equal(state.conditionSummary, null)
  // Switching area preserves seasonDraft!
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

  // 6. Season summary reflects draft cleanly
  assert.equal(overview.season.hasPlan, true)
  assert.equal(overview.season.shortLabel, 'Thu 01/04')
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

test('Bước 2 Dashboard Helpers: exact Area->Crop sync (zero name guessing), reminder priority (Quá hạn -> Hôm nay -> Sắp tới), honest buyer demands & compact today alert', () => {
  const dir = buildUnifiedCropDirectory()

  // 1. Area -> Crop sync ONLY uses crop_name / current_season.crop_name, NEVER area.name
  const matchedByField = resolveAreaExactCatalogCrop(
    { crop_name: 'Sầu riêng', current_season: null },
    dir
  )
  assert.equal(matchedByField?.catalogSlug, 'sau-rieng')

  const matchedBySeason = resolveAreaExactCatalogCrop(
    { crop_name: null, current_season: { id: 1, season_name: 'Vụ Đông Xuân', crop_name: 'Bưởi da xanh', status: 'ACTIVE', expected_harvest_start: null, expected_harvest_end: null } },
    dir
  )
  assert.equal(matchedBySeason?.catalogSlug, 'buoi')

  const noCropFields = resolveAreaExactCatalogCrop(
    { crop_name: null, current_season: null },
    dir
  )
  assert.equal(noCropFields, null, 'Must never guess crop when crop_name & current_season are null')

  // 2. Reminders sorted strictly Quá hạn -> Hôm nay -> Sắp tới, max 3, excludes DONE/DISMISSED
  const mockReminders: FarmerReminder[] = [
    {
      id: 1, title: 'Tưới nước tuần sau', reminder_type: 'WATERING', due_date: '2026-12-25', due_time: null,
      note: null, status: 'PENDING', is_overdue: false, is_due_today: false, completed_at: null,
      production_area_id: 10, production_area_name: 'Vườn Xoài', crop_season_id: null, crop_season_name: null, created_at: null, updated_at: null,
    },
    {
      id: 2, title: 'Bón phân đợt 2', reminder_type: 'FERTILIZING', due_date: '2026-12-16', due_time: '08:00',
      note: null, status: 'PENDING', is_overdue: false, is_due_today: true, completed_at: null,
      production_area_id: 10, production_area_name: 'Vườn Xoài', crop_season_id: null, crop_season_name: null, created_at: null, updated_at: null,
    },
    {
      id: 3, title: 'Kiểm tra sâu đục thân', reminder_type: 'PEST_CONTROL', due_date: '2026-12-14', due_time: null,
      note: null, status: 'PENDING', is_overdue: true, is_due_today: false, completed_at: null,
      production_area_id: 10, production_area_name: 'Vườn Xoài', crop_season_id: null, crop_season_name: null, created_at: null, updated_at: null,
    },
    {
      id: 4, title: 'Việc đã xong', reminder_type: 'OTHER', due_date: '2026-12-13', due_time: null,
      note: null, status: 'DONE', is_overdue: false, is_due_today: false, completed_at: '2026-12-13',
      production_area_id: 10, production_area_name: 'Vườn Xoài', crop_season_id: null, crop_season_name: null, created_at: null, updated_at: null,
    },
    {
      id: 5, title: 'Tỉa cành cuối tháng', reminder_type: 'OTHER', due_date: '2026-12-28', due_time: null,
      note: null, status: 'PENDING', is_overdue: false, is_due_today: false, completed_at: null,
      production_area_id: 10, production_area_name: 'Vườn Xoài', crop_season_id: null, crop_season_name: null, created_at: null, updated_at: null,
    },
  ]
  const top3 = selectTopUpcomingReminders(mockReminders, 3)
  assert.equal(top3.length, 3)
  assert.deepEqual(
    top3.map((r) => [r.id, r.urgency]),
    [
      [3, 'overdue'],
      [2, 'today'],
      [1, 'upcoming'],
    ]
  )

  // 3. Buyer demands price formatting strictly follows UI_LOCK ("Liên hệ / Thỏa thuận" when null/empty/0)
  assert.equal(formatReferencePriceDisplay(null).label, 'Liên hệ / Thỏa thuận')
  assert.equal(formatReferencePriceDisplay('').label, 'Liên hệ / Thỏa thuận')
  assert.equal(formatReferencePriceDisplay('0').label, 'Liên hệ / Thỏa thuận')
  assert.equal(formatReferencePriceDisplay('65000').label, '65.000 đ/kg')
  assert.equal(formatReferencePriceDisplay('55.000 - 60.000 đ/kg').label, '55.000 - 60.000 đ/kg')

  const mockDemands: ApiBuyerDemand[] = [
    {
      id: 101, code: 'BD-101', buyer_id: 2,
      buyer_organization: { display_name: 'HTX Trái cây Tiền Giang', buyer_type: 'COOPERATIVE' },
      crop_id: 2, crop_source_mode: 'CATALOG', title: 'Thu mua Sầu riêng Ri6 xuất khẩu',
      crop_name: 'Sầu riêng', variety: 'Ri6', category: 'fruit', required_quantity_kg: '5000',
      province_code: '82', commune_code: null, province: { code: '82', name: 'Tiền Giang' },
      needed_from_date: '2026-12-20', needed_to_date: '2027-01-20', quality_requirements: null,
      pickup_method: 'FARM_GATE', reference_price: null, notes: null, status: 'OPEN',
      moderation_status: 'APPROVED', published_at: '2026-12-15T10:00:00Z',
      created_at: '2026-12-15T10:00:00Z', updated_at: '2026-12-15T10:00:00Z',
    },
    {
      id: 102, code: 'BD-102', buyer_id: 3,
      buyer_organization: { display_name: 'Vựa Xoài Cao Lãnh', buyer_type: 'WHOLESALER' },
      crop_id: 1, crop_source_mode: 'CATALOG', title: 'Thu mua Xoài cát Hòa Lộc',
      crop_name: 'Xoài', variety: 'Cát Hòa Lộc', category: 'fruit', required_quantity_kg: '3000',
      province_code: '87', commune_code: null, province: { code: '87', name: 'Đồng Tháp' },
      needed_from_date: '2026-12-20', needed_to_date: '2027-01-20', quality_requirements: null,
      pickup_method: 'FARM_GATE', reference_price: '45000', notes: null, status: 'OPEN',
      moderation_status: 'APPROVED', published_at: '2026-12-16T08:00:00Z',
      created_at: '2026-12-16T08:00:00Z', updated_at: '2026-12-16T08:00:00Z',
    },
  ]
  const durianItem = findUnifiedCropBySlug(dir, 'sau-rieng')!
  const matchedDemands = selectRelevantBuyerDemands(mockDemands, { ...durianItem, publishedCropId: 2 }, 3)
  assert.equal(matchedDemands.length, 1)
  assert.equal(matchedDemands[0].id, 101)
  assert.equal(matchedDemands[0].priceLabel, 'Liên hệ / Thỏa thuận')
  assert.equal(matchedDemands[0].hasReferencePrice, false)

  // 4. Today Alert collapses to 1 line when no measurements & no urgent items
  const emptyOverview = deriveWorkspaceOverview(createInitialWorkspaceState(dir))
  const compactAlert = buildTodayAlertModel({
    conditionOverview: emptyOverview.condition,
    farmerDashboard: null,
    topReminders: [],
    cropName: 'Bưởi da xanh',
    isFarmer: false,
  })
  assert.equal(compactAlert.isCompact, true)
  assert.ok(compactAlert.weatherValue.includes('Chưa kết nối'))

  // Expands when Farmer has overdue reminder
  const expandedAlert = buildTodayAlertModel({
    conditionOverview: emptyOverview.condition,
    farmerDashboard: null,
    topReminders: top3,
    cropName: 'Xoài',
    isFarmer: true,
  })
  assert.equal(expandedAlert.isCompact, false)
  assert.equal(expandedAlert.overallTone, 'danger')
  assert.ok(expandedAlert.actionText.includes('Kiểm tra sâu đục thân'))

  // 5. Bước 2B: Area-scoped alert NEVER leaks another area's harvest season or farm-wide reminders
  const farmWideDashboard = {
    kpis: {
      production_areas: { total: 2, active: 2, total_area_ha: 2.5, active_area_ha: 2.5 },
      seasons: { total: 2, active_tracked: 2, upcoming_harvest_30d: 1 },
      farming_logs_total: 10,
      reminders: { supported: true, pending: 3, overdue: 2, due_today: 1 },
    },
    tracked_seasons: [
      {
        id: 50,
        season_name: 'Vụ Xoài Cát Hòa Lộc 2026',
        crop_name: 'Xoài',
        crop_slug: 'xoai',
        variety: null,
        status: 'ACTIVE',
        production_area_id: 10,
        production_area_name: 'Vườn Xoài Cao Lãnh',
        area_value: '1.5',
        area_unit: 'ha',
        start_date: '2026-08-01',
        expected_harvest_start: '2026-12-25',
        expected_harvest_end: '2027-01-10',
        expected_yield_kg: '5000',
        listed_quantity_kg: '0',
        active_listings_count: 0,
      },
    ],
    attention_items: {
      upcoming_harvest_season: {
        id: 50,
        season_name: 'Vụ Xoài Cát Hòa Lộc 2026',
        crop_name: 'Xoài',
        production_area_name: 'Vườn Xoài Cao Lãnh',
        expected_harvest_start: '2026-12-25',
        expected_harvest_end: '2027-01-10',
      },
      pending_proposals_count: 0,
      pending_agreements_count: 0,
      overdue_reminders_count: 2,
      latest_log: null,
    },
  } as unknown as Parameters<typeof buildTodayAlertModel>[0]['farmerDashboard']

  // Filtering area 20 ("Thanh long tam vu") with 0 reminders & 0 seasons -> MUST collapse to compact, zero Mango leak
  const area20Alert = buildTodayAlertModel({
    conditionOverview: emptyOverview.condition,
    farmerDashboard: farmWideDashboard,
    topReminders: [],
    cropName: 'Bưởi da xanh',
    isFarmer: true,
    selectedAreaId: '20',
    selectedAreaName: 'Thanh long tam vu',
    nowMs: Date.parse('2026-12-16T00:00:00Z'),
  })
  assert.equal(area20Alert.isCompact, true, 'Selected area with no own alerts must stay compact and never leak another garden harvest')
  assert.equal(area20Alert.actionText.includes('Xoài'), false)

  // Filtering area 10 ("Vườn Xoài Cao Lãnh") -> DOES pick up area 10's upcoming Mango harvest
  const area10Alert = buildTodayAlertModel({
    conditionOverview: emptyOverview.condition,
    farmerDashboard: farmWideDashboard,
    topReminders: [],
    cropName: 'Xoài',
    isFarmer: true,
    selectedAreaId: '10',
    selectedAreaName: 'Vườn Xoài Cao Lãnh',
    nowMs: Date.parse('2026-12-16T00:00:00Z'),
  })
  assert.equal(area10Alert.isCompact, false)
  assert.ok(area10Alert.headingText.includes('Vườn Xoài Cao Lãnh'))
  assert.ok(area10Alert.actionText.includes('Vụ Xoài Cát Hòa Lộc 2026'))

  // Viewing "Tất cả vườn" with a real condition reading on Bưởi da xanh -> explicitly labels crop name on soil/water reading
  let wsWithSalinity = createInitialWorkspaceState(dir)
  wsWithSalinity = updateWorkspaceCondition(wsWithSalinity, { salinityInput: '0.5' })
  const overviewWithSalinity = deriveWorkspaceOverview(wsWithSalinity)
  const allAreasAlert = buildTodayAlertModel({
    conditionOverview: overviewWithSalinity.condition,
    farmerDashboard: {
      ...farmWideDashboard!,
      attention_items: { ...farmWideDashboard!.attention_items, overdue_reminders_count: 0 },
      kpis: { ...farmWideDashboard!.kpis, reminders: { ...farmWideDashboard!.kpis.reminders, overdue: 0, due_today: 0 } },
    },
    topReminders: [],
    cropName: 'Bưởi da xanh',
    isFarmer: true,
    selectedAreaId: null,
    selectedAreaName: null,
    nowMs: Date.parse('2026-12-16T00:00:00Z'),
  })
  assert.equal(allAreasAlert.isCompact, false)
  assert.equal(allAreasAlert.soilWaterLabel, 'Đất & nước · Bưởi da xanh')
  assert.equal(allAreasAlert.headingText, 'Chú ý hôm nay — Toàn bộ trang trại')
  assert.ok(allAreasAlert.actionText.includes('Vườn Xoài Cao Lãnh'))
})
