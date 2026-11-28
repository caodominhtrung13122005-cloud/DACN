/**
 * MEKAGREEN - Farming Solutions Data Schema & Types
 * Designed for multi-crop agricultural knowledge management across Southern Vietnam.
 *
 * Scope: Technical scaffold for multi-crop categories, issues, care guides,
 * and knowledge sources.
 *
 * Strict Policy (GEMINI.md & Task B2-0):
 * - Technical parameters are optional when unverified.
 * - No invented dosages, chemical prescriptions, or fake credentials.
 * - Explicit distinction between 'draft', 'source_checked', and 'verified'.
 * - Controlled Publication Gate separating authoring data from public bundle.
 */

export type CropCategoryKey =
  | 'fruit'             // Cây ăn trái
  | 'vegetable'         // Rau màu
  | 'food_crop'         // Cây lương thực
  | 'industrial'        // Cây công nghiệp
  | 'legume'            // Cây họ đậu
  | 'flower_ornamental' // Hoa và cây cảnh

export interface CropCategory {
  key: CropCategoryKey
  name: string
  slug: string
  description: string
  iconName?: string
  displayOrder: number
}

export type DataStatus = 'draft' | 'source_checked' | 'verified'

export interface KnowledgeSource {
  id: string
  title: string
  authorOrganization: string
  publisher: string
  legalDecisionNo?: string
  url: string
  accessedAt?: string
  scope: string
  supportedTopics: string[]
  unsupportedTopics: string[]
}

export interface GrowthStage {
  id: string
  name: string
  order: number
  approximateDurationDays?: string
  description?: string
  keyCareTasks?: string[]
  sensitiveIssues?: string[]
}

export interface Crop {
  id: string
  slug: string
  commonName: string
  scientificName: string
  categoryKey: CropCategoryKey
  shortDescription: string
  soilRequirements?: string
  climateRequirements?: string
  growthStages?: GrowthStage[]
  commonIssueIds?: string[]
  sourceIds?: string[]
  status: DataStatus
  reviewedBy?: string
  reviewedAt?: string
  updatedAt: string
}

export type PlantIssueType =
  | 'pest'             // Sâu hại
  | 'disease'          // Bệnh hại
  | 'soil_root'        // Đất & rễ
  | 'water'            // Nước tưới
  | 'nutrition'        // Dinh dưỡng
  | 'growth'           // Rối loạn sinh trưởng
  | 'weather'          // Thời tiết & môi trường
  | 'harvest_storage'  // Thu hoạch & bảo quản

export interface IssueCategory {
  key: PlantIssueType
  name: string
  slug: string
  description: string
}

export type PlantPart = 'leaf' | 'flower' | 'fruit' | 'stem' | 'root' | 'whole_plant'

export interface Symptom {
  id: string
  description: string
  affectedPart: PlantPart
  severity?: 'mild' | 'moderate' | 'severe'
}

export interface PlantIssue {
  id: string
  slug: string
  name: string
  scientificName?: string
  issueType: PlantIssueType
  applicableCropIds: string[]
  symptoms: string[]
  favorableConditions?: string[]
  causes?: string[]
  preventionMeasures: string[]
  handlingGuidance: string[]
  sourceIds: string[]
  status: DataStatus
  reviewedBy?: string
  reviewedAt?: string
  updatedAt: string
}

export type CareTopic =
  | 'watering'
  | 'fertilizing'
  | 'pruning'
  | 'pest_prevention'
  | 'soil_preparation'
  | 'harvesting'

export interface CareGuide {
  id: string
  slug: string
  title: string
  topic: CareTopic
  applicableCropIds: string[]
  applicableStageIds?: string[]
  summary: string
  steps?: string[]
  sourceIds: string[]
  status: DataStatus
  reviewedBy?: string
  reviewedAt?: string
  updatedAt: string
}

/**
 * Filter predicate ensuring only verified content is eligible for public presentation.
 * Draft and source_checked content remain strictly filtered from public UI.
 */
export function isEligibleForPublic(item: { status: DataStatus }): boolean {
  return item.status === 'verified'
}

// ============================================================================
// PUBLICATION GATE TYPES & COMPILER CONTRACTS (TASK B2-0)
// ============================================================================

export interface PublicCrop {
  id: string
  slug: string
  commonName: string
  scientificName: string
  categoryKey: CropCategoryKey
  shortDescription: string
  soilRequirements?: string
  climateRequirements?: string
  growthStages?: GrowthStage[]
  commonIssueIds?: string[]
  sourceIds?: string[]
  status: 'verified'
  reviewedBy: string
  reviewedAt: string
  publishedAt: string
}

export interface PublicPlantIssue {
  id: string
  slug: string
  name: string
  scientificName?: string
  issueType: PlantIssueType
  applicableCropIds: string[]
  symptoms: string[]
  favorableConditions?: string[]
  causes?: string[]
  preventionMeasures: string[]
  handlingGuidance: string[]
  sourceIds: string[]
  status: 'verified'
  reviewedBy: string
  reviewedAt: string
  publishedAt: string
}

export interface PublicDatasetMetadata {
  regionalScope: 'SOUTHERN_VIETNAM_ONLY'
  compiledAt: string
  totalPublishedCrops: number
  totalPublishedIssues: number
  publishedBy: string | null
}

export interface PublicDataset {
  crops: PublicCrop[]
  issues: PublicPlantIssue[]
  categories: CropCategory[]
  sources: KnowledgeSource[]
  metadata: PublicDatasetMetadata
}

/**
 * Double-locking Publication Gate predicate:
 * Item is eligible for publication IF AND ONLY IF:
 * 1. It is explicitly listed in the Owner allowlist.
 * 2. It has status === 'verified'.
 * 3. It has valid reviewedBy and reviewedAt metadata.
 */
export function isEligibleForPublication(
  item: { id: string; status: DataStatus; reviewedBy?: string; reviewedAt?: string },
  allowlist: readonly string[] = []
): boolean {
  return (
    item.status === 'verified' &&
    Boolean(item.reviewedBy && item.reviewedBy.trim() !== '') &&
    Boolean(item.reviewedAt && item.reviewedAt.trim() !== '') &&
    allowlist.includes(item.id)
  )
}
