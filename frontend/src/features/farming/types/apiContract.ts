/**
 * MEKAGREEN - Farming Hub API Contract Types
 * Regional Scope: SOUTHERN_VIETNAM_ONLY
 *
 * Defines TypeScript contracts for Frontend-Backend integration across the 5 Core Farming Modules:
 * 1. Thư viện cây trồng (Crop Library)
 * 2. Vườn của tôi (Production Areas / Gardens)
 * 3. Lịch mùa vụ (Crop Seasons)
 * 4. Nhật ký canh tác (Tasks & Farming Logs)
 * 5. Thống kê (Dashboard Statistics)
 *
 * Status Classifications:
 * - EXISTING_CODE: Found in backend source code
 * - TESTED: Automated tests verify functionality
 * - LIVE_VERIFIED: Verified against running service
 * - PROPOSED: Required by frontend, backend implementation pending
 */

// ============================================================================
// COMMON CONTRACT TYPES
// ============================================================================

export interface ApiPaginationMeta {
  current_page: number
  from: number | null
  last_page: number
  per_page: number
  to: number | null
  total: number
}

export interface ApiPaginationLinks {
  first: string | null
  last: string | null
  prev: string | null
  next: string | null
}

export interface ApiPaginatedResponse<T> {
  data: T[]
  links?: ApiPaginationLinks
  meta: ApiPaginationMeta & {
    scope?: string
    publication_gate?: string
  }
}

export interface ApiErrorResponse {
  message: string
  errors?: Record<string, string[]>
  scope?: string
}

// ============================================================================
// MODULE 1: THƯ VIỆN CÂY TRỒNG (CROP LIBRARY)
// Status: [EXISTING_CODE] [TESTED]
// ============================================================================

export type SouthernCropCategoryKey =
  | 'fruit'             // Cây ăn trái
  | 'food_crop'         // Cây lương thực
  | 'vegetable'         // Rau màu
  | 'industrial'        // Cây công nghiệp
  | 'legume'            // Cây họ đậu
  | 'flower_ornamental' // Hoa và cây cảnh

export interface ApiCropCategory {
  id: number
  key: SouthernCropCategoryKey
  name: string
  slug: string
  description: string | null
  icon_name: string | null
  display_order: number
}

export interface ApiKnowledgeSource {
  code: string
  title: string
  author_organization: string
  publisher: string
  legal_decision_no: string | null
  url: string | null
  scope: string
}

export interface ApiCropGrowthStage {
  stage_code: string
  stage_name: string
  order_index: number
  approximate_duration_days: string | null
  description: string | null
  key_care_tasks: string[]
  sensitive_issues: string[]
}

export interface ApiPublicCrop {
  id: number
  code: string
  slug: string
  common_name: string
  scientific_name: string | null
  category: ApiCropCategory
  short_description: string
  regional_suitability: string
  status: 'verified'
  growth_stages_count?: number
}

export interface ApiPublicCropDetail extends ApiPublicCrop {
  soil_requirements: string | null
  climate_requirements: string | null
  growth_stages: ApiCropGrowthStage[]
  sources: ApiKnowledgeSource[]
}

// ============================================================================
// MODULE 2: VƯỜN CỦA TÔI (MY GARDENS / PRODUCTION AREAS)
// Status: [EXISTING_CODE] [TESTED]
// ============================================================================

export interface ApiProductionArea {
  id: number
  farmer_id: number
  commune_code: string
  name: string
  internal_code: string | null
  certified_area_code: string | null
  area_value: string // Decimal string to preserve precision
  area_unit: 'ha' | 'm2'
  exact_latitude: string | null
  exact_longitude: string | null
  is_gps_public: boolean
  farming_standard: string | null
  status: 'ACTIVE' | 'INACTIVE'
  created_at: string
  updated_at: string
  commune?: {
    code: string
    name: string
    level: string
    parent?: {
      code: string
      name: string
      level: string
    }
  }
}

export interface CreateProductionAreaPayload {
  name: string
  commune_code: string
  area_value: number | string
  area_unit?: 'ha' | 'm2'
  internal_code?: string | null
  certified_area_code?: string | null
  farming_standard?: string | null
  exact_latitude?: number | string | null
  exact_longitude?: number | string | null
  is_gps_public?: boolean
}

// ============================================================================
// MODULE 3: LỊCH MÙA VỤ (CROP SEASONS)
// Status: [EXISTING_CODE] [TESTED]
// ============================================================================

export type SeasonStatus = 'PLANNING' | 'ACTIVE' | 'HARVESTING' | 'COMPLETED' | 'CANCELLED'
export type CropSourceMode = 'LIBRARY' | 'CUSTOM'

export interface ApiSeasonOutputSummary {
  active_listings_count: number
  total_listings_count?: number
  listings_expected_quantity_kg: string
  committed_quantity_kg: string
  reserved_quantity_kg: string
  unlisted_expected_yield_kg: string | null
}

export interface ApiSeasonYieldStatistics {
  seasons_count: number
  active_seasons_count: number
  seasons_with_expected_yield_count: number
  season_expected_yield_total_kg: string
  active_harvest_listings_count: number
  listed_harvest_quantity_total_kg: string
  committed_harvest_quantity_total_kg: string
  reserved_harvest_quantity_total_kg: string
  double_counting_prevented: boolean
  accounting_rule: string
}

export interface ApiCropSeason {
  id: number
  production_area_id: number
  crop_id: number | null // Nullable link to verified Crop Library (crops.id)
  crop_source_mode: CropSourceMode
  season_name: string
  crop_name: string
  variety: string
  category: string
  expected_yield_kg: string | null // Whole-season estimate; never summed with harvest_listings.expected_quantity_kg
  start_date: string // YYYY-MM-DD
  expected_harvest_start: string // YYYY-MM-DD
  expected_harvest_end: string // YYYY-MM-DD
  status: SeasonStatus
  is_stats_public?: boolean
  created_at: string
  updated_at: string
  crop?: {
    id: number
    slug: string
    common_name: string
    scientific_name: string | null
    category?: {
      id: number
      key: string
      name: string
    } | null
  } | null
  production_area?: {
    id: number
    name: string
    area_value: string
    area_unit: string
    status?: 'ACTIVE' | 'INACTIVE'
    commune?: {
      code: string
      name: string
      parent?: {
        code: string
        name: string
      } | null
    } | null
  }
  harvest_output_summary?: ApiSeasonOutputSummary
}

export interface CreateCropSeasonPayload {
  production_area_id: number
  crop_id?: number | null
  season_name: string
  crop_name?: string | null
  variety: string
  category?: string | null
  expected_yield_kg?: string | number | null
  start_date: string
  expected_harvest_start: string
  expected_harvest_end: string
  status?: SeasonStatus
  is_stats_public?: boolean
}

export interface UpdateCropSeasonPayload {
  production_area_id?: number
  crop_id?: number | null
  season_name?: string
  crop_name?: string
  variety?: string
  category?: string
  expected_yield_kg?: string | number | null
  start_date?: string
  expected_harvest_start?: string
  expected_harvest_end?: string
  status?: SeasonStatus
  is_stats_public?: boolean
}

// ============================================================================
// MODULE 4: NHẬT KÝ CANH TÁC & CÔNG VIỆC (TASKS & FARMING LOGS)
// Status: [PROPOSED] (Migration exists; Controller/Routes pending)
// ============================================================================

export type TaskType =
  | 'WATERING'
  | 'FERTILIZING'
  | 'PEST_CONTROL'
  | 'WEEDING'
  | 'PRUNING'
  | 'HARVESTING'
  | 'OTHER'

export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED'
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH'

export interface ApiSeasonTask {
  id: number
  crop_season_id: number
  growth_stage_id: number | null
  title: string
  description: string | null
  task_type: TaskType
  due_date: string // YYYY-MM-DD
  status: TaskStatus
  priority: TaskPriority
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface CreateSeasonTaskPayload {
  crop_season_id: number
  growth_stage_id?: number | null
  title: string
  description?: string | null
  task_type: TaskType
  due_date: string
  priority?: TaskPriority
}

export interface ApiFarmingLogPhoto {
  id: number
  farming_log_id: number
  photo_url: string
  caption: string | null
  sort_order: number
}

export interface ApiFarmingLog {
  id: number
  crop_season_id: number
  task_id: number | null
  log_date: string // YYYY-MM-DD
  activity_type: TaskType
  title: string
  description: string
  created_at: string
  photos?: ApiFarmingLogPhoto[]
}

export interface CreateFarmingLogPayload {
  crop_season_id: number
  task_id?: number | null
  log_date: string
  activity_type: TaskType
  title: string
  description: string
  photo_urls?: string[]
}

// ============================================================================
// MODULE 5: THỐNG KÊ (DASHBOARD STATISTICS)
// Status: [PROPOSED]
// ============================================================================

export interface ApiFarmerDashboardStats {
  total_production_areas: number
  total_active_seasons: number
  total_pending_tasks: number
  completed_tasks_rate_percent: number
  recent_logs_count_30d: number
  upcoming_harvests_count: number
}

// ============================================================================
// MODULE 6: BUYER DEMANDS & OUTPUT MATCHING (STAGE 3)
// Status: [EXISTING_CODE] [TESTED]
// ============================================================================

export type BuyerDemandStatus = 'OPEN' | 'CLOSED' | 'FULFILLED' | 'CANCELLED'
export type BuyerDemandModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN'
export type BuyerDemandPickupMethod = 'AT_FARM' | 'AT_COLLECTION_POINT' | 'NEGOTIABLE'

export interface ApiBuyerDemand {
  id: number
  code: string
  buyer_id: number
  buyer_organization: {
    display_name: string
    buyer_type: string | null
  }
  crop_id: number | null
  crop_source_mode: CropSourceMode
  title: string
  crop_name: string
  variety: string | null
  category: string
  required_quantity_kg: string
  province_code: string | null
  commune_code: string | null
  province?: {
    code: string
    name: string
  } | null
  commune?: {
    code: string
    name: string
    parent_code?: string | null
  } | null
  needed_from_date: string
  needed_to_date: string
  quality_requirements: string | null
  pickup_method: BuyerDemandPickupMethod
  reference_price: string | null
  notes: string | null
  status: BuyerDemandStatus
  moderation_status: BuyerDemandModerationStatus
  moderated_at?: string | null
  moderation_note?: string | null
  moderation_history?: Array<{
    id: number
    action: string
    reason: string
    admin_name: string | null
    created_at: string | null
  }>
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface CreateBuyerDemandPayload {
  crop_id?: number | null
  title: string
  crop_name?: string | null
  variety?: string | null
  category?: string | null
  required_quantity_kg: string | number
  province_code?: string | null
  commune_code?: string | null
  needed_from_date: string
  needed_to_date: string
  quality_requirements?: string | null
  pickup_method?: BuyerDemandPickupMethod
  reference_price?: string | null
  notes?: string | null
}

export interface UpdateBuyerDemandPayload extends Partial<CreateBuyerDemandPayload> {
  status?: BuyerDemandStatus
}

export interface ApiOutputMatchItem {
  match_score: number
  match_level: 'HIGH' | 'MEDIUM' | 'LOW'
  score_breakdown: {
    crop: number
    location: number
    timeline: number
    quantity: number
  }
  match_reasons: string[]
  is_transaction: boolean
  advisory_disclaimer: string
  crop_season: {
    id: number
    season_name: string
    crop_id: number | null
    crop_name: string
    variety: string
    category: string
    expected_yield_kg: string | null
    expected_harvest_start: string
    expected_harvest_end: string
    status: SeasonStatus
    production_area?: {
      id: number
      name: string
      commune_name?: string | null
      province_name?: string | null
    } | null
  }
  buyer_demand: ApiBuyerDemand
}

export interface ApiOutputMatchResponse {
  data: ApiOutputMatchItem[]
  meta: {
    evaluated_seasons_count: number
    evaluated_demands_count: number
    advisory_disclaimer: string
  }
}

export interface ApiApprovedHarvestSupply {
  id: number
  code: string
  trace_code: string
  crop_name: string | null
  variety: string | null
  category: string | null
  expected_quantity_kg: string
  reserved_quantity_kg?: string
  committed_quantity_kg?: string
  available_quantity_kg: string
  can_submit_proposal?: boolean
  expected_harvest_date: string
  harvest_window_days: number
  packaging_spec: string
  reference_price: string | null
  status: string
  published_at: string | null
  producer_summary: {
    farm_name: string
    farming_standard: string | null
  }
  location: {
    province_code?: string | null
    province_name?: string | null
    commune_code?: string | null
    commune_name?: string | null
    is_gps_public: boolean
    display_latitude?: string | number | null
    display_longitude?: string | number | null
  }
}

