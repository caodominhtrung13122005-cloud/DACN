import type {
  CropCategoryKey,
  GrowthStage,
  KnowledgeSource,
  PlantIssue,
  PublicPlantIssue,
} from '../types'

/**
 * MEKAGREEN - Advanced Crop Knowledge Library Types (TASK UI-R03)
 * Regional Invariant: SOUTHERN_VIETNAM_ONLY.
 */

export interface CropFilterState {
  searchQuery: string
  category: CropCategoryKey | 'all'
  soilType: string
  salinityLimit: string
  sortBy: 'name-asc' | 'name-desc' | 'duration-asc' | 'duration-desc'
  page: number
  pageSize: number
}

export interface DetailedCropItem {
  id: string
  slug: string
  commonName: string
  scientificName?: string
  categoryKey: CropCategoryKey
  categoryName: string
  shortDescription: string
  region: string
  approximateDuration: string
  salinityTolerance: string
  salinityToleranceNote?: string
  soilRequirements?: string
  climateRequirements?: string
  waterRequirements?: string
  standards?: string[]
  growthStages?: GrowthStage[]
  commonIssues?: Array<PlantIssue | PublicPlantIssue>
  sources?: KnowledgeSource[]
  isDemo?: boolean
}

export interface CropKnowledgeExplorerProps {
  crops: DetailedCropItem[]
  categories?: Array<{ key: CropCategoryKey; name: string }>
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void
  onSelectCrop?: (crop: DetailedCropItem) => void
  isDemoMode?: boolean
  className?: string
}

export interface CropDetailWorkspaceProps {
  crop: DetailedCropItem
  onBack?: () => void
  isDemoMode?: boolean
  className?: string
}
