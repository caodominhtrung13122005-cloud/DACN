#!/usr/bin/env node
/**
 * MEKAGREEN Farming Data Integrity Validator & Publication Gate Audit
 *
 * Verifies relational consistency, unique identifiers, referential integrity,
 * source authenticity links, 3-state status separation, and Publication Gate safety.
 *
 * Run directly: node frontend/scripts/validate-farming-data.mjs
 */

import { CROP_CATEGORIES, ISSUE_CATEGORIES } from '../src/data/farming/categories.ts'
import { KNOWLEDGE_SOURCES } from '../src/data/farming/sources.ts'
import { CROPS } from '../src/data/farming/crops.ts'
import { PLANT_ISSUES } from '../src/data/farming/issues.ts'
import { isEligibleForPublic } from '../src/features/farming/types/index.ts'
import { PUBLICATION_ALLOWLIST } from '../src/data/farming/publicationAllowlist.ts'
import { PUBLIC_CROPS, PUBLIC_ISSUES } from '../src/data/farming/publicDataset.ts'

export function validateFarmingData(dataset) {
  const errors = []
  const warnings = []

  const {
    cropCategories,
    issueCategories,
    knowledgeSources,
    crops,
    plantIssues,
    publicationAllowlist,
    publicCrops,
    publicIssues,
  } = dataset

  // 1. Unique IDs across all entities
  const seenIds = new Map() // id -> collectionName
  const checkId = (id, collection) => {
    if (!id || typeof id !== 'string') {
      errors.push(`[${collection}] Entity has empty or non-string ID.`)
      return
    }
    if (seenIds.has(id)) {
      errors.push(`[DUPLICATE_ID] ID "${id}" in ${collection} duplicates ID already declared in ${seenIds.get(id)}.`)
    } else {
      seenIds.set(id, collection)
    }
  }

  cropCategories.forEach((c) => checkId(c.key, 'CROP_CATEGORIES'))
  issueCategories.forEach((i) => checkId(i.key, 'ISSUE_CATEGORIES'))
  knowledgeSources.forEach((s) => checkId(s.id, 'KNOWLEDGE_SOURCES'))
  crops.forEach((c) => checkId(c.id, 'CROPS'))
  plantIssues.forEach((i) => checkId(i.id, 'PLANT_ISSUES'))

  // 2. Slug uniqueness within each namespace
  const checkNamespaceSlugs = (items, namespace) => {
    const slugs = new Set()
    items.forEach((item, idx) => {
      if (!item.slug || typeof item.slug !== 'string') {
        errors.push(`[${namespace}] Item at index ${idx} has missing or invalid slug.`)
        return
      }
      if (slugs.has(item.slug)) {
        errors.push(`[DUPLICATE_SLUG] Duplicate slug "${item.slug}" within namespace "${namespace}".`)
      } else {
        slugs.add(item.slug)
      }
    })
  }

  checkNamespaceSlugs(cropCategories, 'cropCategories')
  checkNamespaceSlugs(issueCategories, 'issueCategories')
  checkNamespaceSlugs(crops, 'crops')
  checkNamespaceSlugs(plantIssues, 'plantIssues')

  // 3. Category reference validity for Crops
  const validCategoryKeys = new Set(cropCategories.map((c) => c.key))
  crops.forEach((crop) => {
    if (!validCategoryKeys.has(crop.categoryKey)) {
      errors.push(`[INVALID_CATEGORY] Crop "${crop.id}" references unknown categoryKey "${crop.categoryKey}".`)
    }
  })

  // 4. Issue type reference validity for PlantIssues
  const validIssueTypes = new Set(issueCategories.map((i) => i.key))
  plantIssues.forEach((issue) => {
    if (!validIssueTypes.has(issue.issueType)) {
      errors.push(`[INVALID_ISSUE_TYPE] PlantIssue "${issue.id}" references unknown issueType "${issue.issueType}".`)
    }
  })

  // 5. Crop referential integrity: PlantIssue must reference valid Crop IDs
  const validCropIds = new Set(crops.map((c) => c.id))
  plantIssues.forEach((issue) => {
    if (!issue.applicableCropIds || issue.applicableCropIds.length === 0) {
      errors.push(`[ORPHAN_ISSUE] PlantIssue "${issue.id}" must reference at least one applicableCropId.`)
    } else {
      issue.applicableCropIds.forEach((cropId) => {
        if (!validCropIds.has(cropId)) {
          errors.push(`[ORPHAN_CROP_REF] PlantIssue "${issue.id}" references non-existent Crop "${cropId}".`)
        }
      })
    }
  })

  // 6. Source referential integrity
  const validSourceIds = new Set(knowledgeSources.map((s) => s.id))
  crops.forEach((crop) => {
    if (crop.sourceIds) {
      crop.sourceIds.forEach((sourceId) => {
        if (!validSourceIds.has(sourceId)) {
          errors.push(`[ORPHAN_SOURCE_REF] Crop "${crop.id}" references non-existent Source "${sourceId}".`)
        }
      })
    }
  })

  plantIssues.forEach((issue) => {
    if (issue.sourceIds) {
      issue.sourceIds.forEach((sourceId) => {
        if (!validSourceIds.has(sourceId)) {
          errors.push(`[ORPHAN_SOURCE_REF] PlantIssue "${issue.id}" references non-existent Source "${sourceId}".`)
        }
      })
    }
  })

  // 7. Strict 3-State Publishing & Status Audit (Task B2-0 Enhanced)
  let verifiedCount = 0
  let sourceCheckedCount = 0
  let draftCount = 0

  const auditStatus = (item, typeName) => {
    if (item.status === 'verified') {
      verifiedCount++
      if (!item.reviewedBy || !item.reviewedAt) {
        errors.push(`[UNAUTHENTICATED_VERIFIED] ${typeName} "${item.id}" is marked 'verified' but lacks reviewedBy or reviewedAt.`)
      }
      if (!item.sourceIds || item.sourceIds.length === 0) {
        errors.push(`[SOURCLESS_VERIFIED] ${typeName} "${item.id}" is marked 'verified' but has no sourceIds.`)
      }
    } else if (item.status === 'source_checked') {
      sourceCheckedCount++
      // source_checked items are internally verified against documents but must NEVER leak to public UI
      if (isEligibleForPublic(item)) {
        errors.push(`[SOURCE_CHECKED_LEAK] ${typeName} "${item.id}" is source_checked but evaluates true for isEligibleForPublic.`)
      }
    } else {
      draftCount++
      // draft items must NEVER leak to public presentation
      if (isEligibleForPublic(item)) {
        errors.push(`[DRAFT_LEAK] ${typeName} "${item.id}" is draft/unverified but evaluates true for isEligibleForPublic.`)
      }
    }
  }

  crops.forEach((c) => auditStatus(c, 'Crop'))
  plantIssues.forEach((i) => auditStatus(i, 'PlantIssue'))

  // 8. Publication Gate & Public Dataset Audit (Task B2-0)
  if (publicationAllowlist && publicCrops && publicIssues) {
    const allowedCropIds = new Set(publicationAllowlist.cropIds || [])
    const allowedIssueIds = new Set(publicationAllowlist.issueIds || [])

    // Ensure no unapproved crop is in public dataset
    publicCrops.forEach((pc) => {
      if (!allowedCropIds.has(pc.id)) {
        errors.push(`[UNAUTHORIZED_PUBLIC_CROP] Public dataset contains crop "${pc.id}" not authorized in allowlist.`)
      }
      if (pc.status !== 'verified') {
        errors.push(`[UNVERIFIED_PUBLIC_CROP] Public dataset contains crop "${pc.id}" with non-verified status "${pc.status}".`)
      }
    })

    // Ensure no unapproved issue is in public dataset
    publicIssues.forEach((pi) => {
      if (!allowedIssueIds.has(pi.id)) {
        errors.push(`[UNAUTHORIZED_PUBLIC_ISSUE] Public dataset contains issue "${pi.id}" not authorized in allowlist.`)
      }
      if (pi.status !== 'verified') {
        errors.push(`[UNVERIFIED_PUBLIC_ISSUE] Public dataset contains issue "${pi.id}" with non-verified status "${pi.status}".`)
      }
    })
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
    stats: {
      totalCropCategories: cropCategories.length,
      totalIssueCategories: issueCategories.length,
      totalKnowledgeSources: knowledgeSources.length,
      totalCrops: crops.length,
      totalPlantIssues: plantIssues.length,
      draftCount,
      sourceCheckedCount,
      verifiedCount,
      publicCropsCount: publicCrops ? publicCrops.length : 0,
      publicIssuesCount: publicIssues ? publicIssues.length : 0,
    },
  }
}

// Direct CLI Execution Entrypoint
const isDirectExecution = process.argv[1] && (
  process.argv[1].endsWith('validate-farming-data.mjs') ||
  process.argv[1].includes('validate-farming-data')
)

if (isDirectExecution) {
  const defaultDataset = {
    cropCategories: CROP_CATEGORIES,
    issueCategories: ISSUE_CATEGORIES,
    knowledgeSources: KNOWLEDGE_SOURCES,
    crops: CROPS,
    plantIssues: PLANT_ISSUES,
    publicationAllowlist: PUBLICATION_ALLOWLIST,
    publicCrops: PUBLIC_CROPS,
    publicIssues: PUBLIC_ISSUES,
  }

  console.log('----------------------------------------------------')
  console.log('MEKAGREEN Farming Data Validation & Publication Gate Suite')
  console.log('----------------------------------------------------')

  const result = validateFarmingData(defaultDataset)

  console.log(`- Crop Categories  : ${result.stats.totalCropCategories}`)
  console.log(`- Issue Categories : ${result.stats.totalIssueCategories}`)
  console.log(`- Knowledge Sources: ${result.stats.totalKnowledgeSources}`)
  console.log(`- Crops (Authoring): ${result.stats.totalCrops}`)
  console.log(`- Issues (Authoring): ${result.stats.totalPlantIssues}`)
  console.log(
    `- Status Breakdown : ${result.stats.draftCount} draft, ` +
    `${result.stats.sourceCheckedCount} source_checked, ` +
    `${result.stats.verifiedCount} verified`
  )
  console.log(
    `- Public Dataset   : ${result.stats.publicCropsCount} crops, ` +
    `${result.stats.publicIssuesCount} issues approved for distribution`
  )
  console.log('----------------------------------------------------')

  if (!result.passed) {
    console.error(`VALIDATION FAILED with ${result.errors.length} error(s):`)
    result.errors.forEach((err, idx) => console.error(`  ${idx + 1}. ${err}`))
    process.exit(1)
  }

  console.log('ALL INTEGRITY, 3-STATE AUDIT & PUBLICATION CHECKS PASSED (Exit Code: 0)')
  process.exit(0)
}
