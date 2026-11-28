/**
 * MEKAGREEN Farming Solutions - Publication Gate Compiler
 *
 * Regional Scope Lock: SOUTHERN_VIETNAM_ONLY
 *
 * Implements build-time isolation between authoring data and public distribution dataset.
 * Prevents leakage of draft, unverified, or unauthorized records into public bundles.
 */

import type {
  Crop,
  PlantIssue,
  CropCategory,
  KnowledgeSource,
  PublicCrop,
  PublicPlantIssue,
  PublicDataset,
} from '../types/index.ts'
import { isEligibleForPublication } from '../types/index.ts'
import type { PublicationAllowlist } from '../../../data/farming/publicationAllowlist.ts'

export interface AuthoringDataset {
  crops: Crop[]
  plantIssues: PlantIssue[]
  categories: CropCategory[]
  sources: KnowledgeSource[]
}

export interface GateCompilationResult {
  success: boolean
  errors: string[]
  warnings: string[]
  publicDataset: PublicDataset
}

/**
 * Compiles a sanitized public dataset from authoring data against the Owner allowlist.
 *
 * Defense-in-depth rules:
 * 1. An item is published ONLY IF it is explicitly in allowlist AND is verified.
 * 2. If allowlist contains a draft or source_checked ID, compilation FAILS (tamper detection).
 * 3. Only knowledge sources referenced by published items are included in public bundle.
 * 4. All internal authoring metadata is stripped; only public-safe fields are exported.
 */
export function compilePublicDataset(
  authoring: AuthoringDataset,
  allowlist: PublicationAllowlist
): GateCompilationResult {
  const errors: string[] = []
  const warnings: string[] = []

  const cropMap = new Map<string, Crop>(authoring.crops.map((c) => [c.id, c]))
  const issueMap = new Map<string, PlantIssue>(authoring.plantIssues.map((i) => [i.id, i]))

  const publicCrops: PublicCrop[] = []
  const publicIssues: PublicPlantIssue[] = []
  const referencedSourceIds = new Set<string>()

  // 1. Audit and Compile Crops
  for (const cropId of allowlist.cropIds) {
    const crop = cropMap.get(cropId)
    if (!crop) {
      errors.push(`[GATE_UNKNOWN_CROP] Crop ID "${cropId}" in publication allowlist does not exist in authoring dataset.`)
      continue
    }

    if (!isEligibleForPublication(crop, allowlist.cropIds)) {
      errors.push(
        `[GATE_UNVERIFIED_CROP_LEAK] Crop "${cropId}" (status: "${crop.status}") cannot be published. ` +
          `Only records with status="verified" and approved institutional review credentials can be published.`
      )
      continue
    }

    // Convert to public-safe record
    publicCrops.push({
      id: crop.id,
      slug: crop.slug,
      commonName: crop.commonName,
      scientificName: crop.scientificName,
      categoryKey: crop.categoryKey,
      shortDescription: crop.shortDescription,
      soilRequirements: crop.soilRequirements,
      climateRequirements: crop.climateRequirements,
      growthStages: crop.growthStages,
      commonIssueIds: crop.commonIssueIds?.filter((id) => allowlist.issueIds.includes(id)),
      sourceIds: crop.sourceIds,
      status: 'verified',
      reviewedBy: crop.reviewedBy!,
      reviewedAt: crop.reviewedAt!,
      publishedAt: new Date().toISOString(),
    })

    crop.sourceIds?.forEach((sid) => referencedSourceIds.add(sid))
  }

  // 2. Audit and Compile Plant Issues
  for (const issueId of allowlist.issueIds) {
    const issue = issueMap.get(issueId)
    if (!issue) {
      errors.push(`[GATE_UNKNOWN_ISSUE] Issue ID "${issueId}" in publication allowlist does not exist in authoring dataset.`)
      continue
    }

    if (!isEligibleForPublication(issue, allowlist.issueIds)) {
      errors.push(
        `[GATE_UNVERIFIED_ISSUE_LEAK] PlantIssue "${issueId}" (status: "${issue.status}") cannot be published. ` +
          `Only records with status="verified" and approved institutional review credentials can be published.`
      )
      continue
    }

    publicIssues.push({
      id: issue.id,
      slug: issue.slug,
      name: issue.name,
      scientificName: issue.scientificName,
      issueType: issue.issueType,
      applicableCropIds: issue.applicableCropIds.filter((cid) => allowlist.cropIds.includes(cid)),
      symptoms: issue.symptoms,
      favorableConditions: issue.favorableConditions,
      causes: issue.causes,
      preventionMeasures: issue.preventionMeasures,
      handlingGuidance: issue.handlingGuidance,
      sourceIds: issue.sourceIds,
      status: 'verified',
      reviewedBy: issue.reviewedBy!,
      reviewedAt: issue.reviewedAt!,
      publishedAt: new Date().toISOString(),
    })

    issue.sourceIds?.forEach((sid) => referencedSourceIds.add(sid))
  }

  // 3. Compile sanitized sources (only referenced by published items)
  const publicSources = authoring.sources.filter((s) => referencedSourceIds.has(s.id))

  // 4. Compile public categories (taxonomy is public)
  const publicCategories = authoring.categories

  const publicDataset: PublicDataset = {
    crops: publicCrops,
    issues: publicIssues,
    categories: publicCategories,
    sources: publicSources,
    metadata: {
      regionalScope: 'SOUTHERN_VIETNAM_ONLY',
      compiledAt: new Date().toISOString(),
      totalPublishedCrops: publicCrops.length,
      totalPublishedIssues: publicIssues.length,
      publishedBy: allowlist.approvedBy,
    },
  }

  return {
    success: errors.length === 0,
    errors,
    warnings,
    publicDataset,
  }
}
