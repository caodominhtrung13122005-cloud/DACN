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
